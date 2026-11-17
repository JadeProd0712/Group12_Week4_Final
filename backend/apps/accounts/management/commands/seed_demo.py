"""
DEVELOPMENT ONLY: test accounts + two complete demo workflows.

    python manage.py seed_demo           # add demo requests if they don't exist yet
    python manage.py seed_demo --reset   # delete the demo students' requests and start over

Demo 1: Juan Dela Cruz (023A-99999, graduating)
        Application for Graduation, Under Review, some items already checked,
        plus an older Good Moral request that was claimed (shows History).
Demo 2: Maria Santos (023A-99998, transferring)
        Honorable Dismissal + TOR in one request, just Submitted.
All names, IDs and details are FAKE sample data.
"""

from datetime import timedelta

from django.conf import settings
from django.core.management import call_command
from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone

from apps.accounts.models import User
from apps.activity_logs.models import ActivityLog
from apps.clearances import services
from apps.clearances.models import ClearanceRequest, DocumentType


class Command(BaseCommand):
    help = "Create test accounts and demo clearance requests (development only)."

    def add_arguments(self, parser):
        parser.add_argument("--reset", action="store_true", help="Delete the demo students' requests first.")

    def handle(self, *args, **options):
        if not settings.DEBUG:
            raise CommandError("This command only runs when DEBUG=True. Never use it in production.")
        if getattr(settings, "USE_REMOTE_DB", False):
            raise CommandError("Refusing: DATABASE_TYPE=postgres is the LIVE Supabase database. Demo data only goes into SQLite (DATABASE_TYPE=sqlite).")
        call_command("seed_dev_users")

        registrar = User.objects.get(email="registrar@cleartrack.test")
        juan = User.objects.get(student_id="023A-99999")
        maria = User.objects.get(student_id="023A-99998")
        demo_students = [juan, maria]

        if options["reset"]:
            ActivityLog.objects.filter(request__student__in=demo_students).delete()
            ClearanceRequest.objects.filter(student__in=demo_students).delete()
            for student in demo_students:
                student.notifications.all().delete()

        if ClearanceRequest.objects.filter(student__in=demo_students).exists():
            self.stdout.write("Demo requests already exist (use --reset to start over).")
            return

        doc = {d.slug: d.pk for d in DocumentType.objects.all()}

        # Juan: an older, finished Good Moral request (appears in History and Claims).
        old = services.create_request(juan, {
            "category": "GRADUATING",
            "documents": [{"document_type": doc["certification-good-moral"], "copy_option": "Original", "copies": 1}],
            "answers": {"purpose": "Employment", "year_entered": 2023, "first_time_job_seeker": True},
        })
        services.transition(old.pk, "receive", registrar)
        for item in old.items.all():
            services.set_item(old.pk, item.pk, registrar, True)
        services.transition(old.pk, "approve", registrar)
        services.transition(old.pk, "ready", registrar, fields={
            "claim_date": timezone.localdate(), "or_number": "0012345", "amount": 50,
        })
        services.transition(old.pk, "claim", registrar)
        ClearanceRequest.objects.filter(pk=old.pk).update(created_at=timezone.now() - timedelta(days=21))

        # Juan: Application for Graduation, Under Review, 2 required items checked.
        grad = services.create_request(juan, {
            "category": "GRADUATING",
            "documents": [{"document_type": doc["application-for-graduation"]}],
            "answers": {
                "semester": "Second semester", "school_year": "2026-2027", "date_of_admission": "August 2023",
                "thesis_title": "ClearTrack: A Paperless Clearance Status Checker", "with_honors": False,
                "contact_number": "0917 000 0000", "address": "Brgy. Sample, Lucena City, Quezon",
                "subjects": "IT 401, 3, Prof. A. Sample\nIT 402, 6, Prof. B. Sample\nGE 110, 3, Prof. C. Sample",
            },
        })
        services.transition(grad.pk, "receive", registrar)
        for item in grad.items.filter(required=True)[:2]:
            services.set_item(grad.pk, item.pk, registrar, True)

        # Maria: transferring, Honorable Dismissal + TOR in ONE request, just submitted.
        services.create_request(maria, {
            "category": "TRANSFERRING",
            "documents": [
                {"document_type": doc["honorable-dismissal"], "copy_option": "Original"},
                {"document_type": doc["transcript-of-records"], "copy_option": "Original", "copies": 1},
            ],
            "answers": {"purpose": "Transfer", "copy_for": "Sample State University", "year_entered": 2023},
            "student_note": "Transferring next semester.",
        })

        self.stdout.write(self.style.SUCCESS("Demo requests created for Juan (023A-99999) and Maria (023A-99998)."))
