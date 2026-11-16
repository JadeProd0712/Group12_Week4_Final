from django.conf import settings
from django.db import models


class Notification(models.Model):
    """A message in a user's bell. Created by the server whenever a request changes."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="notifications")
    title = models.CharField(max_length=140)
    message = models.TextField(blank=True)
    kind = models.CharField(max_length=30, blank=True, help_text="Usually the new request status.")
    request = models.ForeignKey(
        "clearances.ClearanceRequest", on_delete=models.CASCADE, null=True, blank=True, related_name="notifications"
    )
    is_read = models.BooleanField(default=False, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]

    def __str__(self):
        return f"{self.user}: {self.title}"


def notify(user, title, message="", kind="", request=None):
    return Notification.objects.create(user=user, title=title, message=message, kind=kind, request=request)
