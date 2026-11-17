"""
Helpers for the refresh-token cookie.

- The ACCESS token (short-lived, 15 min) is returned in the JSON body. React
  keeps it in memory only (not localStorage), so injected scripts can't steal
  a long-lived token.
- The REFRESH token (7 days) is stored in an httpOnly cookie. JavaScript can't
  read it; the browser sends it automatically to /api/auth/ only.
"""

from django.conf import settings


def set_refresh_cookie(response, refresh_token):
    cfg = settings.AUTH_COOKIE
    response.set_cookie(
        cfg["NAME"],
        refresh_token,
        max_age=int(settings.SIMPLE_JWT["REFRESH_TOKEN_LIFETIME"].total_seconds()),
        httponly=True,
        secure=cfg["SECURE"],
        samesite=cfg["SAMESITE"],
        path=cfg["PATH"],
    )


def clear_refresh_cookie(response):
    cfg = settings.AUTH_COOKIE
    response.delete_cookie(cfg["NAME"], path=cfg["PATH"], samesite=cfg["SAMESITE"])


def get_refresh_cookie(request):
    return request.COOKIES.get(settings.AUTH_COOKIE["NAME"])


# --- Temporary-password gate ------------------------------------------------------

from rest_framework.exceptions import PermissionDenied  # noqa: E402
from rest_framework_simplejwt.authentication import JWTAuthentication  # noqa: E402

PASSWORD_CHANGE_REQUIRED = "password_change_required"
# The ONLY endpoints a user with a temporary password may call:
GATE_ALLOWED = ("/api/auth/me/", "/api/auth/change-password-required/", "/api/auth/logout/", "/api/auth/refresh/")


class PasswordChangeRequired(PermissionDenied):
    default_detail = "Set a new password first."
    default_code = PASSWORD_CHANGE_REQUIRED


class GatedJWTAuthentication(JWTAuthentication):
    """
    Normal JWT login, plus one rule enforced on the SERVER (not just hidden in React):
    after the registrar issues a temporary password, the student can only read their own
    profile and set a new password. Every other endpoint answers 403 with
    code "password_change_required", which the app uses to show the Set-new-password page.
    """

    def authenticate(self, request):
        result = super().authenticate(request)
        if result is not None:
            user = result[0]
            if getattr(user, "must_change_password", False):
                path = request.path
                allowed = path in GATE_ALLOWED and (path != "/api/auth/me/" or request.method == "GET")
                if not allowed:
                    # body: {"detail": "...", "code": "password_change_required"}
                    raise PasswordChangeRequired({"detail": PasswordChangeRequired.default_detail, "code": PASSWORD_CHANGE_REQUIRED})
        return result
