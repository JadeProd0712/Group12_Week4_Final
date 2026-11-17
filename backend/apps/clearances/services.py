"""
The workflow "state machine": the ONLY place that changes a request's status.

Every change:
  1. checks the move is allowed from the current status (and by this role),
  2. checks `expected_status` — if two clicks arrive, the second sees the status
     already changed and gets 409 instead of doing it twice,
  3. writes StatusHistory + ActivityLog + a Notification to the student.
"""

from dataclasses import dataclass

from django.db import transaction
from django.utils import timezone

from apps.activity_logs.models import log_activity
from apps.notifications.models import notify

from .models import ACTIVE_STATUSES, ChecklistTemplate, ClearanceRequest, RequestItem, Status, StatusHistory


class WorkflowError(Exception):
    def __init__(self, message, status_code=400, field=None):
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.field = field


@dataclass(frozen=True)
class Action:
    name: str
    sources: tuple
    target: str
    role: str
    needs_reason: bool = False
    verb: str = ""


ACTIONS = {
    "receive": Action("receive", (Status.SUBMITTED,), Status.UNDER_REVIEW, "REGISTRAR", verb="received the documents for"),
    "approve": Action("approve", (Status.UNDER_REVIEW,), Status.APPROVED, "REGISTRAR", verb="approved"),
    "return": Action("return", (Status.UNDER_REVIEW,), Status.NEEDS_REVISION, "REGISTRAR", needs_reason=True, verb="returned for revision"),
    "reject": Action("reject", (Status.SUBMITTED, Status.UNDER_REVIEW), Status.REJECTED, "REGISTRAR", needs_reason=True, verb="rejected"),
    "ready": Action("ready", (Status.APPROVED,), Status.READY_FOR_CLAIM, "REGISTRAR", verb="marked ready for claim"),
    "claim": Action("claim", (Status.READY_FOR_CLAIM,), Status.CLAIMED, "REGISTRAR", verb="marked as claimed"),
    "cancel": Action("cancel", (Status.SUBMITTED, Status.NEEDS_REVISION), Status.CANCELLED, "STUDENT", verb="cancelled"),
    "resubmit": Action("resubmit", (Status.NEEDS_REVISION,), Status.SUBMITTED, "STUDENT", verb="resubmitted"),
}

# What the student reads in their bell for each new status
STUDENT_MESSAGES = {
    Status.SUBMITTED: ("Request submitted", "Get the signatures on your checklist, then bring the signed form to the Registrar's Office."),
    Status.UNDER_REVIEW: ("Documents received", "The Registrar received your form and is checking each requirement."),
    Status.NEEDS_REVISION: ("Action needed: revision", "The Registrar returned your request. Read the reason, fix it, then resubmit."),
    Status.APPROVED: ("Request approved", "All requirements are verified. The Registrar is preparing your document."),
    Status.READY_FOR_CLAIM: ("Ready for claim", "Your document is ready. Bring a valid ID to the Registrar's Office to claim it."),
    Status.CLAIMED: ("Document claimed", "You claimed your document. This request is now in your history."),
    Status.REJECTED: ("Request rejected", "The Registrar rejected this request. Read the reason for details."),
    Status.CANCELLED: ("Request cancelled", "You cancelled this request."),
}


def notify_registrars(title, message, req):
    """Registrars get a bell notification when a student does something that needs them."""
    from apps.accounts.models import Role, User

    for registrar in User.objects.filter(role=Role.REGISTRAR, is_active=True):
        notify(registrar, title, message, kind=req.status, request=req)


def build_items(request_obj, template):
    RequestItem.objects.bulk_create(
        RequestItem(
            request=request_obj, label=t.label, item_type=t.item_type, issued_by=t.issued_by,
            help_text=t.help_text, required=t.required, is_placeholder=t.is_placeholder, order=t.order,
        )
        for t in template.items.all()
    )


@transaction.atomic
def create_request(student, data):
    # Graduating / Transferring belongs to the REQUEST (it picks the checklist).
    # The student chooses it in the wizard; the roster value is only the default.
    data = dict(data)
    category = data.pop("category", None) or student.category
    template = (
        ChecklistTemplate.objects.filter(
            request_type=data["request_type"], category=category, is_active=True
        ).prefetch_related("items").first()
    )
    if template is None:
        raise WorkflowError("This request type isn't available for that category.", field="request_type")

    # One open request per type: stops accidental duplicates (and double-taps on Submit).
    open_same = ClearanceRequest.objects.select_for_update().filter(
        student=student, request_type=data["request_type"], status__in=ACTIVE_STATUSES
    )
    if open_same.exists():
        raise WorkflowError(
            "You already have an open request of this type. Track it in My Requests, or cancel it first.",
            status_code=409,
        )

    req = ClearanceRequest.objects.create(student=student, category=category, **data)
    build_items(req, template)
    StatusHistory.objects.create(request=req, from_status="", to_status=Status.SUBMITTED, actor=student, note=req.student_note)
    title, message = STUDENT_MESSAGES[Status.SUBMITTED]
    notify(student, title, message, kind=Status.SUBMITTED, request=req)
    log_activity(student, "REQUEST_SUBMITTED", f"{student.full_name} submitted {req.get_request_type_display()}", req.reference, req)
    notify_registrars(
        "New request submitted",
        f"{student.full_name} ({student.student_id}) submitted {req.get_request_type_display()} {req.reference}.",
        req,
    )
    return req


