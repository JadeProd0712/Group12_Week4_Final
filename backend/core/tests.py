from django.test import TestCase
from rest_framework.test import APIClient

from apps.accounts.models import Role, User
from apps.activity_logs.models import ActivityLog

from .models import SiteSettings


class SiteSettingsTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.registrar = User.objects.create_superuser(email="r@test.com", password="x", first_name="Rosa")
        self.student = User.objects.create_user(email="s@test.com", password="x", role=Role.STUDENT, student_id="023A-55555", category="GRADUATING")

    def test_public_read_and_registrar_only_edit(self):
        self.assertEqual(self.client.get("/api/site/").data["phone"], "(042) 797-1671")
        self.client.force_authenticate(self.student)
        self.assertEqual(self.client.patch("/api/registrar/site-settings/", {"phone": "1"}, format="json").status_code, 403)
        self.client.force_authenticate(self.registrar)
        res = self.client.patch("/api/registrar/site-settings/", {"phone": " (042) 111-2222 ", "hours": "Mon–Fri 8–5"}, format="json")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(SiteSettings.load().phone, "(042) 111-2222")
        self.assertTrue(ActivityLog.objects.filter(action="SETTINGS_UPDATED").exists())
        self.assertEqual(self.client.patch("/api/registrar/site-settings/", {"email": "not-an-email"}, format="json").status_code, 400)
        self.assertEqual(self.client.patch("/api/registrar/site-settings/", {"phone": "  "}, format="json").status_code, 400)
        self.assertEqual(SiteSettings.objects.count(), 1)


class HealthTests(TestCase):
    def setUp(self):
        self.client = APIClient()

    def test_ok_with_real_query(self):
        res = self.client.get("/api/health/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["database"], "ok")
        self.assertEqual(set(res.data), {"status", "database", "time"})  # nothing else leaks

    def test_database_down_returns_503_without_details(self):
        from unittest.mock import patch

        from django.db import OperationalError

        with patch("core.views.connection.cursor", side_effect=OperationalError("password authentication failed for user x")):
            res = self.client.get("/api/health/")
        self.assertEqual(res.status_code, 503)
        self.assertEqual(res.data, {"status": "error", "database": "down"})
        self.assertNotIn("password", res.content.decode())

    def test_not_throttled(self):
        for _ in range(30):
            self.assertEqual(self.client.get("/api/health/").status_code, 200)

    def test_beat_needs_the_token(self):
        from .models import Heartbeat

        with self.settings(HEALTH_BEAT_TOKEN="s3cret-token"):
            self.assertEqual(self.client.post("/api/health/beat/").status_code, 403)
            self.assertEqual(self.client.post("/api/health/beat/", HTTP_X_HEALTH_TOKEN="wrong").status_code, 403)
            self.assertFalse(Heartbeat.objects.exists())
            ok = self.client.post("/api/health/beat/", HTTP_X_HEALTH_TOKEN="s3cret-token")
            self.assertEqual(ok.status_code, 200)
            self.assertEqual(Heartbeat.objects.get().beats, 1)
        with self.settings(HEALTH_BEAT_TOKEN=""):  # not configured → always closed
            self.assertEqual(self.client.post("/api/health/beat/", HTTP_X_HEALTH_TOKEN="").status_code, 403)
