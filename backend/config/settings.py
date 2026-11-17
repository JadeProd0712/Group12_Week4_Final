"""
Django settings for the ClearTrack backend.

Secrets and machine-specific values live in backend/.env (read with django-environ),
so this file is safe to commit.
"""

from datetime import timedelta
from pathlib import Path

import dj_database_url
import environ
from django.core.exceptions import ImproperlyConfigured

BASE_DIR = Path(__file__).resolve().parent.parent

# ---------------------------------------------------------------------------
# Environment (.env locally; the host's environment variables in production)
# ---------------------------------------------------------------------------
env = environ.Env(DEBUG=(bool, False))
environ.Env.read_env(BASE_DIR / ".env")

DEBUG = env("DEBUG")  # False unless DEBUG=True is set (so production is safe by default)

# In production these MUST be set, otherwise the app refuses to start with a clear message
# (much better than starting half-configured).
REQUIRED_IN_PRODUCTION = ["SECRET_KEY", "ALLOWED_HOSTS", "CORS_ALLOWED_ORIGINS", "CSRF_TRUSTED_ORIGINS", "FRONTEND_URL"]
if not DEBUG:
    missing = [name for name in REQUIRED_IN_PRODUCTION if not env(name, default="")]
    if not env("DATABASE_URL", default="") and not env("POSTGRES_HOST", default=""):
        missing.append("DATABASE_URL (or POSTGRES_HOST, POSTGRES_DB, POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_PORT)")
    if missing:
        raise ImproperlyConfigured(
            "ClearTrack can't start in production. Set these environment variables: " + ", ".join(missing)
        )

SECRET_KEY = env("SECRET_KEY")
ALLOWED_HOSTS = env.list("ALLOWED_HOSTS", default=["localhost", "127.0.0.1"])
FRONTEND_URL = env("FRONTEND_URL", default="http://localhost:5173")
CSRF_TRUSTED_ORIGINS = env.list("CSRF_TRUSTED_ORIGINS", default=["http://localhost:5173"])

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
    "whitenoise.middleware.WhiteNoiseMiddleware",  # serves /static/ (Django admin CSS) in production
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
DATABASE_URL = env("DATABASE_URL", default="")
POSTGRES_HOST = env("POSTGRES_HOST", default="")
# Postgres (Supabase) when EITHER is set:
#   DATABASE_URL  = one connection string (wins if both are set), or
#   POSTGRES_HOST + POSTGRES_DB + POSTGRES_USER + POSTGRES_PASSWORD + POSTGRES_PORT (separate pieces;
#                   the password needs no %-encoding this way)
# Use Supabase's POOLER host (…pooler.supabase.com); the direct host is often IPv6-only.
# Safety: on YOUR computer (DEBUG=True) the cloud database is used only if you ask for it with
# USE_REMOTE_DB=true. Otherwise local work (seed_demo, test clicks) could land in production data.
# On the host (DEBUG=False) Postgres is always used.
# ONE switch, like the AGRICE project:
#   DATABASE_TYPE=sqlite    → local file backend/db.sqlite3 (your test data)
#   DATABASE_TYPE=postgres  → Supabase (DATABASE_URL or the POSTGRES_* values) = the LIVE data
# If DATABASE_TYPE isn't set: production uses Postgres, your computer uses SQLite
# (USE_REMOTE_DB=true still works as the old way to say "postgres").
DATABASE_TYPE = env("DATABASE_TYPE", default="").strip().lower()
if DATABASE_TYPE in ("postgres", "postgresql", "supabase"):
    USE_REMOTE_DB = True
elif DATABASE_TYPE == "sqlite":
    USE_REMOTE_DB = False
elif DATABASE_TYPE:
    raise ImproperlyConfigured(f"DATABASE_TYPE must be 'sqlite' or 'postgres', not '{DATABASE_TYPE}'.")
else:
    USE_REMOTE_DB = (not DEBUG) or env.bool("USE_REMOTE_DB", default=False)
if USE_REMOTE_DB and not (DATABASE_URL or POSTGRES_HOST):
    raise ImproperlyConfigured("DATABASE_TYPE=postgres needs DATABASE_URL or POSTGRES_HOST (and the other POSTGRES_* values).")
if not DEBUG and not USE_REMOTE_DB:
    raise ImproperlyConfigured("Production can't use SQLite (the host wipes the disk). Set DATABASE_TYPE=postgres.")
