"""
The clearance workflow.

NEW (document types as data, 2026-11-17):
    DocumentType       ── a document the registrar offers, e.g. "Transcript of Records" (CRUD in the app)
      ├ DocumentFormField    questions the student answers (text, select, date, file …)
      └ DocumentRequirement  what the registrar ticks (signatures, attachments, values)
    ClearanceRequest   ── one submission with ONE OR MORE documents (RequestDocument rows)
      On submit we SNAPSHOT the fields and requirements onto the request, so later edits to a
      DocumentType never change requests that already exist.

Older notes below describe the original design.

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


class RequestType(models.TextChoices):  # LEGACY (pre document types)
    GRADUATION_APPLICATION = "GRADUATION_APPLICATION", "Application for Graduation"
    DOCUMENT_REQUEST = "DOCUMENT_REQUEST", "Document Request"


class Category(models.TextChoices):
    GRADUATING = "GRADUATING", "Graduating"
    TRANSFERRING = "TRANSFERRING", "Transferring"


class AppliesTo(models.TextChoices):
    """Who a form field or requirement is for (set by the registrar in the editor)."""

    BOTH = "BOTH", "Graduating and transferring"
    GRADUATING = "GRADUATING", "Graduating only"
    TRANSFERRING = "TRANSFERRING", "Transferring only"


class FieldType(models.TextChoices):
    TEXT = "text", "Short text"
    TEXTAREA = "textarea", "Long text"
    NUMBER = "number", "Number"
    DATE = "date", "Date"
    SELECT = "select", "Dropdown"
    RADIO = "radio", "Choice (radio buttons)"
    CHECKBOX = "checkbox", "Checkbox (yes / no)"
    FILE = "file", "File upload"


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


class DocumentType(models.Model):
    """
    A document the registrar offers (TOR, Good Moral, Application for Graduation, ...).
    Created and edited by the registrar in the app. Once used by a request it can only be
    ARCHIVED (hidden from new requests), never deleted, so history keeps working.
    """

    name = models.CharField(max_length=120)
    slug = models.SlugField(max_length=140, unique=True)
    description = models.TextField(blank=True)
    icon = models.CharField(max_length=40, default="FileText", help_text="Lucide icon name shown on the tile.")
    categories_allowed = models.CharField(max_length=20, choices=AppliesTo.choices, default=AppliesTo.BOTH,
                                          help_text="Who can request it.")
    fee_amount = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    requires_or_number = models.BooleanField(default=False, help_text="Registrar records an OR number before release.")
    copy_options = models.JSONField(default=list, blank=True, help_text="e.g. Original, Certified true copy")
    max_copies = models.PositiveSmallIntegerField(default=1, help_text="1 = no 'number of copies' question.")
    claim_instructions = models.TextField(blank=True)
    sort_order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)
    archived_at = models.DateTimeField(null=True, blank=True)
    version = models.PositiveIntegerField(default=1, help_text="Goes up on every edit; requests remember the version they used.")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["sort_order", "name"]

    def __str__(self):
        return self.name

    def allows(self, category):
        return self.categories_allowed in (AppliesTo.BOTH, category)


class DocumentFormField(models.Model):
    """One question on the student's form. Fields with the same `key` on several documents are asked once."""

    document_type = models.ForeignKey(DocumentType, on_delete=models.CASCADE, related_name="fields")
    key = models.SlugField(max_length=60, help_text="Machine name, e.g. purpose. Same key on two documents = one question.")
    label = models.CharField(max_length=160)
    field_type = models.CharField(max_length=10, choices=FieldType.choices, default=FieldType.TEXT)
    required = models.BooleanField(default=False)
    helper_text = models.CharField(max_length=255, blank=True)
    options = models.JSONField(default=list, blank=True, help_text="Choices for dropdown / radio.")
    validation = models.JSONField(default=dict, blank=True,
                                  help_text="min, max, min_length, max_length, regex, regex_message, file_types, max_mb")
    applies_to = models.CharField(max_length=20, choices=AppliesTo.choices, default=AppliesTo.BOTH)
    order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["order", "id"]
        constraints = [models.UniqueConstraint(fields=["document_type", "key"], name="unique_field_key_per_document")]

    def __str__(self):
        return f"{self.document_type}: {self.label}"


