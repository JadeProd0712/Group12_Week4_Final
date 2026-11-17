"""
Editing your own profile (both roles).

    PATCH  /api/auth/me/                      first_name, last_name ONLY (everything else is ignored)
    PATCH  /api/auth/me/email/                REGISTRAR: change email now (needs current password)
    POST   /api/auth/me/email/request/        STUDENT: send a confirmation link to the NEW address
    DELETE /api/auth/me/email/request/        STUDENT: cancel the pending change
    POST   /api/auth/me/email/confirm/        open the link → the email changes (works logged out too)

Why students confirm by email: activation and password-reset links go to the email on file, so
the email proves who you are. If someone got into an open session, they still can't move the
account to their own inbox without access to the NEW address, and the OLD address is told.
Student ID, program and category come from the school roster and are NEVER editable here.
"""

import logging
import re
from datetime import timedelta

from django.conf import settings
from django.core.cache import cache
from django.core.validators import validate_email
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken

from apps.activity_logs.models import log_activity

from . import tokens
from .auth import set_refresh_cookie
from .models import AccountToken, Role, User
from .serializers import UserSerializer

log = logging.getLogger(__name__)

NAME_RE = re.compile(r"^[A-Za-zÀ-ÖØ-öø-ÿ][A-Za-zÀ-ÖØ-öø-ÿ .'\-]{0,49}$")
EMAIL_CHANGE_LIFETIME = timedelta(minutes=30)
EMAIL_REQUESTS_PER_HOUR = 3
NEUTRAL_SENT = "If {email} can receive email, we sent a confirmation link there. Your email changes after you open it."


class ProfileSerializer(serializers.Serializer):
    """ONLY these two fields. role, student_id, program, category, is_* … are simply not accepted."""

    first_name = serializers.CharField(max_length=50, required=False)
    last_name = serializers.CharField(max_length=50, required=False)

    def _name(self, value, label):
        value = " ".join(value.split())  # trim + collapse spaces
        if not value:
            raise serializers.ValidationError(f"Enter your {label}.")
        if not NAME_RE.match(value):
            raise serializers.ValidationError("Use letters, spaces, hyphens, apostrophes and periods only.")
        return value

    def validate_first_name(self, value):
        return self._name(value, "first name")

    def validate_last_name(self, value):
        return self._name(value, "last name")


def update_profile(request):
    """PATCH /api/auth/me/ (called from MeView)."""
    serializer = ProfileSerializer(data=request.data, partial=True)
    serializer.is_valid(raise_exception=True)
    user = request.user
    changes = []
    for field, value in serializer.validated_data.items():
        old = getattr(user, field)
        if old != value:
            changes.append(f"{field.replace('_', ' ')}: “{old}” → “{value}”")
            setattr(user, field, value)
    if changes:
        user.save(update_fields=list(serializer.validated_data.keys()))
        log_activity(user, "PROFILE_UPDATED", f"{user.full_name} updated their profile ({'; '.join(changes)})"[:255],
                     user.student_id or user.email)
    return Response(UserSerializer(user, context={"request": request}).data)


def _clean_email(value, user):
    """Returns (email, error). Same rules for both roles."""
    email = (value or "").strip().lower()
    if not email:
        return None, "Enter the new email."
    try:
        validate_email(email)
    except DjangoValidationError:
        return None, "Enter a valid email, e.g. juan@example.com."
    if email == user.email.lower():
        return None, "That's already your email."
    return email, None


def _notify_old_address(user, old_email, new_email):
    """Security notice to the OLD inbox. Never blocks the change if email is down."""
    try:
        tokens.send_template(old_email, "Your ClearTrack email was changed", "email_changed",
                             {"user": user, "old_email": old_email, "new_email": tokens.mask_email(new_email)})
    except Exception:  # noqa: BLE001 — logged without secrets, user still sees success
        log.warning("Could not send the email-changed notice for user %s", user.pk)


