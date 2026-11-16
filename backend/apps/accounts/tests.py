"""
Run with:  python manage.py test apps.accounts
"""

from django.conf import settings
from django.core.cache import cache
from django.core.exceptions import ValidationError
from django.test import TestCase
from rest_framework.test import APIClient

from .models import Role, User
from .views import LOGIN_FAILED

PASSWORD = "Test#Pass2026"
COOKIE = settings.AUTH_COOKIE["NAME"]


class AuthTests(TestCase):
    def setUp(self):
        cache.clear()  # reset login throttling between tests
        self.client = APIClient()
        self.admin = User.objects.create_superuser(
            email="admin@test.com", password=PASSWORD, first_name="Ada", last_name="Admin"
        )
        self.student = User.objects.create_user(
            email="student@test.com", password=PASSWORD, role=Role.STUDENT,
            student_id="023A-99999", first_name="Juan", last_name="Dela Cruz",
        )

    def login(self, identifier, password=PASSWORD):
        return self.client.post("/api/auth/login/", {"identifier": identifier, "password": password}, format="json")

    # --- login ---------------------------------------------------------------

    def test_superuser_is_super_admin(self):
        self.assertEqual(self.admin.role, Role.SUPER_ADMIN)

    def test_login_with_email_returns_user_access_and_cookie(self):
        res = self.login("ADMIN@test.com")  # case-insensitive
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["user"]["role"], "SUPER_ADMIN")
        self.assertIn("access", res.data)
        self.assertNotIn("refresh", res.data)  # refresh only lives in the cookie
        self.assertTrue(res.cookies[COOKIE]["httponly"])

    def test_login_with_student_id(self):
        res = self.login("023A-99999")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["user"]["role"], "STUDENT")

    def test_every_failure_gives_the_same_generic_message(self):
        self.student.is_active = False
        self.student.save()
        cases = [
            ("admin@test.com", "wrong-password"),  # wrong password
            ("nobody@test.com", PASSWORD),          # unknown email
            ("023A-00000", PASSWORD),               # unknown student ID
            ("023A-99999", PASSWORD),               # inactive account
            ("", ""),                               # empty fields
        ]
        for identifier, password in cases:
            with self.subTest(identifier=identifier):
                res = self.login(identifier, password)
                self.assertEqual(res.status_code, 401)
                self.assertEqual(res.data, {"detail": LOGIN_FAILED})

    def test_login_is_throttled(self):
        for _ in range(5):
            self.login("admin@test.com", "wrong")
        res = self.login("admin@test.com", "wrong")
        self.assertEqual(res.status_code, 429)

    # --- me / refresh / logout -------------------------------------------------

    def test_me_requires_token(self):
        self.assertEqual(self.client.get("/api/auth/me/").status_code, 401)

    def test_me_with_token(self):
        access = self.login("admin@test.com").data["access"]
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
        res = self.client.get("/api/auth/me/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["email"], "admin@test.com")

    def test_refresh_uses_cookie(self):
        self.login("admin@test.com")
        res = self.client.post("/api/auth/refresh/")
        self.assertEqual(res.status_code, 200)
        self.assertIn("access", res.data)

    def test_refresh_without_cookie_fails(self):
        self.assertEqual(self.client.post("/api/auth/refresh/").status_code, 401)

    def test_logout_blacklists_refresh_token(self):
        self.login("admin@test.com")
        old_refresh = self.client.cookies[COOKIE].value
        self.assertEqual(self.client.post("/api/auth/logout/").status_code, 204)
        # even if someone kept a copy of the old cookie, it no longer works
        self.client.cookies[COOKIE] = old_refresh
        self.assertEqual(self.client.post("/api/auth/refresh/").status_code, 401)

    # --- role permissions ------------------------------------------------------

    def test_role_ping_endpoints(self):
        student_access = self.login("023A-99999").data["access"]
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {student_access}")
        self.assertEqual(self.client.get("/api/student/ping/").status_code, 200)
        self.assertEqual(self.client.get("/api/admin/ping/").status_code, 403)

        admin_access = self.login("admin@test.com").data["access"]
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {admin_access}")
        self.assertEqual(self.client.get("/api/admin/ping/").status_code, 200)
        self.assertEqual(self.client.get("/api/student/ping/").status_code, 403)

    def test_ping_requires_login(self):
        self.assertEqual(self.client.get("/api/admin/ping/").status_code, 401)

    # --- model rules -----------------------------------------------------------

    def test_student_needs_student_id(self):
        user = User(email="x@test.com", role=Role.STUDENT, first_name="X", last_name="Y")
        user.set_password(PASSWORD)
        with self.assertRaises(ValidationError):
            user.full_clean()

    def test_staff_cannot_have_student_id(self):
        user = User(email="s@test.com", role=Role.REGISTRAR, student_id="2022-1", first_name="S", last_name="T")
        user.set_password(PASSWORD)
        with self.assertRaises(ValidationError):
            user.full_clean()

    # --- Student ID format -----------------------------------------------------

    def test_login_accepts_lowercase_and_spaces(self):
        res = self.login("  023a-99999 ")
        self.assertEqual(res.status_code, 200)

    def test_student_id_is_stored_uppercase(self):
        user = User.objects.create_user(
            email="lower@test.com", password=PASSWORD, role=Role.STUDENT,
            student_id=" 023b-12345 ", first_name="L", last_name="C",
        )
        user.refresh_from_db()
        self.assertEqual(user.student_id, "023B-12345")

    def test_bad_student_id_format_rejected_on_create(self):
        for bad in ["2022-00001", "23A-10624", "023AB-10624", "023A10624", "023A-123"]:
            with self.subTest(bad=bad):
                user = User(email=f"{bad}@test.com", role=Role.STUDENT, student_id=bad, first_name="B", last_name="D")
                user.set_password(PASSWORD)
                with self.assertRaises(ValidationError):
                    user.full_clean()

    def test_badly_formatted_id_at_login_gets_generic_message(self):
        res = self.login("not-an-id")
        self.assertEqual(res.status_code, 401)
        self.assertEqual(res.data, {"detail": LOGIN_FAILED})
