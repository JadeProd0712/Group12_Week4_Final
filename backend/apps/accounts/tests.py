"""
Run with:  python manage.py test apps.accounts
"""

import re
import tempfile
from io import StringIO

from django.conf import settings
from django.core import mail
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from .models import AccountToken, ImportBatch, Role, User
from .views import LOGIN_FAILED

PASSWORD = "Test#Pass2026"
COOKIE = settings.AUTH_COOKIE["NAME"]


class BaseAPITest(TestCase):
    def setUp(self):
        cache.clear()  # reset throttles and per-ID link limits between tests
        self.client = APIClient()
        self.registrar = User.objects.create_superuser(
            email="admin@test.com", password=PASSWORD, first_name="Ada", last_name="Admin"
        )
        self.student = User.objects.create_user(
            email="student@test.com", password=PASSWORD, role=Role.STUDENT, student_id="023A-99999",
            first_name="Juan", last_name="Dela Cruz", program="BSIT", category="GRADUATING",
        )

    def login(self, identifier, password=PASSWORD):
        return self.client.post("/api/auth/login/", {"identifier": identifier, "password": password}, format="json")

    def auth_as(self, user):
        self.client.force_authenticate(user)


class AuthTests(BaseAPITest):
    def test_superuser_is_registrar(self):
        self.assertEqual(self.registrar.role, Role.REGISTRAR)
        self.assertTrue(self.registrar.is_superuser)

    def test_login_with_email_returns_user_access_and_cookie(self):
        res = self.login("ADMIN@test.com")  # case-insensitive
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["user"]["role"], "REGISTRAR")
        self.assertIn("access", res.data)
        self.assertNotIn("refresh", res.data)  # refresh only lives in the cookie
        self.assertTrue(res.cookies[COOKIE]["httponly"])

    def test_login_with_student_id(self):
        res = self.login("023a-99999")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["user"]["role"], "STUDENT")

    def test_every_failure_gives_the_same_generic_message(self):
        not_activated = User.objects.create_user(
            email="new@test.com", role=Role.STUDENT, student_id="023A-11111", category="GRADUATING"
        )
        self.student.is_active = False
        self.student.save()
        cases = [
            ("admin@test.com", "wrong-password"),
            ("nobody@test.com", PASSWORD),
            ("023A-00000", PASSWORD),
            ("023A-99999", PASSWORD),          # disabled account
            (not_activated.student_id, ""),    # not activated yet (no password)
            ("", ""),
        ]
        for identifier, password in cases:
            with self.subTest(identifier=identifier):
                cache.clear()  # stay under the 5/min login limit
                res = self.login(identifier, password)
                self.assertEqual(res.status_code, 401)
                self.assertEqual(res.data, {"detail": LOGIN_FAILED})

    def test_login_is_throttled(self):
        for _ in range(5):
            self.login("admin@test.com", "wrong")
        self.assertEqual(self.login("admin@test.com", "wrong").status_code, 429)

    def test_refresh_and_logout(self):
        self.login("admin@test.com")
        self.assertEqual(self.client.post("/api/auth/refresh/").status_code, 200)
        old_refresh = self.client.cookies[COOKIE].value
        self.assertEqual(self.client.post("/api/auth/logout/").status_code, 204)
        self.client.cookies[COOKIE] = old_refresh
        self.assertEqual(self.client.post("/api/auth/refresh/").status_code, 401)

    def test_role_ping_endpoints(self):
        self.auth_as(self.student)
        self.assertEqual(self.client.get("/api/student/ping/").status_code, 200)
        self.assertEqual(self.client.get("/api/registrar/ping/").status_code, 403)
        self.auth_as(self.registrar)
        self.assertEqual(self.client.get("/api/registrar/ping/").status_code, 200)
        self.assertEqual(self.client.get("/api/student/ping/").status_code, 403)

    def test_change_password(self):
        self.auth_as(self.student)
        res = self.client.post("/api/auth/password/change/", {
            "current_password": PASSWORD, "new_password": "Brand#New2026", "confirm_password": "Brand#New2026",
        }, format="json")
        self.assertEqual(res.status_code, 200)
        self.client.force_authenticate(None)
        self.assertEqual(self.login("023A-99999", "Brand#New2026").status_code, 200)


