"""
Health check + keep-alive.

GET  /api/health/        public, no login, no rate limit. Runs a REAL database query, so a ping
                         keeps both the web server and the database awake on free hosting.
                         200 {"status": "ok", "database": "ok", "time": ...}
                         503 {"status": "error", "database": "down"}   (never error details)
POST /api/health/beat/   needs the header  X-Health-Token: <HEALTH_BEAT_TOKEN from env>.
                         Writes one tiny row (Heartbeat.updated_at), so the database also sees
                         real WRITE activity. Anonymous callers get 403 and nothing is written.
"""

import hmac
import logging

from django.conf import settings
from django.db import DatabaseError, connection, transaction
from django.utils import timezone
from rest_framework.decorators import api_view, authentication_classes, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from .models import Heartbeat

log = logging.getLogger(__name__)
QUERY_TIMEOUT_MS = 3000


def database_ok():
    """True if the database answers a trivial query within ~3 seconds."""
    try:
        with transaction.atomic(), connection.cursor() as cursor:
            if connection.vendor == "postgresql":
                # a slow / stuck database must not hang the health check (LOCAL = this transaction only)
                cursor.execute(f"SET LOCAL statement_timeout = {QUERY_TIMEOUT_MS}")
            cursor.execute("SELECT 1")
            cursor.fetchone()
        Heartbeat.objects.filter(pk=1).exists()  # a cheap query through the ORM too
        return True
    except DatabaseError:
        log.warning("Health check: database query failed")  # no details in the response
        return False


def _down():
    return Response({"status": "error", "database": "down"}, status=503)


@api_view(["GET", "HEAD"])
@authentication_classes([])
@permission_classes([AllowAny])
@throttle_classes([])
def health_check(request):
    if not database_ok():
        return _down()
    return Response({"status": "ok", "database": "ok", "time": timezone.now().isoformat()})


@api_view(["POST"])
@authentication_classes([])
@permission_classes([AllowAny])
@throttle_classes([])
def health_beat(request):
    expected = settings.HEALTH_BEAT_TOKEN
    given = request.headers.get("X-Health-Token", "")
    # constant-time compare; if no token is configured, the endpoint is closed
    if not expected or not hmac.compare_digest(given.encode(), expected.encode()):
        return Response({"detail": "Forbidden."}, status=403)
    try:
        Heartbeat.beat()
    except DatabaseError:
        log.warning("Health beat: database write failed")
        return _down()
    return Response({"status": "ok", "database": "ok", "time": timezone.now().isoformat()})
