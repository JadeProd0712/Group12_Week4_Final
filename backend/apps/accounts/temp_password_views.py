"""
Registrar → "New password" for a student who forgot their password AND can't use their email.

    POST /api/registrar/students/<id>/temporary-password/   { current_password }   (registrar only)
         → { temporary_password }  shown ONCE to the registrar, who gives it to the student in person
    POST /api/auth/change-password-required/                 { new_password, confirm_password }
         → the student replaces the temporary password; normal access returns

Rules (why):
- The registrar re-types THEIR password  → a session left open can't be abused.
- The system generates the password      → no guessable "12345"; the registrar never picks it.
- must_change_password=True             → the student must choose their own at next login,
                                            so the registrar never knows the final password.
- Old sessions are ended                → anyone already logged in as the student is signed out.
- Never stored readable, never logged, never in emails, notifications or the activity log.
- Only ACTIVE student accounts; registrars, disabled and not-yet-activated accounts are refused.
"""

import logging
import secrets

from django.contrib.auth.password_validation import validate_password
from django.core.cache import cache
from django.core.exceptions import ValidationError as DjangoValidationError
from django.shortcuts import get_object_or_404
from rest_framework import serializers, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken

from apps.activity_logs.models import log_activity
from apps.notifications.models import notify
from core.permissions import IsRegistrar

from . import tokens
from .auth import set_refresh_cookie
from .models import AccountStatus, Role, User
from .serializers import UserSerializer

log = logging.getLogger(__name__)

# no look-alikes: 0/O, 1/l/I are left out so it's easy to read out loud
ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789"
LENGTH = 12
PER_REGISTRAR_PER_HOUR = 5
PER_STUDENT_PER_DAY = 3


def make_temporary_password():
    while True:
        pw = "".join(secrets.choice(ALPHABET) for _ in range(LENGTH))
        # at least one lowercase, one uppercase and one digit
        if any(c.islower() for c in pw) and any(c.isupper() for c in pw) and any(c.isdigit() for c in pw):
            return pw


def _over_limit(key, limit, seconds):
    count = cache.get(key, 0)
    if count >= limit:
        return True
    cache.set(key, count + 1, timeout=seconds)
    return False


class TemporaryPasswordView(APIView):
    permission_classes = [IsAuthenticated, IsRegistrar]

    def post(self, request, pk):
        registrar = request.user
        if not registrar.check_password(request.data.get("current_password") or ""):
            return Response({"current_password": ["Your password is incorrect."]}, status=400)

        student = get_object_or_404(User, pk=pk)
        if student.role != Role.STUDENT:
            return Response({"detail": "Temporary passwords are only for student accounts."}, status=400)
        if student.account_status == AccountStatus.DISABLED:
            return Response({"detail": "This account is disabled. Enable it first."}, status=400)
        if student.account_status == AccountStatus.NOT_ACTIVATED:
            return Response({"detail": "This student hasn't activated yet. Send the activation link instead."}, status=400)

        # double-tap guard + rate limits
        if not cache.add(f"temp-pw-lock:{student.pk}", 1, timeout=10):
            return Response({"detail": "A temporary password was just created. Please wait a moment."}, status=409)
        if _over_limit(f"temp-pw-reg:{registrar.pk}", PER_REGISTRAR_PER_HOUR, 60 * 60):
            return Response({"detail": "Too many temporary passwords this hour. Try again later."}, status=429)
        if _over_limit(f"temp-pw-stu:{student.pk}", PER_STUDENT_PER_DAY, 24 * 60 * 60):
            return Response({"detail": "This student already got 3 temporary passwords today."}, status=429)

        temporary = make_temporary_password()
        student.set_password(temporary)  # stored only as a hash, like every password
        student.must_change_password = True
        student.save(update_fields=["password", "must_change_password"])
        tokens.end_all_sessions(student)

        log_activity(registrar, "TEMP_PASSWORD_ISSUED",
                     f"{registrar.full_name} issued a temporary password for {student.full_name}", student.student_id or "")
        notify(student, "Your password was reset", "The Registrar's Office gave you a temporary password. Choose your own when you log in.",
               kind="ACCOUNT")
        if student.email:
            try:
                tokens.send_template(student.email, "Your ClearTrack password was reset", "temp_password_notice", {"user": student})
            except Exception:  # noqa: BLE001 — the reset itself succeeded; never block on email
                log.warning("Could not send the temporary-password notice (student id %s)", student.pk)

        return Response({"temporary_password": temporary, "student": student.full_name}, status=201)


class RequiredChangeSerializer(serializers.Serializer):
    new_password = serializers.CharField(trim_whitespace=False)
    confirm_password = serializers.CharField(trim_whitespace=False)


class ChangePasswordRequiredView(APIView):
    """The student replaces the temporary password (the only thing they can do until then)."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        if not user.must_change_password:
            return Response({"detail": "You don't need to change your password."}, status=400)
        data = RequiredChangeSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        new, confirm = data.validated_data["new_password"], data.validated_data["confirm_password"]
        if new != confirm:
            return Response({"confirm_password": ["Passwords don't match."]}, status=400)
        if user.check_password(new):
            return Response({"new_password": ["Choose a new password, not the temporary one."]}, status=400)
        try:
            validate_password(new, user=user)
        except DjangoValidationError as error:
            return Response({"new_password": list(error.messages)}, status=400)

        user.set_password(new)
        user.must_change_password = False
        user.save(update_fields=["password", "must_change_password"])
        tokens.end_all_sessions(user)
        log_activity(user, "PASSWORD_CHANGED", f"{user.full_name} replaced their temporary password", user.student_id or "")

        refresh = RefreshToken.for_user(user)  # fresh, normal session on this device
        response = Response({**UserSerializer(user, context={"request": request}).data, "access": str(refresh.access_token)},
                            status=status.HTTP_200_OK)
        set_refresh_cookie(response, str(refresh))
        return response
