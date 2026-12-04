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

from .models import (
    ACTIVE_STATUSES,
    ClearanceRequest,
    DocumentType,
    RequestDocument,
    RequestItem,
    Status,
    StatusHistory,
    StudentUpload,
)


class WorkflowError(Exception):
    def __init__(self, message, status_code=400, field=None, details=None):
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.field = field
        self.details = details  # e.g. {answer key: message} for form answers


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


def build_items(request_obj, requirements):
    """Creates the registrar's checklist from merged requirement dicts (see documents.merge_requirements)."""
    RequestItem.objects.bulk_create(
        RequestItem(
            request=request_obj, label=r["label"], item_type=r["item_type"], issued_by=r.get("issued_by", ""),
            help_text=r.get("help_text", ""), required=r.get("required", True),
            is_placeholder=r.get("is_placeholder", False), order=i,
        )
        for i, r in enumerate(requirements)
    )


@transaction.atomic
def _copy_lines(doc, chosen):
    """
    Which copy types (and how many of each) the student wants for ONE document.
    Returns [{"option": "Original", "copies": 1}, ...] in the registrar's order, or [] when the
    document has no copy types. Accepts the new `copy_choices` list or the old copy_option + copies.
    The maximum (doc.max_copies) applies to EACH copy type.
    """
    options_ = doc.copy_options or []
    most = max(1, doc.max_copies)
    if not options_:
        copies = int(chosen.get("copies") or 1)
        if copies < 1 or copies > most:
            raise WorkflowError(f"{doc.name}: choose 1 to {most} copies.", field="documents")
        return []
    wanted = chosen.get("copy_choices")
    if not wanted:  # old way: one copy type
        wanted = [{"option": chosen.get("copy_option") or options_[0], "copies": chosen.get("copies") or 1}]
    by_option = {}
    for line in wanted:
        option, copies = line.get("option"), int(line.get("copies") or 1)
        if option not in options_:
            raise WorkflowError(f"Choose a valid copy type for {doc.name}.", field="documents")
        if option in by_option:
            raise WorkflowError(f"{doc.name}: each copy type can be chosen only once.", field="documents")
        if copies < 1 or copies > most:
            raise WorkflowError(f"{doc.name}: choose 1 to {most} copies of each copy type.", field="documents")
        by_option[option] = copies
    return [{"option": o, "copies": by_option[o]} for o in options_ if o in by_option]


def create_request(student, data):
    """
    data = {
      category: GRADUATING | TRANSFERRING   (optional; roster value is the default)
      documents: [{document_type: id, copy_option: "Original", copies: 1}, ...]   (one or more)
             or [{document_type: id, copy_choices: [{option: "Original", copies: 1},
                                                     {option: "Certified true copy", copies: 2}]}]
      answers: {field key: value}, student_note: ""
    }
    Takes a SNAPSHOT of every chosen document, merges fields + requirements, validates the answers.
    """
    from . import documents as docs_logic

    category = data.get("category") or student.category
    chosen = data.get("documents") or []
    if not chosen:
        raise WorkflowError("Choose at least one document.", field="documents")
    if len(chosen) > 10:
        raise WorkflowError("Choose at most 10 documents in one request.", field="documents")

    ids = [c["document_type"] for c in chosen]
    if len(set(ids)) != len(ids):
        raise WorkflowError("Each document can be chosen only once.", field="documents")
    types = {
        d.pk: d
        for d in DocumentType.objects.filter(pk__in=ids, is_active=True, archived_at__isnull=True).prefetch_related("fields", "requirements")
    }
    rows = []
    for c in chosen:
        doc = types.get(c["document_type"])
        if doc is None or not doc.allows(category):
            raise WorkflowError("One of the chosen documents isn't available for you anymore.", field="documents")
        lines = _copy_lines(doc, c)
        copies = sum(line["copies"] for line in lines) if lines else int(c.get("copies") or 1)
        copy_option = lines[0]["option"] if lines else ""
        rows.append((doc, copy_option, copies, lines, docs_logic.snapshot_of(doc)))

    snapshots = [r[4] for r in rows]
    fields = docs_logic.merge_fields(snapshots, category)
    answers, errors = docs_logic.validate_answers(fields, data.get("answers"), student)
    if errors:
        raise WorkflowError("Check the highlighted answers.", field="answers", details=errors)

    # Duplicate guard: the same set of documents already open (also stops double-taps on Submit).
    wanted = sorted(ids)
    for open_req in ClearanceRequest.objects.select_for_update().filter(student=student, status__in=ACTIVE_STATUSES):
        if sorted(open_req.documents.values_list("document_type_id", flat=True)) == wanted:
            raise WorkflowError(
                f"You already have an open request for these documents ({open_req.reference}). Track it in My Requests, or cancel it first.",
                status_code=409,
            )

    req = ClearanceRequest.objects.create(
        student=student, category=category, title=" + ".join(r[0].name for r in rows)[:255],
        form_snapshot=fields, answers=answers, student_note=data.get("student_note", ""),
    )
    for doc, copy_option, copies, lines, snap in rows:
        RequestDocument.objects.create(
            request=req, document_type=doc, name=doc.name, copy_option=copy_option, copies=copies,
            copy_choices=lines, snapshot=snap,
        )
    build_items(req, docs_logic.merge_requirements(snapshots, category))
    # attach uploaded files to this request (so registrars can open them)
    upload_ids = [v["upload_id"] for v in answers.values() if isinstance(v, dict) and "upload_id" in v]
    if upload_ids:
        StudentUpload.objects.filter(pk__in=upload_ids, owner=student).update(request=req)

    StatusHistory.objects.create(request=req, from_status="", to_status=Status.SUBMITTED, actor=student, note=req.student_note)
    title, message = STUDENT_MESSAGES[Status.SUBMITTED]
    notify(student, title, message, kind=Status.SUBMITTED, request=req)
    log_activity(student, "REQUEST_SUBMITTED", f"{student.full_name} submitted {req.title}", req.reference, req)
    notify_registrars(
        "New request submitted",
        f"{student.full_name} ({student.student_id}) submitted {req.title} ({req.reference}).",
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
        if "student_note" in fields:
            req.student_note = fields["student_note"]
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
