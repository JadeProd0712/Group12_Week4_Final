"""Registrar 'New password' (temporary password) + the forced change at next login."""

import logging

from django.core import mail
from django.core.cache import cache
from django.test import TestCase
from rest_framework.test import APIClient

from apps.activity_logs.models import ActivityLog
from apps.notifications.models import Notification

from .models import Role, User

REG_PW = "Registrar-Lucena-2026!"
OLD_PW = "Student-Old-Pass-1"


class TemporaryPasswordTests(TestCase):
    def setUp(self):
        cache.clear()
        self.registrar = User.objects.create_superuser(email="reg@school.edu", password=REG_PW, first_name="Rosa")
        self.student = User.objects.create_user(
            email="juan@student.test", password=OLD_PW, role=Role.STUDENT, student_id="023A-70001",
            first_name="Juan", last_name="Cruz", category="GRADUATING",
        )
        self.reg = APIClient()
        self.reg.force_authenticate(self.registrar)

    def url(self, user):
        return f"/api/registrar/students/{user.pk}/temporary-password/"

    def issue(self, user=None, password=REG_PW):
        return self.reg.post(self.url(user or self.student), {"current_password": password}, format="json")

    def login(self, client, identifier, password):
        res = client.post("/api/auth/login/", {"identifier": identifier, "password": password}, format="json")
        if res.status_code == 200:
            client.credentials(HTTP_AUTHORIZATION=f"Bearer {res.data['access']}")
        return res

    def test_full_flow(self):
        # an old session of the student that must stop working
        old = APIClient()
        self.login(old, "023A-70001", OLD_PW)
        old_refresh = old.cookies["cleartrack_refresh"].value

        with self.assertLogs(level=logging.DEBUG) as logs:
            logging.getLogger("probe").debug("start")  # assertLogs needs at least one record
            res = self.issue()
        self.assertEqual(res.status_code, 201)
        temp = res.data["temporary_password"]
        self.assertEqual(len(temp), 12)
        self.assertFalse(any(c in temp for c in "0O1lI"))

        # the password appears nowhere: logs, activity log, notifications, emails
        self.assertFalse(any(temp in line for line in logs.output))
        self.assertFalse(ActivityLog.objects.filter(summary__contains=temp).exists())
        self.assertTrue(ActivityLog.objects.filter(action="TEMP_PASSWORD_ISSUED").exists())
        self.assertFalse(Notification.objects.filter(message__contains=temp).exists())
        self.assertEqual(mail.outbox[-1].to, ["juan@student.test"])
        self.assertNotIn(temp, mail.outbox[-1].body + mail.outbox[-1].alternatives[0][0])

        # old sessions are ended
        refresh = APIClient()
        refresh.cookies["cleartrack_refresh"] = old_refresh
        self.assertEqual(refresh.post("/api/auth/refresh/").status_code, 401)

        # log in with the temporary password → only the change screen works
        s = APIClient()
        res = self.login(s, "023A-70001", temp)
        self.assertEqual(res.status_code, 200)
        self.assertTrue(res.data["user"]["must_change_password"])
        self.assertEqual(s.get("/api/auth/me/").status_code, 200)
        blocked = s.get("/api/student/summary/")
        self.assertEqual(blocked.status_code, 403)
        self.assertEqual(blocked.data["detail"].code, "password_change_required")
        self.assertEqual(s.patch("/api/auth/me/", {"first_name": "X"}, format="json").status_code, 403)

        # rules on the new password
        self.assertEqual(s.post("/api/auth/change-password-required/", {"new_password": temp, "confirm_password": temp}, format="json").status_code, 400)
        self.assertEqual(s.post("/api/auth/change-password-required/", {"new_password": "Juan-New-Pass-2026", "confirm_password": "nope"}, format="json").status_code, 400)
        ok = s.post("/api/auth/change-password-required/", {"new_password": "Juan-New-Pass-2026", "confirm_password": "Juan-New-Pass-2026"}, format="json")
        self.assertEqual(ok.status_code, 200, ok.data)
        self.assertFalse(ok.data["must_change_password"])
        s.credentials(HTTP_AUTHORIZATION=f"Bearer {ok.data['access']}")
        self.assertEqual(s.get("/api/student/summary/").status_code, 200)  # normal access again

    def test_wrong_registrar_password(self):
        res = self.issue(password="wrong")
        self.assertEqual(res.status_code, 400)
        self.student.refresh_from_db()
        self.assertTrue(self.student.check_password(OLD_PW))

    def test_students_cannot_call_it(self):
        other = APIClient()
        other.force_authenticate(self.student)
        self.assertEqual(other.post(self.url(self.student), {"current_password": OLD_PW}, format="json").status_code, 403)

    def test_refused_targets(self):
        other_reg = User.objects.create_superuser(email="reg2@school.edu", password=REG_PW)
        self.assertEqual(self.issue(other_reg).status_code, 400)
        not_activated = User.objects.create_user(email="new@student.test", role=Role.STUDENT, student_id="023A-70002", category="GRADUATING")
        self.assertIn("activation", self.issue(not_activated).data["detail"])
        self.student.is_active = False
        self.student.save()
        self.assertIn("disabled", self.issue().data["detail"])

    def test_rate_limits(self):
        for _ in range(3):
            self.assertEqual(self.issue().status_code, 201)
            cache.delete(f"temp-pw-lock:{self.student.pk}")  # skip the 10-second double-tap lock
        self.assertEqual(self.issue().status_code, 429)  # 3 per day per student

    def test_double_tap_is_409(self):
        self.assertEqual(self.issue().status_code, 201)
        self.assertEqual(self.issue().status_code, 409)