class DocumentRequirement(models.Model):
    """One checklist item the registrar verifies (a signature, an attached document, a value)."""

    document_type = models.ForeignKey(DocumentType, on_delete=models.CASCADE, related_name="requirements")
    label = models.CharField(max_length=160)
    item_type = models.CharField(max_length=12, choices=ItemType.choices, default=ItemType.SIGNATURE)
    issued_by = models.CharField(max_length=120, blank=True, help_text="Who signs or issues it, e.g. Librarian, PSA.")
    help_text = models.CharField(max_length=255, blank=True)
    required = models.BooleanField(default=True)
    is_placeholder = models.BooleanField(default=False, help_text="Not yet confirmed with the registrar.")
    applies_to = models.CharField(max_length=20, choices=AppliesTo.choices, default=AppliesTo.BOTH)
    order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["order", "id"]

    def __str__(self):
        return self.label


def private_storage():
    """
    Student uploads are PRIVATE: only served through the permission-checked download view.
      local       → backend/private_uploads/ (outside media/, so no URL reaches them)
      production  → the private bucket, under "private/" (no public URL; the view streams them)
    """
    from django.core.files.storage import FileSystemStorage

    if getattr(settings, "STORAGE_BUCKET", ""):
        from storages.backends.s3 import S3Storage

        options = dict(settings.STORAGES["default"]["OPTIONS"], location="private")
        return S3Storage(**options)
    return FileSystemStorage(location=settings.BASE_DIR / "private_uploads")


def upload_path(instance, filename):
    import secrets

    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else "bin"
    return f"uploads/{secrets.token_hex(16)}.{ext}"


class StudentUpload(models.Model):
    """A file a student attached to a form field (type "file"). Private: only the owner and registrars can open it."""

    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="uploads")
    request = models.ForeignKey("ClearanceRequest", on_delete=models.SET_NULL, null=True, blank=True, related_name="uploads")
    file = models.FileField(upload_to=upload_path, storage=private_storage)
    original_name = models.CharField(max_length=200)
    content_type = models.CharField(max_length=60)
    size = models.PositiveIntegerField()
    created_at = models.DateTimeField(auto_now_add=True)


class ClearanceRequest(models.Model):
    student = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="clearance_requests")
    category = models.CharField(max_length=20, choices=Category.choices)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.SUBMITTED, db_index=True)

    # Snapshot taken on submit (never changes afterwards)
    title = models.CharField(max_length=255, blank=True, help_text="e.g. 'Transcript of Records + Good Moral'.")
    form_snapshot = models.JSONField(default=list, blank=True, help_text="The merged form fields the student answered.")
    answers = models.JSONField(default=dict, blank=True, help_text="{field key: answer}")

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
        return f"{self.reference} - {self.title} - {self.student}"


class RequestDocument(models.Model):
    """One document inside a request, with the copy choice and a SNAPSHOT of the document type as submitted."""

    request = models.ForeignKey(ClearanceRequest, on_delete=models.CASCADE, related_name="documents")
    document_type = models.ForeignKey(DocumentType, on_delete=models.PROTECT, related_name="request_documents")
    name = models.CharField(max_length=120)
    copy_option = models.CharField(max_length=60, blank=True)
    copies = models.PositiveSmallIntegerField(default=1, help_text="TOTAL copies (all copy types together).")
    # A student may want more than one copy type of the same document, e.g. Original x1 AND
    # Certified true copy x2. Each line is {"option": "Original", "copies": 1}.
    # Old requests (before this field) have an empty list; copy_lines() rebuilds it from copy_option.
    copy_choices = models.JSONField(default=list, blank=True)
    snapshot = models.JSONField(default=dict, help_text="Document type (fields, requirements, fee, version) at submit time.")

    class Meta:
        ordering = ["id"]

    def __str__(self):
        return self.name

    def copy_lines(self):
        """The copy types asked for, always as a list of {option, copies} (works for old rows too)."""
        if self.copy_choices:
            return self.copy_choices
        return [{"option": self.copy_option, "copies": self.copies}] if self.copy_option else []

    def copy_summary(self):
        """Short text for CSV/print, e.g. 'Original x1 + Certified true copy x2' or '2 copies'."""
        lines = self.copy_lines()
        if not lines:
            return f"{self.copies} copies" if self.copies > 1 else ""
        if len(lines) == 1:
            line = lines[0]
            return f"{line['option']} x{line['copies']}" if line["copies"] > 1 else line["option"]
        return " + ".join(f"{line['option']} x{line['copies']}" for line in lines)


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
