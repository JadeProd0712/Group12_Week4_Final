"""
python manage.py bootstrap_admin

Creates the first REGISTRAR (admin) account from environment variables:
    ADMIN_EMAIL, ADMIN_PASSWORD           (required)
    ADMIN_FIRST_NAME, ADMIN_LAST_NAME     (optional)

- Safe to run on every deploy: if the account exists, nothing changes (the password is NEVER
  overwritten, so changing it in the app sticks).
- Refuses weak passwords (Django's validators + at least 12 characters).
- Never prints the password.
"""

import os

from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError
from django.core.validators import validate_email

from apps.accounts.models import Role, User

MIN_LENGTH = 12


class Command(BaseCommand):
    help = "Create the first registrar/admin account from ADMIN_EMAIL and ADMIN_PASSWORD (idempotent)."

    def handle(self, *args, **options):
        email = os.environ.get("ADMIN_EMAIL", "").strip().lower()
        password = os.environ.get("ADMIN_PASSWORD", "")
        if not email or not password:
            raise CommandError("Set ADMIN_EMAIL and ADMIN_PASSWORD as environment variables first.")
        try:
            validate_email(email)
        except ValidationError as error:
            raise CommandError("ADMIN_EMAIL is not a valid email address.") from error

        existing = User.objects.filter(email__iexact=email).first()
        if existing:
            if existing.role != Role.REGISTRAR:
                raise CommandError(f"{email} already exists but is not a registrar. Use another ADMIN_EMAIL.")
            self.stdout.write(f"Admin {email} already exists. Nothing changed (password not touched).")
            return

        candidate = User(email=email, role=Role.REGISTRAR)
        problems = []
        if len(password) < MIN_LENGTH:
            problems.append(f"use at least {MIN_LENGTH} characters")
        try:
            validate_password(password, user=candidate)
        except ValidationError as error:
            problems.extend(error.messages)
        if password == "ClearTrack#Dev2026":
            problems.append("don't use the development password")
        if problems:
            raise CommandError("ADMIN_PASSWORD is too weak: " + "; ".join(problems))

        User.objects.create_superuser(
            email=email,
            password=password,
            first_name=os.environ.get("ADMIN_FIRST_NAME", "").strip(),
            last_name=os.environ.get("ADMIN_LAST_NAME", "").strip(),
        )
        self.stdout.write(self.style.SUCCESS(f"Created the registrar/admin account {email}."))