if USE_REMOTE_DB:
    if DATABASE_URL:
        _db = dj_database_url.parse(DATABASE_URL, conn_max_age=60, conn_health_checks=True, ssl_require=True)
    else:
        _db = {
            "ENGINE": "django.db.backends.postgresql",
            "HOST": POSTGRES_HOST,
            "PORT": env("POSTGRES_PORT", default="5432"),
            "NAME": env("POSTGRES_DB", default="postgres"),
            "USER": env("POSTGRES_USER"),
            "PASSWORD": env("POSTGRES_PASSWORD"),
            "CONN_MAX_AGE": 60,
            "CONN_HEALTH_CHECKS": True,
            "OPTIONS": {"sslmode": "require"},
        }
    DATABASES = {"default": _db}
    # Works with both pooler modes (session :5432 and transaction :6543):
    DATABASES["default"]["DISABLE_SERVER_SIDE_CURSORS"] = True  # no cursors kept open between queries
    DATABASES["default"].setdefault("OPTIONS", {})["prepare_threshold"] = None  # no prepared statements
else:
    # Local development: SQLite file
    DATABASES = {"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": BASE_DIR / "db.sqlite3"}}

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
        # JWT + the "must change temporary password" gate (apps/accounts/auth.py)
        "apps.accounts.auth.GatedJWTAuthentication",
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
# HTTPS hardening (production only)
if not DEBUG:
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")  # the host terminates HTTPS for us
    SECURE_SSL_REDIRECT = env.bool("SECURE_SSL_REDIRECT", default=True)
    SECURE_REDIRECT_EXEMPT = [r"^api/health/"]  # the host's internal health check may use plain HTTP
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
    SECURE_HSTS_SECONDS = env.int("SECURE_HSTS_SECONDS", default=60 * 60 * 24 * 30)
    SECURE_HSTS_INCLUDE_SUBDOMAINS = False  # the host's shared domain isn't ours to pin
    SECURE_CONTENT_TYPE_NOSNIFF = True
    SECURE_REFERRER_POLICY = "same-origin"
    X_FRAME_OPTIONS = "DENY"

# Keep-alive ping that WRITES (POST /api/health/beat/ with header X-Health-Token).
HEALTH_BEAT_TOKEN = env("HEALTH_BEAT_TOKEN", default="")

# Server logs go to the console (the host collects them). Never log secrets.
LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "handlers": {"console": {"class": "logging.StreamHandler"}},
    "root": {"handlers": ["console"], "level": "WARNING"},
}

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
STATIC_ROOT = BASE_DIR / "staticfiles"  # collectstatic puts files here; WhiteNoise serves them
MEDIA_URL = "media/"
MEDIA_ROOT = BASE_DIR / "media"

# Uploaded files. Locally: disk. In production: a PRIVATE S3-compatible bucket (Supabase Storage),
# because free hosts wipe the disk on every deploy. Files are opened with short-lived signed URLs
# (avatars) or through a permission-checked view (student uploads).
# Cloud storage is OPTIONAL. It's used only when STORAGE_BACKEND=supabase (or s3) AND the keys exist;
# otherwise files stay on the local disk (fine for testing; on Render they're lost on redeploy).
# Names match the AGRICE project; the generic STORAGE_* names work too.
STORAGE_BACKEND = env("STORAGE_BACKEND", default="local").lower()
_project_ref = env("SUPABASE_PROJECT_REF", default="")
_access_key = env("SUPABASE_S3_ACCESS_KEY_ID", default="") or env("STORAGE_ACCESS_KEY", default="")
_secret_key = env("SUPABASE_S3_SECRET_ACCESS_KEY", default="") or env("STORAGE_SECRET_KEY", default="")
_endpoint = env("STORAGE_ENDPOINT", default="") or (
    f"https://{_project_ref}.storage.supabase.co/storage/v1/s3" if _project_ref else ""
)
STORAGE_BUCKET = (
    (env("SUPABASE_S3_BUCKET", default="") or env("STORAGE_BUCKET", default="") or "cleartrack-files")
    if STORAGE_BACKEND in ("supabase", "s3") and _access_key and _secret_key and _endpoint
    else ""
)
STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {"BACKEND": "whitenoise.storage.CompressedManifestStaticFilesStorage" if not DEBUG
                    else "django.contrib.staticfiles.storage.StaticFilesStorage"},
}
if STORAGE_BUCKET:
    STORAGES["default"] = {
        "BACKEND": "storages.backends.s3.S3Storage",
        "OPTIONS": {
            "bucket_name": STORAGE_BUCKET,
            "endpoint_url": _endpoint,
            "region_name": env("SUPABASE_S3_REGION", default="") or env("STORAGE_REGION", default="ap-northeast-1"),
            "access_key": _access_key,
            "secret_key": _secret_key,
            "default_acl": None,
            "querystring_auth": True,     # private bucket: every URL is signed…
            "querystring_expire": 3600,   # …and expires after 1 hour
            "file_overwrite": False,
            "addressing_style": "path",
        },
    }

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
