from django.contrib.auth.models import update_last_login
from django.db.models import Q
from rest_framework import status
from rest_framework.exceptions import AuthenticationFailed, Throttled
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError
from rest_framework_simplejwt.serializers import TokenRefreshSerializer
from rest_framework_simplejwt.tokens import RefreshToken

from .auth import clear_refresh_cookie, get_refresh_cookie, set_refresh_cookie
from .models import User
from .serializers import LoginSerializer, UserSerializer
from .student_id import normalize_student_id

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

        response = Response({"user": UserSerializer(user).data, "access": str(refresh.access_token)})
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
    """GET /api/auth/me/ — the currently logged-in user."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(UserSerializer(request.user).data)
