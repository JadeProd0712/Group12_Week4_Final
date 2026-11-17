"""
python manage.py send_test_email you@example.com

Sends one branded test email, so you can check that Brevo works.
Without BREVO_API_KEY in .env, the email is printed in this terminal instead.
"""

from django.conf import settings
from django.core.mail import EmailMultiAlternatives
from django.core.management.base import BaseCommand, CommandError
from django.core.validators import validate_email
from django.core.exceptions import ValidationError
from django.template.loader import render_to_string


class Command(BaseCommand):
    help = "Send a ClearTrack test email to check the email setup (Brevo or console)."

    def add_arguments(self, parser):
        parser.add_argument("address", help="Where to send the test email")

    def handle(self, *args, address, **options):
        try:
            validate_email(address)
        except ValidationError as error:
            raise CommandError(f"'{address}' is not a valid email address.") from error

        context = {"site_name": "ClearTrack", "school_name": settings.SCHOOL_NAME, "link": settings.FRONTEND_URL}
        message = EmailMultiAlternatives(
            "ClearTrack test email",
            render_to_string("emails/test.txt", context),
            settings.DEFAULT_FROM_EMAIL,
            [address],
        )
        message.attach_alternative(render_to_string("emails/test.html", context), "text/html")
        try:
            message.send(fail_silently=False)
        except Exception as error:  # show a readable reason (wrong key, unverified sender, ...)
            raise CommandError(f"Sending failed: {error}") from error

        using = "Brevo" if settings.BREVO_API_KEY else "the console (no BREVO_API_KEY set)"
        self.stdout.write(self.style.SUCCESS(f"Test email sent to {address} using {using}."))
