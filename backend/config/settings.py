"""
Django settings for the ClearTrack backend.

Secrets and machine-specific values live in backend/.env (read with django-environ),
so this file is safe to commit.
"""

from datetime import timedelta
from pathlib import Path

import environ

BASE_DIR = Path(__file__).resolve().parent.parent

# ---------------------------------------------------------------------------
# Environment (.env)
# ---------------------------------------------------------------------------
env = environ.Env(DEBUG=(bool, False))
environ.Env.read_env(BASE_DIR / ".env")

SECRET_KEY = env("SECRET_KEY")
DEBUG = env("DEBUG")
ALLOWED_HOSTS = env.list("ALLOWED_HOSTS", default=["localhost", "127.0.0.1"])
FRONTEND_URL = env("FRONTEND_URL", default="http://localhost:5173")

# ---------------------------------------------------------------------------
# Apps
# ---------------------------------------------------------------------------
DJANGO_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
]

THIRD_PARTY_APPS = [
    "rest_framework",
    "rest_framework_simplejwt",
    "rest_framework_simplejwt.token_blacklist",  # lets logout invalidate refresh tokens
    "corsheaders",
    "anymail",  # sends email through Brevo when BREVO_API_KEY is set
]

LOCAL_APPS = [
    "core",
    "apps.accounts",
    "apps.clearances",
    "apps.notifications",
    "apps.activity_logs",
    "apps.dashboard",
]

INSTALLED_APPS = DJANGO_APPS + THIRD_PARTY_APPS + LOCAL_APPS

MIDDLEWARE = [
    "corsheaders.middleware.CorsMiddleware",  # must be as high as possible
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [BASE_DIR / "templates"],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "config.wsgi.application"

# ---------------------------------------------------------------------------
# Database (SQLite for development, PostgreSQL later)
# ---------------------------------------------------------------------------
DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": BASE_DIR / "db.sqlite3",
    }
}

# ---------------------------------------------------------------------------
# Auth
# ---------------------------------------------------------------------------
# Our own User model (email login + role). Must be set before the first migrate.
AUTH_USER_MODEL = "accounts.User"

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

# ---------------------------------------------------------------------------
# Django REST Framework + JWT
# ---------------------------------------------------------------------------
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": (
        "rest_framework_simplejwt.authentication.JWTAuthentication",
    ),
    # Every endpoint requires login unless a view says otherwise (AllowAny).
    "DEFAULT_PERMISSION_CLASSES": ("rest_framework.permissions.IsAuthenticated",),
    "DEFAULT_PAGINATION_CLASS": "core.pagination.StandardPagination",
    "PAGE_SIZE": 10,
    # Slows down password guessing: max 5 login attempts per minute per IP.
    "DEFAULT_THROTTLE_RATES": {
        "login": "5/min",
        # activation / forgot-password emails per IP (per Student ID it is 3/hour, see accounts/tokens.py)
        "account_link": "10/hour",
    },
}

SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=15),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=7),
    "ROTATE_REFRESH_TOKENS": True,       # new refresh token on every refresh
    "BLACKLIST_AFTER_ROTATION": True,    # old one can't be reused
    "AUTH_HEADER_TYPES": ("Bearer",),
}

# Refresh token lives in an httpOnly cookie (see apps/accounts/auth.py)
AUTH_COOKIE = {
    "NAME": "cleartrack_refresh",
    "PATH": "/api/auth/",   # only sent to the auth endpoints
    "SECURE": not DEBUG,    # HTTPS-only in production
    "SAMESITE": "Lax",      # not sent on cross-site POSTs (CSRF protection)
}

# ---------------------------------------------------------------------------
# CORS (lets the React dev server call this API)
# ---------------------------------------------------------------------------
CORS_ALLOWED_ORIGINS = env.list(
    "CORS_ALLOWED_ORIGINS", default=["http://localhost:5173"]
)
CORS_ALLOW_CREDENTIALS = True  # allow the browser to send the refresh cookie
# Let the React app read the file name of CSV downloads (Content-Disposition is hidden by default).
CORS_EXPOSE_HEADERS = ["Content-Disposition"]

# ---------------------------------------------------------------------------
# Internationalization
# ---------------------------------------------------------------------------
LANGUAGE_CODE = "en-us"
TIME_ZONE = "Asia/Manila"
USE_I18N = True
USE_TZ = True

# ---------------------------------------------------------------------------
# Static & media files
# ---------------------------------------------------------------------------
STATIC_URL = "static/"
MEDIA_URL = "media/"
MEDIA_ROOT = BASE_DIR / "media"

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# Uploaded profile pictures go to MEDIA_ROOT/avatars/. In development Django serves them
# (see config/urls.py). TODO (production): serve /media/ from the web server or cloud
# storage (e.g. S3 / Cloudinary). Django should not serve media files in production.

# ---------------------------------------------------------------------------
# Email
#   - BREVO_API_KEY set in .env  → real emails through the Brevo API (django-anymail)
#   - not set                    → emails are printed in the terminal (development)
# The key lives ONLY in backend/.env. Never commit it or paste it anywhere.
# ---------------------------------------------------------------------------
# Accepts either naming style in .env: BREVO_API_KEY / EMAIL_FROM, or
# BREVO_HTTP_API_KEY / BREVO_SENDER_EMAIL / BREVO_SENDER_NAME.
BREVO_API_KEY = env("BREVO_API_KEY", default="") or env("BREVO_HTTP_API_KEY", default="")
if BREVO_API_KEY:
    MAILERS = {"default": {"BACKEND": "anymail.backends.brevo.EmailBackend"}}
    ANYMAIL = {
        "BREVO_API_KEY": BREVO_API_KEY,
        # (connect, read) seconds: a slow email service must never freeze a page for long
        "REQUESTS_TIMEOUT": (5, 10),
    }
else:
    MAILERS = {"default": {"BACKEND": "django.core.mail.backends.console.EmailBackend"}}

# Must be a sender address you verified in Brevo (Senders, domains & dedicated IPs).
_sender_email = env("BREVO_SENDER_EMAIL", default="")
_sender_name = env("BREVO_SENDER_NAME", default="ClearTrack")
DEFAULT_FROM_EMAIL = (
    env("EMAIL_FROM", default="")
    or (f"{_sender_name} <{_sender_email}>" if _sender_email else "")
    or env("DEFAULT_FROM_EMAIL", default="ClearTrack <no-reply@cleartrack.local>")
)

# Activation / reset links (see apps/accounts/tokens.py)
ACCOUNT_TOKEN_LIFETIME = {
    "ACTIVATE": timedelta(hours=48),
    "RESET": timedelta(minutes=45),
}
ACCOUNT_LINKS_PER_HOUR_PER_ID = 3
SCHOOL_NAME = "Dalubhasaan ng Lungsod ng Lucena"
