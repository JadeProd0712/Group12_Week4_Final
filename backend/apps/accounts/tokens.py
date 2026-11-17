"""
Activation and password reset — ONE mechanism, two purposes.

1. Someone types a Student ID (or email for reset).
2. If it matches an account, we email a one-time link to the email ON FILE
   (never to an address typed on the form).
3. The page ALWAYS answers the same way, so nobody can test which IDs exist.
4. The link opens /set-password?token=..., the student sets a password, done.
"""

from django.conf import settings
from django.core.cache import cache
from django.core.mail import EmailMultiAlternatives
from django.template.loader import render_to_string
from django.utils import timezone
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken

from .models import AccountToken, Role, User
from .student_id import normalize_student_id

import logging

log = logging.getLogger(__name__)

SITE_NAME = "ClearTrack"


def find_student_by_id(student_id):
    sid = normalize_student_id(student_id)
    if not sid:
        return None
    return User.objects.filter(student_id=sid, role=Role.STUDENT).first()


def find_user_by_identifier(identifier):
    identifier = (identifier or "").strip()
    if "@" in identifier:
        return User.objects.filter(email__iexact=identifier).first()
    return find_student_by_id(identifier)


def _under_hourly_limit(user):
    """Max N link emails per account per hour, so nobody can flood a student's inbox."""
    key = f"account-links:{user.pk}"
    count = cache.get(key, 0)
    if count >= settings.ACCOUNT_LINKS_PER_HOUR_PER_ID:
        return False
    cache.set(key, count + 1, timeout=60 * 60)
    return True


def send_template(to_address, subject, template, context):
    """Renders emails/<template>.html + .txt (branded) and sends them to one address."""
    context = {"site_name": SITE_NAME, "school_name": settings.SCHOOL_NAME, **context}
    text = render_to_string(f"emails/{template}.txt", context)
    html = render_to_string(f"emails/{template}.html", context)
    message = EmailMultiAlternatives(subject, text, settings.DEFAULT_FROM_EMAIL, [to_address])
    message.attach_alternative(html, "text/html")
    message.send(fail_silently=False)


def _send(user, subject, template, context):
    send_template(user.email, subject, template, {"user": user, **context})


def send_account_link_quietly(user, purpose):
    """
    For the PUBLIC pages (Activate, Forgot password): if the email service fails we log it
    (no secrets, no address) and carry on, so the page answers exactly the same as for an
    unknown ID. A visible error here would tell strangers which Student IDs exist.
    """
    try:
        return send_account_link(user, purpose)
    except Exception:  # noqa: BLE001
        log.exception("Email service failed while sending a %s link (user id %s)", purpose, user.pk)
        return False


def send_account_link(user, purpose):
    """Creates a token and emails the link. Returns False if the hourly limit was reached."""
    if not _under_hourly_limit(user):
        return False
    lifetime = settings.ACCOUNT_TOKEN_LIFETIME[purpose]
    raw = AccountToken.issue(user, purpose, lifetime)
    link = f"{settings.FRONTEND_URL.rstrip('/')}/set-password?token={raw}"
    hours = int(lifetime.total_seconds() // 3600)
    minutes = int(lifetime.total_seconds() // 60)
    expires_in = f"{hours} hours" if hours >= 1 else f"{minutes} minutes"
    if purpose == AccountToken.Purpose.ACTIVATE:
        _send(user, f"Activate your {SITE_NAME} account", "activate", {"link": link, "expires_in": expires_in})
    else:
        _send(user, f"Reset your {SITE_NAME} password", "reset", {"link": link, "expires_in": expires_in})
    return True


def end_all_sessions(user):
    """Blacklists every refresh token of this user, so old logins stop working."""
    for outstanding in OutstandingToken.objects.filter(user=user):
        BlacklistedToken.objects.get_or_create(token=outstanding)


def complete_password(token, password):
    """Sets the password from a valid token and marks the token used."""
    user = token.user
    user.set_password(password)
    if token.purpose == AccountToken.Purpose.ACTIVATE or not user.activated_at:
        user.activated_at = user.activated_at or timezone.now()
    user.is_email_verified = True  # they opened a link sent to this email
    user.save()
    token.used_at = timezone.now()
    token.save(update_fields=["used_at"])
    end_all_sessions(user)
    try:
        send_password_changed(user)
    except Exception:  # noqa: BLE001 — the password IS set; a mail outage must not undo that
        log.exception("Email service failed while sending the password-changed notice (user id %s)", user.pk)
    return user


def send_password_changed(user):
    """Security notice: if it wasn't them, they know to contact the registrar."""
    _send(user, f"Your {SITE_NAME} password was set", "password_changed", {"login_link": f"{settings.FRONTEND_URL.rstrip('/')}/login"})


def mask_email(email):
    """j***@gmail.com — only ever shown to the registrar or to the logged-in owner."""
    name, _, domain = email.partition("@")
    return f"{name[:1]}***@{domain}" if domain else email