@transaction.atomic
def transition(request_id, action_name, actor, expected_status=None, reason="", fields=None, owner=None):
    action = ACTIONS.get(action_name)
    if action is None:
        raise WorkflowError("Unknown action.")
    if actor.role != action.role:
        raise WorkflowError("You don't have permission to do this.", status_code=403)

    qs = ClearanceRequest.objects.select_for_update().select_related("student")
    if owner is not None:
        qs = qs.filter(student=owner)
    req = qs.filter(pk=request_id).first()
    if req is None:
        raise WorkflowError("Request not found.", status_code=404)

    if expected_status and req.status != expected_status:
        raise WorkflowError(
            f"This request is already “{req.get_status_display()}”. Refresh to see the latest.", status_code=409
        )
    if req.status not in action.sources:
        raise WorkflowError(f"Can't do this while the request is “{req.get_status_display()}”.", status_code=409)

    reason = (reason or "").strip()
    if action.needs_reason and len(reason) < 5:
        raise WorkflowError("Please give a short reason (at least 5 characters).", field="reason")

    now = timezone.now()
    fields = fields or {}

    if action.name == "approve":
        missing = req.items.filter(required=True, is_complete=False).count()
        if missing:
            raise WorkflowError(f"{missing} required item(s) are not checked yet.", status_code=409)
        req.decided_at = now
    elif action.name in ("return", "reject"):
        req.decision_reason = reason
        req.decided_at = now
    elif action.name == "receive":
        req.received_at = now
        req.decision_reason = ""
    elif action.name == "ready":
        if not fields.get("claim_date"):
            raise WorkflowError("Set the claim date.", field="claim_date")
        if fields["claim_date"] < timezone.localdate():
            raise WorkflowError("The claim date can't be in the past.", field="claim_date")
        req.claim_date = fields["claim_date"]
        req.or_number = fields.get("or_number", "") or ""
        req.amount = fields.get("amount")
        req.ready_at = now
    elif action.name == "resubmit":
        for key in ("student_note", "details", "documents", "purpose", "purpose_other", "receiving_school", "copy_type"):
            if key in fields:
                setattr(req, key, fields[key])
        req.decision_reason = ""
    if action.target in (Status.CLAIMED, Status.REJECTED, Status.CANCELLED):
        req.closed_at = now

    previous = req.status
    req.status = action.target
    req.save()

    note = reason or fields.get("student_note", "") or ""
    StatusHistory.objects.create(request=req, from_status=previous, to_status=req.status, actor=actor, note=note)

    title, message = STUDENT_MESSAGES[req.status]
    if reason and action.role == "REGISTRAR":
        message = f"{message} Reason: {reason}"
    if action.name == "ready":
        message = f"{message} Claim on or after {req.claim_date:%B %d, %Y}."
    if action.role == "REGISTRAR":
        notify(req.student, title, message, kind=req.status, request=req)
    else:
        notify_registrars(
            f"Request {action.verb}",
            f"{actor.full_name} ({actor.student_id}) {action.verb} {req.reference}.",
            req,
        )
    log_activity(actor, f"REQUEST_{req.status}", f"{actor.full_name} {action.verb} {req.reference} ({req.student.full_name})", req.reference, req)
    return req


@transaction.atomic
def set_item(request_id, item_id, actor, is_complete, value=None, note=None):
    req = ClearanceRequest.objects.select_for_update().filter(pk=request_id).first()
    if req is None:
        raise WorkflowError("Request not found.", status_code=404)
    if req.status != Status.UNDER_REVIEW:
        raise WorkflowError("Checklist items can only be checked while the request is Under Review.", status_code=409)
    item = req.items.filter(pk=item_id).first()
    if item is None:
        raise WorkflowError("Checklist item not found.", status_code=404)

    if value is not None:
        item.value = value.strip()[:120]
    if note is not None:
        item.note = note.strip()[:255]
    if item.is_complete != is_complete:
        item.is_complete = is_complete
        item.completed_by = actor if is_complete else None
        item.completed_at = timezone.now() if is_complete else None
        log_activity(
            actor, "ITEM_CHECKED" if is_complete else "ITEM_UNCHECKED",
            f"{'Checked' if is_complete else 'Unchecked'} “{item.label}” on {req.reference}", req.reference, req,
        )
    item.save()
    req.save(update_fields=["updated_at"])  # bumps updated_at so the student's poll sees a change
    return item
