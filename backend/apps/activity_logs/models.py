from django.conf import settings
from django.db import models


class ActivityLog(models.Model):
    """
    Audit trail: WHO did WHAT and WHEN. Every status change, checklist tick,
    student add/edit and CSV import writes one row. Read-only in the UI.
    """

    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name="+")
    action = models.CharField(max_length=40, db_index=True)  # e.g. REQUEST_APPROVED, STUDENT_IMPORTED
    summary = models.CharField(max_length=255)
    target_label = models.CharField(max_length=160, blank=True)  # e.g. "CT-2026-00012" or a Student ID
    request = models.ForeignKey(
        "clearances.ClearanceRequest", on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at", "-id"]

    def __str__(self):
        return self.summary


def log_activity(actor, action, summary, target_label="", request=None):
    return ActivityLog.objects.create(
        actor=actor, action=action, summary=summary[:255], target_label=target_label, request=request
    )
