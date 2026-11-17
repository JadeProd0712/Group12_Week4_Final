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
