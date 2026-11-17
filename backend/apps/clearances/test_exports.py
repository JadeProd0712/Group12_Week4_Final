"""Every CSV export: registrar-only, real CSV, header row, filters applied, formulas escaped."""

from django.core.cache import cache
from django.test import TestCase
from rest_framework.test import APIClient

from apps.accounts.models import ImportBatch, ImportRejectedRow, Role, User
from core.csv_safe import safe_cell

from .models import ClearanceRequest, DocumentType, RequestDocument, Status


class ExportTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()
        self.registrar = User.objects.create_superuser(email="reg9@test.com", password="x", first_name="Rosa")
        self.student = User.objects.create_user(
            email="s9@test.com", password="x", role=Role.STUDENT, student_id="023A-90001", category="GRADUATING",
            first_name="=HYPERLINK(evil)", last_name="Cruz",  # a dangerous name must be escaped
        )
        doc = DocumentType.objects.get(slug="transcript-of-records")
        self.open_req = ClearanceRequest.objects.create(student=self.student, category="GRADUATING", title=doc.name)
        RequestDocument.objects.create(request=self.open_req, document_type=doc, name=doc.name, snapshot={})
        self.done = ClearanceRequest.objects.create(student=self.student, category="GRADUATING", title=doc.name, status=Status.CLAIMED)
        RequestDocument.objects.create(request=self.done, document_type=doc, name=doc.name, snapshot={})

    def get(self, url, user=None):
        self.client.force_authenticate(user or self.registrar)
        return self.client.get(url)

    def body(self, res):
        return res.content.decode("utf-8-sig")  # strip the Excel BOM

    def assert_csv(self, res, first_header):
        self.assertEqual(res.status_code, 200)
        self.assertTrue(res["Content-Type"].startswith("text/csv"))
        self.assertIn("attachment; filename=", res["Content-Disposition"])
        self.assertTrue(res.content.startswith("﻿".encode()), "BOM so Excel reads accents")
        self.assertEqual(self.body(res).splitlines()[0].split(",")[0], first_header)

    def test_students_cannot_export(self):
        for url in ("/api/registrar/requests/export.csv", "/api/registrar/analytics/?export=csv",
                    "/api/registrar/students/template.csv"):
            self.assertEqual(self.get(url, self.student).status_code, 403, url)

    def test_requests_export_applies_scope_and_escapes_formulas(self):
        active = self.get("/api/registrar/requests/export.csv?scope=active")
        self.assert_csv(active, "Reference")
        self.assertIn(self.open_req.reference, self.body(active))
        self.assertNotIn(self.done.reference, self.body(active))
        self.assertIn("'=HYPERLINK(evil) Cruz", self.body(active))  # escaped, not a live formula
        history = self.get("/api/registrar/requests/export.csv?scope=history")
        self.assertIn(self.done.reference, self.body(history))
        none = self.get("/api/registrar/requests/export.csv?scope=active&q=nobody-matches")
        self.assertEqual(len(self.body(none).splitlines()), 1)  # header only

    def test_analytics_summary_export(self):
        res = self.get("/api/registrar/analytics/?range=7d&export=csv")
        self.assert_csv(res, "ClearTrack summary")
        self.assertIn("Requests submitted", self.body(res))

    def test_template_and_rejected_rows(self):
        self.assert_csv(self.get("/api/registrar/students/template.csv"), "student_id")
        batch = ImportBatch.objects.create(file_name="x.csv", uploaded_by=self.registrar, total_rows=1, rejected_count=1)
        ImportRejectedRow.objects.create(batch=batch, row_number=2, data={"student_id": "@bad", "last_name": "X"}, reasons=["Bad ID."])
        res = self.get(f"/api/registrar/imports/{batch.pk}/rejected.csv")
        self.assert_csv(res, "student_id")
        self.assertIn("reason", self.body(res).splitlines()[0])
        self.assertIn("'@bad", self.body(res))

    def test_safe_cell(self):
        self.assertEqual(safe_cell("=1+1"), "'=1+1")
        self.assertEqual(safe_cell("-5"), "-5")  # plain negative numbers stay numbers
        self.assertEqual(safe_cell("Juan"), "Juan")
        self.assertEqual(safe_cell(None), "")
