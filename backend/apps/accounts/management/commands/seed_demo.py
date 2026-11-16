"""
DEVELOPMENT ONLY: test accounts + two complete demo workflows.

    python manage.py seed_demo           # add demo requests if they don't exist yet
    python manage.py seed_demo --reset   # delete the demo students' requests and start over

Demo 1: Juan Dela Cruz (023A-99999, GRADUATING)
        Application for Graduation, Under Review, some items already checked,
        plus an older Document Request that was claimed (shows History).
Demo 2: Maria Santos (023A-99998, TRANSFERRING)
        Document Request (Honorable Dismissal + TOR), just Submitted.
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
from apps.clearances.models import ClearanceRequest


class Command(BaseCommand):
    help = "Create test accounts and demo clearance requests (development only)."

    def add_arguments(self, parser):
        parser.add_argument("--reset", action="store_true", help="Delete the demo students' requests first.")

    def handle(self, *args, **options):
        if not settings.DEBUG:
            raise CommandError("This command only runs when DEBUG=True. Never use it in production.")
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

        # Juan: an older, finished Document Request (appears in History and Claims).
        old = services.create_request(juan, {
            "request_type": "DOCUMENT_REQUEST", "documents": ["GOOD_MORAL"], "copy_type": "ORIGINAL",
            "purpose": "EMPLOYMENT", "purpose_other": "", "receiving_school": "", "first_time_job_seeker": True,
            "details": {}, "student_note": "",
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
            "request_type": "GRADUATION_APPLICATION", "documents": [], "copy_type": "", "purpose": "",
            "purpose_other": "", "receiving_school": "", "first_time_job_seeker": False, "student_note": "",
            "details": {
                "semester": "SECOND", "school_year": "2026-2027", "date_of_admission": "2023-08",
                "thesis_title": "ClearTrack: A Paperless Clearance Status Checker", "with_honors": False,
                "contact_number": "0917 000 0000", "address": "Brgy. Sample, Lucena City, Quezon",
                "subjects": [
                    {"code": "IT 401", "title": "Capstone Project 2", "units": 3, "instructor": "Prof. A. Sample"},
                    {"code": "IT 402", "title": "IT Practicum", "units": 6, "instructor": "Prof. B. Sample"},
                    {"code": "GE 110", "title": "Ethics", "units": 3, "instructor": "Prof. C. Sample"},
                ],
            },
        })
        services.transition(grad.pk, "receive", registrar)
        for item in grad.items.filter(required=True)[:2]:
            services.set_item(grad.pk, item.pk, registrar, True)

        # Maria: transferring Document Request, just submitted.
        services.create_request(maria, {
            "request_type": "DOCUMENT_REQUEST", "documents": ["HONORABLE_DISMISSAL", "TOR"],
            "copy_type": "ORIGINAL", "purpose": "TRANSFER", "purpose_other": "",
            "receiving_school": "Sample State University", "first_time_job_seeker": False, "details": {},
            "student_note": "Transferring next semester.",
        })

        self.stdout.write(self.style.SUCCESS("Demo requests created for Juan (023A-99999) and Maria (023A-99998)."))
