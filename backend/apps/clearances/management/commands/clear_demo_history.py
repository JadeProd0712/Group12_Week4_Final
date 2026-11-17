"""
python manage.py clear_demo_history

Deletes every FAKE request made by seed_demo_history (is_demo=True, references CT-DEMO-…),
plus their checklist items, history, notifications and activity rows. Real requests are untouched.
"""

from django.conf import settings
from django.core.cache import cache
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from apps.activity_logs.models import ActivityLog
from apps.clearances.models import ClearanceRequest
from apps.notifications.models import Notification


class Command(BaseCommand):
    help = "Remove the fake dashboard history created by seed_demo_history."

    @transaction.atomic
    def handle(self, *args, **options):
        if not settings.DEBUG:
            raise CommandError("This command only runs when DEBUG=True.")
        if getattr(settings, "USE_REMOTE_DB", False):
            raise CommandError("Refusing: DATABASE_TYPE=postgres is the LIVE Supabase database. Demo data only goes into SQLite (DATABASE_TYPE=sqlite).")
        demo = ClearanceRequest.objects.filter(is_demo=True)
        ActivityLog.objects.filter(request__in=demo).delete()
        Notification.objects.filter(request__in=demo).delete()
        count = demo.count()
        demo.delete()  # items and status history are deleted with them (CASCADE)
        cache.clear()  # drop cached analytics
        self.stdout.write(self.style.SUCCESS(f"Removed {count} fake demo request(s)."))
