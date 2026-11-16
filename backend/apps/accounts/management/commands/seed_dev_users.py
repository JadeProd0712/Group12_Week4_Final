"""
DEVELOPMENT ONLY: creates one test account per role so you can try logging in.

    python manage.py seed_dev_users

Safe to run more than once (it updates the same accounts).
Refuses to run when DEBUG=False, so it can never touch a real server.
The Super Admin is NOT created here — use `python manage.py createsuperuser`.
"""

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from apps.accounts.models import Role, User

DEV_PASSWORD = "ClearPath#Dev2026"

DEV_USERS = [
    {"email": "staff@clearpath.test", "first_name": "Dana", "last_name": "Reyes", "role": Role.DEPARTMENT_STAFF},
    {"email": "registrar@clearpath.test", "first_name": "Rosa", "last_name": "Mendoza", "role": Role.REGISTRAR},
    {
        "email": "student@clearpath.test",
        "first_name": "Juan",
        "last_name": "Dela Cruz",
        "role": Role.STUDENT,
        "student_id": "023A-99999",  # clearly fake ID in the school's format
    },
]


class Command(BaseCommand):
    help = "Create test Staff, Registrar and Student accounts (development only)."

    def handle(self, *args, **options):
        if not settings.DEBUG:
            raise CommandError("seed_dev_users only runs when DEBUG=True. Never use it in production.")

        for data in DEV_USERS:
            data = dict(data)
            email = data.pop("email")
            user, created = User.objects.update_or_create(
                email=email,
                defaults={**data, "is_active": True, "is_email_verified": True},
            )
            user.set_password(DEV_PASSWORD)
            user.full_clean()
            user.save()
            login_with = user.student_id or user.email
            verb = "Created" if created else "Updated"
            self.stdout.write(f"  {verb} {user.get_role_display():<17} login: {login_with}")

        self.stdout.write(self.style.SUCCESS(f"\nAll test accounts use the password: {DEV_PASSWORD}"))