class ActivationTests(BaseAPITest):
    def setUp(self):
        super().setUp()
        self.new_student = User.objects.create_user(
            email="ana@test.com", role=Role.STUDENT, student_id="023A-22222",
            first_name="Ana", last_name="Reyes", category="TRANSFERRING",
        )

    def token_from_email(self):
        match = re.search(r"token=([\w-]+)", mail.outbox[-1].body)
        return match.group(1)

    def test_same_answer_for_known_and_unknown_ids(self):
        known = self.client.post("/api/auth/activation/", {"student_id": "023A-22222"}, format="json")
        unknown = self.client.post("/api/auth/activation/", {"student_id": "023A-00000"}, format="json")
        self.assertEqual(known.status_code, 200)
        self.assertEqual(known.data, unknown.data)
        self.assertEqual(len(mail.outbox), 1)  # only the real student got an email
        self.assertEqual(mail.outbox[0].to, ["ana@test.com"])

    def test_email_failure_does_not_reveal_the_id(self):
        from unittest.mock import patch

        unknown = self.client.post("/api/auth/activation/", {"student_id": "023A-00000"}, format="json")
        with patch("apps.accounts.tokens.send_template", side_effect=RuntimeError("Brevo down")):
            known = self.client.post("/api/auth/activation/", {"student_id": self.new_student.student_id}, format="json")
        self.assertEqual(known.status_code, unknown.status_code)
        self.assertEqual(known.data, unknown.data)

    def test_full_activation_flow(self):
        self.client.post("/api/auth/activation/", {"student_id": "023a-22222"}, format="json")
        token = self.token_from_email()
        self.assertFalse(AccountToken.objects.filter(token_hash=token).exists())  # only the hash is stored

        check = self.client.get(f"/api/auth/password/check/?token={token}")
        self.assertEqual(check.data["mode"], "activate")

        res = self.client.post("/api/auth/password/set/", {
            "token": token, "password": "Ana#Strong2026", "confirm_password": "Ana#Strong2026",
        }, format="json")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(self.login("023A-22222", "Ana#Strong2026").status_code, 200)

        # The link works only once
        again = self.client.post("/api/auth/password/set/", {
            "token": token, "password": "Other#Pass2026", "confirm_password": "Other#Pass2026",
        }, format="json")
        self.assertEqual(again.status_code, 400)

    def test_password_mismatch_and_weak_password(self):
        self.client.post("/api/auth/activation/", {"student_id": "023A-22222"}, format="json")
        token = self.token_from_email()
        mismatch = self.client.post("/api/auth/password/set/", {
            "token": token, "password": "Ana#Strong2026", "confirm_password": "nope",
        }, format="json")
        self.assertIn("confirm_password", mismatch.data)
        weak = self.client.post("/api/auth/password/set/", {
            "token": token, "password": "12345678", "confirm_password": "12345678",
        }, format="json")
        self.assertIn("password", weak.data)

    def test_expired_token_is_rejected(self):
        self.client.post("/api/auth/activation/", {"student_id": "023A-22222"}, format="json")
        token = self.token_from_email()
        AccountToken.objects.update(expires_at="2000-01-01T00:00:00Z")
        self.assertEqual(self.client.get(f"/api/auth/password/check/?token={token}").status_code, 400)

    def test_three_links_per_hour_per_student(self):
        for _ in range(5):
            self.client.post("/api/auth/activation/", {"student_id": "023A-22222"}, format="json")
        self.assertEqual(len(mail.outbox), 3)

    def test_forgot_password_resets_and_ends_sessions(self):
        self.login("023A-99999")
        old_cookie = self.client.cookies[COOKIE].value
        self.client.post("/api/auth/password/forgot/", {"identifier": "student@test.com"}, format="json")
        token = self.token_from_email()
        self.assertEqual(self.client.get(f"/api/auth/password/check/?token={token}").data["mode"], "reset")
        self.client.post("/api/auth/password/set/", {
            "token": token, "password": "Reset#Pass2026", "confirm_password": "Reset#Pass2026",
        }, format="json")
        self.client.cookies[COOKIE] = old_cookie
        self.assertEqual(self.client.post("/api/auth/refresh/").status_code, 401)  # old session ended
        self.assertIn("password was set", mail.outbox[-1].subject)


