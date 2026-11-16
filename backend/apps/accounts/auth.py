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
