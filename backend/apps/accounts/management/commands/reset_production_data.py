"""
python manage.py reset_production_data --yes-i-am-sure          (and ALLOW_DATA_RESET=true)

DANGER: wipes the database down to ONE account (the admin in ADMIN_EMAIL):
  deleted → every other account (students, other registrars), requests, documents on requests,
            checklist ticks, status history, notifications, uploaded files, import batches,
            activation/reset tokens, activity log, demo history, the heartbeat row
  kept    → the admin account, office settings, and (by default) the document types
            (use --drop-document-types to delete those too; they are re-seeded only by migrations)

Two locks so it can't run by accident: the --yes-i-am-sure flag AND the env var
ALLOW_DATA_RESET=true. It is NEVER part of build or start commands. Runs in one transaction.
"""

import os

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken

from apps.accounts.models import AccountToken, ImportBatch, User
from apps.activity_logs.models import ActivityLog
from apps.clearances.models import ClearanceRequest, DocumentType, StudentUpload
from apps.notifications.models import Notification
from core.models import Heartbeat


class Command(BaseCommand):
    help = "DANGER: delete all data except the admin account (needs --yes-i-am-sure and ALLOW_DATA_RESET=true)."

    def add_arguments(self, parser):
        parser.add_argument("--yes-i-am-sure", action="store_true", dest="sure")
        parser.add_argument("--drop-document-types", action="store_true",
                            help="Also delete document types (default: keep them).")

    def handle(self, *args, sure, drop_document_types, **options):
        if os.environ.get("ALLOW_DATA_RESET", "").lower() != "true":
            raise CommandError("Refusing: set the environment variable ALLOW_DATA_RESET=true for this one run.")
        if not sure:
            raise CommandError("Refusing: add --yes-i-am-sure to confirm you want to delete everything.")
        admin_email = os.environ.get("ADMIN_EMAIL", "").strip().lower()
        admin = User.objects.filter(email__iexact=admin_email).first() if admin_email else None
        if admin is None:
            raise CommandError("Set ADMIN_EMAIL to the admin account to KEEP (run bootstrap_admin first).")

        others = User.objects.exclude(pk=admin.pk)
        plan = {
            "accounts (all except the admin)": others.count(),
            "requests": ClearanceRequest.objects.count(),
            "uploaded student files": StudentUpload.objects.count(),
            "notifications": Notification.objects.count(),
            "activity log rows": ActivityLog.objects.count(),
            "import batches": ImportBatch.objects.count(),
            "account tokens": AccountToken.objects.count(),
            "document types": DocumentType.objects.count() if drop_document_types else 0,
        }
        self.stdout.write(self.style.WARNING(f"Keeping only the admin {admin.email}. Deleting:"))
        for label, n in plan.items():
            self.stdout.write(f"  - {n} {label}")

        files = [u.file for u in StudentUpload.objects.all()] + [u.avatar for u in others.exclude(avatar="")]
        with transaction.atomic():
            Notification.objects.all().delete()
            ActivityLog.objects.all().delete()
            StudentUpload.objects.all().delete()
            ClearanceRequest.objects.all().delete()  # documents, items, history go with them
            ImportBatch.objects.all().delete()
            AccountToken.objects.all().delete()
            BlacklistedToken.objects.exclude(token__user=admin).delete()
            OutstandingToken.objects.exclude(user=admin).delete()
            others.delete()
            Heartbeat.objects.all().delete()
            if drop_document_types:
                DocumentType.objects.all().delete()

        # files last (outside the transaction; a missing file is not a problem)
        removed = 0
        for f in files:
            try:
                f.storage.delete(f.name)
                removed += 1
            except Exception:  # noqa: BLE001
                pass
        self.stdout.write(self.style.SUCCESS(f"Done. Only {admin.email} is left. Removed {removed} stored file(s)."))
