"""
The clearance workflow.

    ChecklistTemplate  ── one per (request type, student category), e.g. "Document Request – Transferring"
      └ ChecklistTemplateItem   e.g. "Program Head signature"

    ClearanceRequest   ── what a student submits
      ├ RequestItem      a COPY of each template item, ticked by the registrar
      └ StatusHistory    every status change (who, when, from → to, note)

Checklist items are data, not code: if the registrar's process changes, edit the
templates in Django admin — no rewrite needed.
"""

from django.conf import settings
from django.db import models


class RequestType(models.TextChoices):
    GRADUATION_APPLICATION = "GRADUATION_APPLICATION", "Application for Graduation"
    DOCUMENT_REQUEST = "DOCUMENT_REQUEST", "Document Request"


class Category(models.TextChoices):
    GRADUATING = "GRADUATING", "Graduating"
    TRANSFERRING = "TRANSFERRING", "Transferring"


class Status(models.TextChoices):
    SUBMITTED = "SUBMITTED", "Submitted"
    UNDER_REVIEW = "UNDER_REVIEW", "Under Review"
    NEEDS_REVISION = "NEEDS_REVISION", "Needs Revision"
    APPROVED = "APPROVED", "Approved"
    READY_FOR_CLAIM = "READY_FOR_CLAIM", "Ready for Claim"
    CLAIMED = "CLAIMED", "Claimed"
    REJECTED = "REJECTED", "Rejected"
    CANCELLED = "CANCELLED", "Cancelled"


# Finished requests live in the History area and can't change any more.
FINAL_STATUSES = (Status.CLAIMED, Status.REJECTED, Status.CANCELLED)
ACTIVE_STATUSES = tuple(s for s in Status.values if s not in FINAL_STATUSES)


class ItemType(models.TextChoices):
    SIGNATURE = "SIGNATURE", "Signature"
    ATTACHMENT = "ATTACHMENT", "Document attached"
    VALUE = "VALUE", "Value recorded"


class ChecklistTemplate(models.Model):
    request_type = models.CharField(max_length=30, choices=RequestType.choices)
    category = models.CharField(max_length=20, choices=Category.choices)
    name = models.CharField(max_length=120)
    description = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["request_type", "category"]
        constraints = [
            models.UniqueConstraint(fields=["request_type", "category"], name="one_template_per_type_category")
        ]

    def __str__(self):
        return self.name


class ChecklistTemplateItem(models.Model):
    template = models.ForeignKey(ChecklistTemplate, on_delete=models.CASCADE, related_name="items")
    label = models.CharField(max_length=160)
    item_type = models.CharField(max_length=12, choices=ItemType.choices, default=ItemType.SIGNATURE)
    issued_by = models.CharField(max_length=120, blank=True, help_text="Who signs or issues it, e.g. Librarian, PSA.")
    help_text = models.CharField(max_length=255, blank=True)
    required = models.BooleanField(default=True)
    is_placeholder = models.BooleanField(default=False, help_text="Not yet confirmed with the registrar.")
    order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["order", "id"]

    def __str__(self):
        return self.label


class ClearanceRequest(models.Model):
    student = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="clearance_requests")
    request_type = models.CharField(max_length=30, choices=RequestType.choices)
    category = models.CharField(max_length=20, choices=Category.choices)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.SUBMITTED, db_index=True)

    # Document Request fields (from the Request Slip)
    documents = models.JSONField(default=list, blank=True, help_text="Codes from clearances.options.DOCUMENTS")
    copy_type = models.CharField(max_length=20, blank=True)  # ORIGINAL / AUTHENTICATED
    purpose = models.CharField(max_length=30, blank=True)
    purpose_other = models.CharField(max_length=160, blank=True)
    receiving_school = models.CharField(max_length=200, blank=True, help_text="'Copy for' school name.")
    first_time_job_seeker = models.BooleanField(default=False)

    # Application for Graduation fields (from the graduation form)
    details = models.JSONField(default=dict, blank=True)

    student_note = models.TextField(blank=True)
    decision_reason = models.TextField(blank=True, help_text="Why it was returned or rejected.")

    # Registrar-only fields
    or_number = models.CharField("OR number", max_length=40, blank=True)
    amount = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    claim_date = models.DateField(null=True, blank=True)

    # Fake history for charts (python manage.py seed_demo_history). Removed by clear_demo_history.
    is_demo = models.BooleanField(default=False, db_index=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    received_at = models.DateTimeField(null=True, blank=True)
    decided_at = models.DateTimeField(null=True, blank=True)
    ready_at = models.DateTimeField(null=True, blank=True)
    closed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]

    @property
    def reference(self):
        """Short code people can read out loud at the counter, e.g. CT-2026-00012."""
        if self.is_demo:
            return f"CT-DEMO-{self.pk:05d}"  # fake chart data is always recognizable
        year = self.created_at.year if self.created_at else ""
        return f"CT-{year}-{self.pk:05d}"

    @property
    def is_final(self):
        return self.status in FINAL_STATUSES

    def __str__(self):
        return f"{self.reference} · {self.get_request_type_display()} · {self.student}"


class RequestItem(models.Model):
    request = models.ForeignKey(ClearanceRequest, on_delete=models.CASCADE, related_name="items")
    label = models.CharField(max_length=160)
    item_type = models.CharField(max_length=12, choices=ItemType.choices)
    issued_by = models.CharField(max_length=120, blank=True)
    help_text = models.CharField(max_length=255, blank=True)
    required = models.BooleanField(default=True)
    is_placeholder = models.BooleanField(default=False)
    order = models.PositiveIntegerField(default=0)

    is_complete = models.BooleanField(default=False)
    value = models.CharField(max_length=120, blank=True, help_text="For VALUE items, e.g. NSTP serial number.")
    note = models.CharField(max_length=255, blank=True)
    completed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["order", "id"]


class StatusHistory(models.Model):
    request = models.ForeignKey(ClearanceRequest, on_delete=models.CASCADE, related_name="history")
    from_status = models.CharField(max_length=20, choices=Status.choices, blank=True)
    to_status = models.CharField(max_length=20, choices=Status.choices)
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name="+")
    note = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at", "id"]
        verbose_name_plural = "status history"
