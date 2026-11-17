from django.contrib.auth.models import update_last_login
from django.core.cache import cache
from django.db.models import Q
from rest_framework import status
from rest_framework.exceptions import AuthenticationFailed, Throttled
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.parsers import MultiPartParser
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError
from rest_framework_simplejwt.serializers import TokenRefreshSerializer
from rest_framework_simplejwt.tokens import RefreshToken

from apps.activity_logs.models import log_activity

from .avatars import AvatarError, process_avatar
from .auth import clear_refresh_cookie, get_refresh_cookie, set_refresh_cookie
from .models import User
from .serializers import (
    ChangePasswordSerializer,
    IdentifierSerializer,
    LoginSerializer,
    SetPasswordSerializer,
    StudentIdSerializer,
    UserSerializer,
)
from .student_id import normalize_student_id
from . import tokens
from .models import AccountToken

# One message for EVERY login failure (unknown user, wrong password, inactive
# account, empty fields). A different message would tell attackers which
# Student IDs / emails exist.
LOGIN_FAILED = "Incorrect ID/email or password."


def find_user(identifier):
    """Emails contain '@'; anything else is treated as a Student ID."""
    identifier = identifier.strip()
    if "@" in identifier:
        query = Q(email__iexact=identifier)
    else:
        # no format check here on purpose — unknown IDs just fail generically
        query = Q(student_id=normalize_student_id(identifier))
    return User.objects.filter(query).first()


def login_failed():
    return Response({"detail": LOGIN_FAILED}, status=status.HTTP_401_UNAUTHORIZED)


class LoginView(APIView):
    """POST /api/auth/login/  { identifier, password }"""

    authentication_classes = []  # don't try to read an (old) access token here
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "login"  # rate set in settings: DEFAULT_THROTTLE_RATES

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        if not serializer.is_valid():
            return login_failed()

        identifier = serializer.validated_data["identifier"]
        password = serializer.validated_data["password"]
        user = find_user(identifier)

        if user is None:
            # Hash anyway so "unknown user" takes as long as "wrong password"
            # (stops attackers guessing accounts by response time).
            User().set_password(password)
            return login_failed()

        if not user.check_password(password) or not user.is_active:
            return login_failed()

        update_last_login(None, user)
        refresh = RefreshToken.for_user(user)

        response = Response({"user": UserSerializer(user, context={"request": request}).data, "access": str(refresh.access_token)})
        set_refresh_cookie(response, str(refresh))
        return response

    def throttled(self, request, wait):
        raise Throttled(wait, detail="Too many login attempts. Please wait a moment and try again.")


class RefreshView(APIView):
    """POST /api/auth/refresh/ — uses the httpOnly cookie, returns a new access token."""

    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        token = get_refresh_cookie(request)
        if not token:
            return Response({"detail": "Your session has ended. Please log in again."}, status=401)

        serializer = TokenRefreshSerializer(data={"refresh": token})
        try:
            serializer.is_valid(raise_exception=True)
        except (InvalidToken, TokenError, AuthenticationFailed):
            response = Response({"detail": "Your session has ended. Please log in again."}, status=401)
            clear_refresh_cookie(response)
            return response

        data = serializer.validated_data
        response = Response({"access": data["access"]})
        if "refresh" in data:  # token rotation: a new refresh token each time
            set_refresh_cookie(response, data["refresh"])
        return response


class LogoutView(APIView):
    """POST /api/auth/logout/ — blacklists the refresh token and clears the cookie."""

    authentication_classes = []
    permission_classes = [AllowAny]  # logging out must work even if the access token expired

    def post(self, request):
        token = get_refresh_cookie(request)
        if token:
            try:
                RefreshToken(token).blacklist()
            except TokenError:
                pass  # already invalid — nothing to do
        response = Response(status=status.HTTP_204_NO_CONTENT)
        clear_refresh_cookie(response)
        return response


