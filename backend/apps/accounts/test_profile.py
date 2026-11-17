"""Profile editing for BOTH roles: what each can and can't change, email change flows, logs."""

import re

from django.core import mail
from django.core.cache import cache
from django.test import TestCase
from rest_framework.test import APIClient

from apps.activity_logs.models import ActivityLog

from .models import AccountToken, Role, User

PASSWORD = "Test#Pass2026"


class ProfileTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()
        self.registrar = User.objects.create_superuser(email="admin@gmail.com", password=PASSWORD)  # no name yet
        self.student = User.objects.create_user(
            email="juan@test.com", password=PASSWORD, role=Role.STUDENT, student_id="023A-99999",
            first_name="Juan", last_name="Dela Cruz", program="BSIT", category="GRADUATING",
        )

    def as_user(self, user):
        self.client.force_authenticate(user)

    # --- names -------------------------------------------------------------------

    def test_full_name_never_falls_back_to_email(self):
        self.as_user(self.registrar)
        me = self.client.get("/api/auth/me/").data
        self.assertEqual(me["full_name"], "Registrar")
        self.assertFalse(me["has_name"])

    def test_both_roles_can_edit_their_name(self):
        for user, first in ((self.registrar, "Rosa"), (self.student, "Juanito")):
            self.as_user(user)
            res = self.client.patch("/api/auth/me/", {"first_name": f"  {first} ", "last_name": "O'Neil-Santos"}, format="json")
            self.assertEqual(res.status_code, 200, res.data)
            self.assertEqual(res.data["first_name"], first)
            self.assertEqual(res.data["full_name"], f"{first} O'Neil-Santos")
        self.assertTrue(ActivityLog.objects.filter(action="PROFILE_UPDATED").count() >= 2)

    def test_invalid_names(self):
        self.as_user(self.student)
        for bad in ("", "<b>Juan</b>", "Juan123", "x" * 51):
            res = self.client.patch("/api/auth/me/", {"first_name": bad}, format="json")
            self.assertEqual(res.status_code, 400, bad)

    def test_student_cannot_change_roster_fields_or_role(self):
        self.as_user(self.student)
        res = self.client.patch("/api/auth/me/", {
            "first_name": "Juan", "role": "REGISTRAR", "student_id": "023A-11111", "program": "BS Nursing",
            "category": "TRANSFERRING", "is_superuser": True, "is_staff": True, "email": "hacker@test.com",
        }, format="json")
        self.assertEqual(res.status_code, 200)
        self.student.refresh_from_db()
        self.assertEqual((self.student.role, self.student.student_id, self.student.program, self.student.category),
                         ("STUDENT", "023A-99999", "BSIT", "GRADUATING"))
        self.assertFalse(self.student.is_superuser or self.student.is_staff)
        self.assertEqual(self.student.email, "juan@test.com")  # email only via the confirmation flow

    # --- registrar email ----------------------------------------------------------

    def test_registrar_email_change(self):
        self.as_user(self.registrar)
        wrong = self.client.patch("/api/auth/me/email/", {"new_email": "rosa@school.edu", "current_password": "nope"}, format="json")
        self.assertEqual(wrong.status_code, 400)
        self.assertIn("current_password", wrong.data)
        taken = self.client.patch("/api/auth/me/email/", {"new_email": "JUAN@test.com", "current_password": PASSWORD}, format="json")
        self.assertIn("new_email", taken.data)
        ok = self.client.patch("/api/auth/me/email/", {"new_email": "Rosa@School.edu", "current_password": PASSWORD}, format="json")
        self.assertEqual(ok.status_code, 200, ok.data)
        self.registrar.refresh_from_db()
        self.assertEqual(self.registrar.email, "rosa@school.edu")
        self.assertEqual(mail.outbox[-1].to, ["admin@gmail.com"])  # notice to the OLD address
        self.assertTrue(ActivityLog.objects.filter(action="EMAIL_CHANGED").exists())

    def test_students_cannot_use_the_direct_change(self):
        self.as_user(self.student)
        res = self.client.patch("/api/auth/me/email/", {"new_email": "x@test.com", "current_password": PASSWORD}, format="json")
        self.assertEqual(res.status_code, 403)

    # --- student email (confirmation link) ------------------------------------------

    def link_token(self):
        body = mail.outbox[-1].body
        return re.search(r"token=([\w-]+)", body).group(1)

    def test_student_email_change_needs_the_link(self):
        self.as_user(self.student)
        res = self.client.post("/api/auth/me/email/request/", {"new_email": "juan.new@test.com", "current_password": PASSWORD}, format="json")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(mail.outbox[-1].to, ["juan.new@test.com"])
        self.student.refresh_from_db()
        self.assertEqual(self.student.email, "juan@test.com")  # not yet
        self.assertEqual(self.client.get("/api/auth/me/").data["pending_email"], "juan.new@test.com")

        token = self.link_token()
        self.client.force_authenticate(None)
        done = self.client.post("/api/auth/me/email/confirm/", {"token": token}, format="json")
        self.assertEqual(done.status_code, 200)
        self.student.refresh_from_db()
        self.assertEqual(self.student.email, "juan.new@test.com")
        self.assertEqual(mail.outbox[-1].to, ["juan@test.com"])  # notice to the old address
        again = self.client.post("/api/auth/me/email/confirm/", {"token": token}, format="json")
        self.assertEqual(again.status_code, 400)  # used once only

    def test_student_wrong_password_taken_email_and_rate_limit(self):
        self.as_user(self.student)
        wrong = self.client.post("/api/auth/me/email/request/", {"new_email": "a@test.com", "current_password": "nope"}, format="json")
        self.assertEqual(wrong.status_code, 400)
        sent = len(mail.outbox)
        taken = self.client.post("/api/auth/me/email/request/", {"new_email": "admin@gmail.com", "current_password": PASSWORD}, format="json")
        self.assertEqual(taken.status_code, 200)  # same neutral answer…
        self.assertEqual(len(mail.outbox), sent)  # …but nothing is sent
        self.client.post("/api/auth/me/email/request/", {"new_email": "b@test.com", "current_password": PASSWORD}, format="json")
        self.client.post("/api/auth/me/email/request/", {"new_email": "c@test.com", "current_password": PASSWORD}, format="json")
        fourth = self.client.post("/api/auth/me/email/request/", {"new_email": "d@test.com", "current_password": PASSWORD}, format="json")
        self.assertEqual(fourth.status_code, 429)

    def test_expired_link_is_rejected(self):
        self.as_user(self.student)
        self.client.post("/api/auth/me/email/request/", {"new_email": "late@test.com", "current_password": PASSWORD}, format="json")
        token = self.link_token()
        from django.utils import timezone

        AccountToken.objects.filter(purpose="EMAIL").update(expires_at=timezone.now())
        res = self.client.post("/api/auth/me/email/confirm/", {"token": token}, format="json")
        self.assertEqual(res.status_code, 400)