class RegistrarEmailView(APIView):
    """PATCH /api/auth/me/email/  { new_email, current_password }  — registrar only, applies immediately."""

    permission_classes = [IsAuthenticated]

    def patch(self, request):
        user = request.user
        if user.role != Role.REGISTRAR:
            return Response({"detail": "Students change their email with a confirmation link."}, status=403)
        if not user.check_password(request.data.get("current_password") or ""):
            return Response({"current_password": ["Your current password is incorrect."]}, status=400)
        email, error = _clean_email(request.data.get("new_email"), user)
        if error:
            return Response({"new_email": [error]}, status=400)
        if User.objects.filter(email__iexact=email).exclude(pk=user.pk).exists():
            return Response({"new_email": ["This email is already used by another account."]}, status=400)

        old = user.email
        user.email = email
        user.save(update_fields=["email"])
        tokens.end_all_sessions(user)  # other devices must log in again
        log_activity(user, "EMAIL_CHANGED", f"{user.full_name} changed their email from {old} to {email}", email)
        _notify_old_address(user, old, email)

        refresh = RefreshToken.for_user(user)  # keep THIS device signed in
        response = Response({**UserSerializer(user, context={"request": request}).data, "access": str(refresh.access_token)})
        set_refresh_cookie(response, str(refresh))
        return response


class StudentEmailRequestView(APIView):
    """POST: send a confirmation link to the new address. DELETE: cancel the pending change."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        if user.role != Role.STUDENT:
            return Response({"detail": "Use the registrar email change."}, status=403)
        if not user.check_password(request.data.get("current_password") or ""):
            return Response({"current_password": ["Your current password is incorrect."]}, status=400)
        email, error = _clean_email(request.data.get("new_email"), user)
        if error:
            return Response({"new_email": [error]}, status=400)

        key = f"email-change:{user.pk}"
        count = cache.get(key, 0)
        if count >= EMAIL_REQUESTS_PER_HOUR:
            return Response({"detail": "Too many email change requests. Please try again in an hour."}, status=429)
        cache.set(key, count + 1, timeout=60 * 60)

        # Same answer whether or not the address is free, so this can't be used to find accounts.
        taken = User.objects.filter(email__iexact=email).exclude(pk=user.pk).exists()
        if not taken:
            raw = AccountToken.issue(user, AccountToken.Purpose.EMAIL, EMAIL_CHANGE_LIFETIME, new_email=email)
            link = f"{settings.FRONTEND_URL.rstrip('/')}/confirm-email?token={raw}"
            try:
                tokens.send_template(email, "Confirm your new ClearTrack email", "email_confirm",
                                     {"user": user, "link": link, "expires_in": "30 minutes", "new_email": email})
            except Exception:  # noqa: BLE001
                log.warning("Could not send the email confirmation for user %s", user.pk)
                return Response({"detail": "We couldn't send the confirmation email right now. Please try again later."}, status=503)
        log_activity(user, "EMAIL_CHANGE_REQUESTED", f"{user.full_name} asked to change their email", user.student_id or "")
        return Response({"detail": NEUTRAL_SENT.format(email=email), "pending_email": email})

    def delete(self, request):
        AccountToken.objects.filter(user=request.user, purpose=AccountToken.Purpose.EMAIL, used_at__isnull=True).update(used_at=timezone.now())
        return Response(UserSerializer(request.user, context={"request": request}).data)


class EmailConfirmView(APIView):
    """POST /api/auth/me/email/confirm/  { token } — the link from the email."""

    authentication_classes = []
    permission_classes = [AllowAny]

    @transaction.atomic
    def post(self, request):
        token = AccountToken.find_valid(request.data.get("token"))
        if token is None or token.purpose != AccountToken.Purpose.EMAIL or not token.user.is_active:
            return Response({"detail": "This link has expired or was already used. Ask for a new one from your profile."}, status=400)
        user, new_email = token.user, token.new_email
        token.used_at = timezone.now()
        token.save(update_fields=["used_at"])
        if User.objects.filter(email__iexact=new_email).exclude(pk=user.pk).exists():
            return Response({"detail": "That email is now used by another account. Choose a different one."}, status=409)
        old = user.email
        user.email = new_email
        user.is_email_verified = True
        user.save(update_fields=["email", "is_email_verified"])
        tokens.end_all_sessions(user)
        log_activity(user, "EMAIL_CHANGED", f"{user.full_name} changed their email from {old} to {new_email}", user.student_id or new_email)
        _notify_old_address(user, old, new_email)
        return Response({"detail": "Your email was changed. Log in again with your Student ID or new email."})