class MeView(APIView):
    """GET /api/auth/me/ — the currently logged-in user. PATCH — edit your own name."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(UserSerializer(request.user, context={"request": request}).data)

    def patch(self, request):
        """Edit your own name (first_name, last_name only). See profile_views.py."""
        from .profile_views import update_profile

        return update_profile(request)


class AvatarView(APIView):
    """
    POST   /api/auth/me/avatar/  (multipart, field "avatar") → upload or replace the profile picture
    DELETE /api/auth/me/avatar/                              → remove it (initials are shown instead)
    """

    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser]

    def post(self, request):
        upload = request.FILES.get("avatar")
        if upload is None:
            return Response({"avatar": ["Choose a photo to upload."]}, status=status.HTTP_400_BAD_REQUEST)
        # Double-tap guard: while one upload is running, a second one gets 409.
        lock = f"avatar-upload:{request.user.pk}"
        if not cache.add(lock, 1, timeout=30):
            return Response({"detail": "Your photo is still uploading."}, status=status.HTTP_409_CONFLICT)
        try:
            try:
                clean = process_avatar(upload)
            except AvatarError as error:
                return Response({"avatar": [str(error)]}, status=status.HTTP_400_BAD_REQUEST)

            user = request.user
            old_name = user.avatar.name if user.avatar else None
            user.avatar.save(clean.name, clean, save=False)
            user.save(update_fields=["avatar"])
            # Delete the old file only after the new one is saved, so a failure never leaves the user with nothing.
            if old_name and old_name != user.avatar.name:
                user.avatar.storage.delete(old_name)
            return Response(UserSerializer(user, context={"request": request}).data)
        finally:
            cache.delete(lock)

    def delete(self, request):
        user = request.user
        if user.avatar:
            user.avatar.delete(save=False)  # removes the file from disk
            user.avatar = ""
            user.save(update_fields=["avatar"])
        return Response(UserSerializer(user, context={"request": request}).data)


# --- Activation + forgot password (one mechanism) ------------------------------

# The SAME answer for found and not-found accounts, so nobody can check which IDs exist.
LINK_SENT = "If this ID is in our records, we sent a link to the school email on file. Check your inbox and spam folder."


class AccountLinkThrottleMixin:
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "account_link"

    def throttled(self, request, wait):
        raise Throttled(wait, detail="Too many requests. Please wait a while and try again.")


class ActivationRequestView(AccountLinkThrottleMixin, APIView):
    """POST /api/auth/activation/  { student_id }  → emails an activation link if the student isn't active yet."""

    def post(self, request):
        serializer = StudentIdSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = tokens.find_student_by_id(serializer.validated_data["student_id"])
        if user and user.is_active:
            if user.has_usable_password():
                # Already active → a reset link is what they actually need.
                tokens.send_account_link_quietly(user, AccountToken.Purpose.RESET)
            else:
                tokens.send_account_link_quietly(user, AccountToken.Purpose.ACTIVATE)
        return Response({"detail": LINK_SENT})


class ForgotPasswordView(AccountLinkThrottleMixin, APIView):
    """POST /api/auth/password/forgot/  { identifier }  (Student ID or email)."""

    def post(self, request):
        serializer = IdentifierSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = tokens.find_user_by_identifier(serializer.validated_data["identifier"])
        if user and user.is_active:
            purpose = AccountToken.Purpose.RESET if user.has_usable_password() else AccountToken.Purpose.ACTIVATE
            tokens.send_account_link_quietly(user, purpose)
        return Response({"detail": LINK_SENT.replace("this ID", "this ID or email")})


INVALID_LINK = "This link has expired or was already used. Request a new one."


class TokenCheckView(APIView):
    """GET /api/auth/password/check/?token=...  → which page mode to show (no secrets returned)."""

    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request):
        token = AccountToken.find_valid(request.query_params.get("token"))
        if token is None or not token.user.is_active:
            return Response({"valid": False, "detail": INVALID_LINK}, status=status.HTTP_400_BAD_REQUEST)
        return Response({
            "valid": True,
            "mode": "activate" if token.purpose == AccountToken.Purpose.ACTIVATE else "reset",
            "first_name": token.user.first_name,
        })


class SetPasswordView(APIView):
    """POST /api/auth/password/set/  { token, password, confirm_password }"""

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "login"

    def post(self, request):
        token = AccountToken.find_valid(request.data.get("token"))
        if token is None or not token.user.is_active:
            return Response({"detail": INVALID_LINK, "code": "invalid_token"}, status=status.HTTP_400_BAD_REQUEST)
        serializer = SetPasswordSerializer(data=request.data, context={"user": token.user})
        serializer.is_valid(raise_exception=True)
        mode = "activate" if token.purpose == AccountToken.Purpose.ACTIVATE else "reset"
        tokens.complete_password(token, serializer.validated_data["password"])
        label = token.user.student_id or token.user.email
        log_activity(token.user, "ACCOUNT_ACTIVATED" if mode == "activate" else "PASSWORD_RESET",
                     f"{token.user.full_name} {'activated their account' if mode == 'activate' else 'reset their password'}",
                     target_label=label)
        return Response({"detail": "Your password is set. You can now log in.", "mode": mode})


class ChangePasswordView(APIView):
    """POST /api/auth/password/change/ — logged-in user changes their own password."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        user = request.user
        user.set_password(serializer.validated_data["new_password"])
        user.save(update_fields=["password"])
        tokens.end_all_sessions(user)  # other devices are signed out
        try:
            tokens.send_password_changed(user)
        except Exception:  # the password IS changed; a mail outage must not undo that
            pass
        refresh = RefreshToken.for_user(user)  # keep THIS device signed in
        response = Response({"detail": "Password changed.", "access": str(refresh.access_token)})
        set_refresh_cookie(response, str(refresh))
        return response