class RosterTests(BaseAPITest):
    def csv(self, text, name="students.csv"):
        return SimpleUploadedFile(name, text.encode("utf-8"), content_type="text/csv")

    def test_students_endpoints_are_registrar_only(self):
        self.auth_as(self.student)
        self.assertEqual(self.client.get("/api/registrar/students/").status_code, 403)

    def test_add_student_validates(self):
        self.auth_as(self.registrar)
        bad = self.client.post("/api/registrar/students/", {
            "student_id": "12345", "first_name": "A", "last_name": "B", "email": "student@test.com",
            "program": "BSIT", "category": "GRADUATING",
        }, format="json")
        self.assertEqual(bad.status_code, 400)
        self.assertIn("student_id", bad.data)
        self.assertIn("email", bad.data)  # duplicate email
        ok = self.client.post("/api/registrar/students/", {
            "student_id": "023b-33333", "first_name": "Lia", "last_name": "Cruz", "email": "Lia@Test.com",
            "program": "BSIT", "category": "TRANSFERRING",
        }, format="json")
        self.assertEqual(ok.status_code, 201)
        self.assertEqual(ok.data["student_id"], "023B-33333")
        self.assertEqual(ok.data["account_status"], "NOT_ACTIVATED")

    def test_import_saves_only_valid_rows_and_keeps_rejected(self):
        self.auth_as(self.registrar)
        text = (
            "student_id,last_name,first_name,email,program,category\n"
            "023A-40001,Lim,Ben,ben@test.com,BSIT,Graduating\n"       # valid
            "BAD-ID,Tan,Cy,cy@test.com,BSIT,Graduating\n"             # bad ID
            "023A-40002,Uy,Di,not-an-email,BSIT,Transferring\n"       # bad email
            "023A-99999,Go,Ed,ed@test.com,BSIT,Graduating\n"          # ID already in DB
            "023A-40003,Ko,Fe,fe@test.com,BSIT,Shifting\n"            # bad category
            "023A-40004,Yu,Gi,gi@test.com,BSIT,transferring\n"        # valid
            "023A-40004,Yu,Gi,gi2@test.com,BSIT,transferring\n"       # duplicate ID in file
        )
        preview = self.client.post("/api/registrar/students/import/?preview=1", {"file": self.csv(text)}, format="multipart")
        self.assertEqual(preview.status_code, 200)
        self.assertEqual(preview.data["valid_count"], 2 - 1)  # 023A-40004 appears twice → both rejected
        self.assertEqual(User.objects.filter(student_id__startswith="023A-4").count(), 0)  # preview saves nothing

        res = self.client.post("/api/registrar/students/import/", {"file": self.csv(text)}, format="multipart")
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.data["saved_count"], 1)
        self.assertEqual(res.data["rejected_count"], 6)
        self.assertTrue(User.objects.filter(student_id="023A-40001").exists())

        batch = ImportBatch.objects.get()
        export = self.client.get(f"/api/registrar/imports/{batch.pk}/rejected.csv")
        body = export.content.decode("utf-8-sig")
        self.assertIn("reason", body.splitlines()[0])
        self.assertIn("not in the format", body)

    def test_import_rejects_wrong_file(self):
        self.auth_as(self.registrar)
        res = self.client.post("/api/registrar/students/import/", {"file": self.csv("a,b\n1,2\n")}, format="multipart")
        self.assertEqual(res.status_code, 400)
        self.assertIn("Missing column", res.data["detail"])

    def test_import_reads_xlsx(self):
        """A minimal real .xlsx (zip of XML) with one valid and one bad row."""
        import io
        import zipfile

        def cell(ref, text):
            return f'<c r="{ref}" t="inlineStr"><is><t>{text}</t></is></c>'

        rows = [
            ["student_id", "last_name", "first_name", "email", "program", "category"],
            ["023A-50001", "Lim", "Ben", "ben5@test.com", "BSIT", "Graduating"],
            ["023A-5", "Tan", "Cy", "cy5@test.com", "BSIT", "Graduating"],
        ]
        xml_rows = "".join(
            f'<row r="{i + 1}">' + "".join(cell(f"{chr(65 + j)}{i + 1}", v) for j, v in enumerate(r)) + "</row>"
            for i, r in enumerate(rows)
        )
        ns = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"'
        rel_ns = 'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"'
        buffer = io.BytesIO()
        with zipfile.ZipFile(buffer, "w") as z:
            z.writestr("xl/workbook.xml", f'<workbook {ns} {rel_ns}><sheets><sheet name="S" sheetId="1" r:id="rId1"/></sheets></workbook>')
            z.writestr("xl/_rels/workbook.xml.rels", '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="worksheets/sheet1.xml" Type="x"/></Relationships>')
            z.writestr("xl/worksheets/sheet1.xml", f"<worksheet {ns}><sheetData>{xml_rows}</sheetData></worksheet>")
        upload = SimpleUploadedFile("roster.xlsx", buffer.getvalue(), content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
        self.auth_as(self.registrar)
        res = self.client.post("/api/registrar/students/import/", {"file": upload}, format="multipart")
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual((res.data["saved_count"], res.data["rejected_count"]), (1, 1))
        self.assertTrue(User.objects.filter(student_id="023A-50001").exists())

    def test_disable_blocks_login(self):
        self.auth_as(self.registrar)
        self.client.post(f"/api/registrar/students/{self.student.pk}/disable/")
        self.client.force_authenticate(None)
        self.assertEqual(self.login("023A-99999").status_code, 401)


def make_image(fmt="PNG", size=(800, 600), color=(31, 111, 168)):
    """A real image file in memory (for upload tests)."""
    from io import BytesIO

    from PIL import Image

    buffer = BytesIO()
    Image.new("RGB", size, color).save(buffer, format=fmt)
    return buffer.getvalue()


@override_settings(MEDIA_ROOT=tempfile.mkdtemp(prefix="cleartrack-test-media-"))
class AvatarTests(BaseAPITest):
    URL = "/api/auth/me/avatar/"

    def upload(self, content, name="me.png", content_type="image/png"):
        return self.client.post(self.URL, {"avatar": SimpleUploadedFile(name, content, content_type=content_type)}, format="multipart")

    def test_login_required(self):
        self.assertEqual(self.upload(make_image()).status_code, 401)

    def test_valid_upload_is_squared_webp_without_exif(self):
        from PIL import Image

        self.auth_as(self.student)
        res = self.upload(make_image("JPEG"), name="photo.jpg", content_type="image/jpeg")
        self.assertEqual(res.status_code, 200, res.content)
        self.assertTrue(res.data["avatar_url"].startswith("http://testserver/media/avatars/"))
        self.student.refresh_from_db()
        with self.student.avatar.open("rb") as f:
            image = Image.open(f)
            self.assertEqual(image.format, "WEBP")
            self.assertEqual(image.size, (512, 512))
            self.assertFalse(image.getexif())

    def test_replace_deletes_old_file(self):
        self.auth_as(self.student)
        self.upload(make_image())
        self.student.refresh_from_db()
        old = self.student.avatar.name
        self.upload(make_image(color=(0, 0, 0)))
        self.student.refresh_from_db()
        self.assertNotEqual(old, self.student.avatar.name)
        self.assertFalse(self.student.avatar.storage.exists(old))

    def test_wrong_type_is_rejected(self):
        self.auth_as(self.student)
        res = self.upload(make_image("GIF"), name="anim.gif", content_type="image/gif")
        self.assertEqual(res.status_code, 400)

    def test_fake_image_is_rejected(self):
        """A PDF renamed to .jpg must not get through."""
        self.auth_as(self.student)
        res = self.upload(b"%PDF-1.7 not really a picture", name="cv.jpg", content_type="image/jpeg")
        self.assertEqual(res.status_code, 400)
        self.assertIn("valid image", res.data["avatar"][0])

    def test_oversize_is_rejected(self):
        self.auth_as(self.student)
        res = self.upload(b"\x89PNG" + b"0" * (2 * 1024 * 1024 + 10))
        self.assertEqual(res.status_code, 400)
        self.assertIn("2 MB", res.data["avatar"][0])

    def test_delete(self):
        self.auth_as(self.registrar)
        self.upload(make_image())
        self.registrar.refresh_from_db()
        name = self.registrar.avatar.name
        res = self.client.delete(self.URL)
        self.assertEqual(res.status_code, 200)
        self.assertIsNone(res.data["avatar_url"])
        self.registrar.refresh_from_db()
        self.assertFalse(self.registrar.avatar)
        self.assertFalse(self.registrar.avatar.storage.exists(name))

    def test_double_submit_gets_409(self):
        self.auth_as(self.student)
        cache.add(f"avatar-upload:{self.student.pk}", 1, timeout=30)  # an upload "in progress"
        self.assertEqual(self.upload(make_image()).status_code, 409)


class SendTestEmailTests(TestCase):
    def test_command_sends_branded_email(self):
        call_command("send_test_email", "someone@example.com", stdout=StringIO())
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, ["someone@example.com"])
        self.assertIn("ClearTrack", mail.outbox[0].alternatives[0][0])
