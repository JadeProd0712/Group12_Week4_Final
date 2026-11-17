"""
DEVELOPMENT ONLY: creates the test accounts.

    python manage.py seed_dev_users

Safe to run more than once (it updates the same accounts). Refuses to run when
DEBUG=False, so it can never touch a real server. All data here is clearly FAKE.
For accounts + demo requests, run `python manage.py seed_demo` instead.
"""

from django.conf import settings
from django.utils import timezone
from django.core.management.base import BaseCommand, CommandError

from apps.accounts.models import Role, User

DEV_PASSWORD = "ClearTrack#Dev2026"

# SAMPLE DATA — fake people, fake IDs in the school's format.
DEV_USERS = [
    {"email": "registrar@cleartrack.test", "first_name": "Rosa", "last_name": "Mendoza", "role": Role.REGISTRAR},
    {
        "email": "juan.delacruz@cleartrack.test", "first_name": "Juan", "last_name": "Dela Cruz",
        "role": Role.STUDENT, "student_id": "023A-99999", "program": "BS Information Technology",
        "category": "GRADUATING",
    },
    {
        "email": "maria.santos@cleartrack.test", "first_name": "Maria", "last_name": "Santos",
        "role": Role.STUDENT, "student_id": "023A-99998", "program": "BS Business Administration",
        "category": "TRANSFERRING",
    },
    {
        # NOT activated on purpose: use it to test "Activate your account".
        "email": "ana.reyes@cleartrack.test", "first_name": "Ana", "last_name": "Reyes",
        "role": Role.STUDENT, "student_id": "023A-99997", "program": "BS Computer Science",
        "category": "GRADUATING", "activate": False,
    },
]

# Test accounts from the old 4-role plan. Removed if they have no requests.
OLD_DEV_EMAILS = ["staff@clearpath.test", "registrar@clearpath.test", "student@clearpath.test"]


class Command(BaseCommand):
    help = "Create test Registrar and Student accounts (development only)."

    def handle(self, *args, **options):
        if not settings.DEBUG:
            raise CommandError("This command only runs when DEBUG=True. Never use it in production.")
        if getattr(settings, "USE_REMOTE_DB", False):
            raise CommandError("Refusing: DATABASE_TYPE=postgres is the LIVE Supabase database. Demo data only goes into SQLite (DATABASE_TYPE=sqlite).")

        for email in OLD_DEV_EMAILS:
            user = User.objects.filter(email=email).first()
            if user and not user.clearance_requests.exists():
                user.delete()

        for data in DEV_USERS:
            data = dict(data)
            email = data.pop("email")
            activate = data.pop("activate", True)
            user, created = User.objects.update_or_create(
                email=email, defaults={**data, "is_active": True, "is_email_verified": activate},
            )
            if activate:
                user.set_password(DEV_PASSWORD)
                user.activated_at = user.activated_at or timezone.now()  # demo accounts count as activated
            else:
                user.set_unusable_password()
            user.full_clean()
            user.save()
            login_with = user.student_id or user.email
            state = "" if activate else "  (not activated: try Activate your account)"
            verb = "Created" if created else "Updated"
            self.stdout.write(f"  {verb} {user.get_role_display():<10} {login_with}{state}")

        self.stdout.write(self.style.SUCCESS(f"\nTest password: {DEV_PASSWORD}"))
