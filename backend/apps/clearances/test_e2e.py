"""
END-TO-END: the whole admin + student journey through the real API (real login tokens,
the test mailbox — no real email is sent). Each step is a separate assertion block so a
failure says exactly which step broke.

Run:  python manage.py test apps.clearances.test_e2e -v 2
"""

import re
from datetime import timedelta

from django.core import mail
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.activity_logs.models import ActivityLog
from apps.notifications.models import Notification

from .models import ClearanceRequest, DocumentType

ADMIN_PW = "Registrar-Lucena-2026!"
STUDENT_PW = "Student-Pass-2026!"


class FullJourneyTest(TestCase):
    def setUp(self):
        cache.clear()
        self.admin = User.objects.create_superuser(email="admin@school.edu", password=ADMIN_PW, first_name="Rosa", last_name="Reyes")
        self.a = APIClient()  # registrar's browser
        self.s = APIClient()  # student's browser

    def login(self, client, identifier, password):
        res = client.post("/api/auth/login/", {"identifier": identifier, "password": password}, format="json")
        self.assertEqual(res.status_code, 200, f"login failed for {identifier}: {res.data}")
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {res.data['access']}")
        return res.data["user"]

    def act(self, req_id, action, expected, **extra):
        return self.a.post(f"/api/registrar/requests/{req_id}/transition/", {"action": action, "expected_status": expected, **extra}, format="json")

    def tick_required(self, req_id):
        for item in ClearanceRequest.objects.get(pk=req_id).items.filter(required=True):
            res = self.a.patch(f"/api/registrar/requests/{req_id}/items/{item.pk}/", {"is_complete": True}, format="json")
            self.assertEqual(res.status_code, 200)

    def test_full_journey(self):
        # 1. Admin logs in, dashboard counts are right (empty system)
        me = self.login(self.a, "admin@school.edu", ADMIN_PW)
        self.assertEqual(me["role"], "REGISTRAR")
        dash = self.a.get("/api/registrar/dashboard/").data
        self.assertEqual(dash["active_total"], 0)

        # 2a. Admin adds a student manually
        res = self.a.post("/api/registrar/students/", {
            "student_id": "023A-60001", "first_name": "Lia", "last_name": "Cruz", "email": "lia@student.test",
            "program": "BSIT", "category": "GRADUATING",
        }, format="json")
        self.assertEqual(res.status_code, 201, res.data)
        # 2b. …and imports a CSV: valid rows saved, invalid rejected with a reason and exportable
        csv = ("student_id,last_name,first_name,email,program,category\n"
               "023A-60002,Tan,Ben,ben@student.test,BSIT,Transferring\n"
               "BAD,Uy,Cy,cy@student.test,BSIT,Graduating\n")
        imp = self.a.post("/api/registrar/students/import/", {"file": SimpleUploadedFile("roster.csv", csv.encode())}, format="multipart")
        self.assertEqual((imp.status_code, imp.data["saved_count"], imp.data["rejected_count"]), (201, 1, 1))
        rejected = self.a.get(f"/api/registrar/imports/{imp.data['id']}/rejected.csv").content.decode("utf-8-sig")
        self.assertIn("reason", rejected.splitlines()[0])

        # 3. The student activates (token from the test mailbox) and logs in
        self.s.post("/api/auth/activation/", {"student_id": "023A-60001"}, format="json")
        token = re.search(r"token=([\w-]+)", mail.outbox[-1].body).group(1)
        self.assertEqual(self.s.get(f"/api/auth/password/check/?token={token}").data["mode"], "activate")
        done = self.s.post("/api/auth/password/set/", {"token": token, "password": STUDENT_PW, "confirm_password": STUDENT_PW}, format="json")
        self.assertEqual(done.status_code, 200)
        self.assertEqual(self.s.post("/api/auth/password/set/", {"token": token, "password": STUDENT_PW, "confirm_password": STUDENT_PW}, format="json").status_code, 400)  # once only
        self.login(self.s, "023A-60001", STUDENT_PW)

        # 4. Student creates a request with ONE document, then one with SEVERAL
        docs = {d["name"]: d["id"] for d in self.s.get("/api/student/document-types/?category=GRADUATING").data["results"]}
        answers = {"purpose": "Employment", "year_entered": 2022}
        one = self.s.post("/api/student/requests/", {"category": "GRADUATING", "documents": [{"document_type": docs["Transcript of Records (TOR)"]}], "answers": answers}, format="json")
        self.assertEqual(one.status_code, 201, one.data)
        many = self.s.post("/api/student/requests/", {"category": "GRADUATING", "answers": answers, "documents": [
            {"document_type": docs["Diploma"]}, {"document_type": docs["Certification of Good Moral Character"]}]}, format="json")
        self.assertEqual(many.status_code, 201, many.data)
        self.assertEqual(len([i for i in many.data["items"] if i["label"] == "Program Head signature"]), 1)  # merged
        self.assertEqual(self.s.get(f"/api/student/requests/{one.data['id']}/").data["status"], "SUBMITTED")
        rid = one.data["id"]

        # 5. Admin sees it in the queue, receives the form, ticks items; Approve locked until all required ticked
        queue = self.a.get("/api/registrar/requests/?scope=active").data
        self.assertIn(rid, [r["id"] for r in queue["results"]])
        self.assertEqual(self.act(rid, "receive", "SUBMITTED").data["status"], "UNDER_REVIEW")
        self.assertEqual(self.act(rid, "approve", "UNDER_REVIEW").status_code, 409)  # locked

        # 6a. Return for revision (reason required) → student resubmits
        self.assertEqual(self.act(rid, "return", "UNDER_REVIEW", reason="").status_code, 400)
        self.assertEqual(self.act(rid, "return", "UNDER_REVIEW", reason="Librarian signature missing").data["status"], "NEEDS_REVISION")
        res = self.s.post(f"/api/student/requests/{rid}/resubmit/", {"student_note": "Signed now", "expected_status": "NEEDS_REVISION"}, format="json")
        self.assertEqual(res.data["status"], "SUBMITTED")
        # 6b. Approve → ready (date, OR, amount) → claimed
        self.act(rid, "receive", "SUBMITTED")
        self.tick_required(rid)
        self.assertEqual(self.act(rid, "approve", "UNDER_REVIEW").data["status"], "APPROVED")
        self.assertEqual(self.act(rid, "ready", "APPROVED").status_code, 400)  # claim date required
        day = (timezone.localdate() + timedelta(days=1)).isoformat()
        self.assertEqual(self.act(rid, "ready", "APPROVED", claim_date=day, or_number="0012345", amount="150.00").data["status"], "READY_FOR_CLAIM")
        self.assertEqual(self.act(rid, "claim", "READY_FOR_CLAIM").data["status"], "CLAIMED")
        # 6c. Reject (reason required) on the second request
        mid = many.data["id"]
        self.assertEqual(self.act(mid, "reject", "SUBMITTED", reason="").status_code, 400)
        self.assertEqual(self.act(mid, "reject", "SUBMITTED", reason="Not enrolled this term").data["status"], "REJECTED")
        # 6d. History: search, filter, CSV
        hist = self.a.get("/api/registrar/requests/?scope=history&q=023A-60001&status=CLAIMED").data
        self.assertEqual([r["id"] for r in hist["results"]], [rid])
        export = self.a.get("/api/registrar/requests/export.csv?scope=history").content.decode("utf-8-sig")
        self.assertIn(ClearanceRequest.objects.get(pk=rid).reference, export)

        # 7. Student was notified at each change; the activity log knows who did what
        kinds = list(Notification.objects.filter(user__student_id="023A-60001").values_list("kind", flat=True))
        for status in ("SUBMITTED", "UNDER_REVIEW", "NEEDS_REVISION", "APPROVED", "READY_FOR_CLAIM", "CLAIMED", "REJECTED"):
            self.assertIn(status, kinds, f"no notification for {status}")
        self.assertTrue(ActivityLog.objects.filter(actor=self.admin, action="REQUEST_CLAIMED").exists())
        self.assertTrue(ActivityLog.objects.filter(actor__student_id="023A-60001", action="REQUEST_SUBMITTED").exists())

        # 8. Role protection + stale/double actions
        for url in ("/api/registrar/dashboard/", "/api/registrar/requests/", "/api/registrar/students/", "/api/registrar/document-types/"):
            self.assertEqual(self.s.get(url).status_code, 403, url)
        self.assertEqual(self.s.post(f"/api/registrar/requests/{rid}/transition/", {"action": "claim"}, format="json").status_code, 403)
        self.assertEqual(self.act(rid, "claim", "READY_FOR_CLAIM").status_code, 409)  # stale / double click

        # 9. Document types: create, edit, archive, restore; the new one works for a student
        new = self.a.post("/api/registrar/document-types/", {
            "name": "Certificate of Scholarship Standing", "categories_allowed": "BOTH",
            "form_fields": [{"key": "scholarship", "label": "Scholarship", "field_type": "text", "required": True}],
            "requirements": [{"label": "Scholarship office signature", "item_type": "SIGNATURE"}],
        }, format="json")
        self.assertEqual(new.status_code, 201, new.data)
        nid = new.data["id"]
        self.assertEqual(self.a.patch(f"/api/registrar/document-types/{nid}/", {"description": "Edited"}, format="json").data["version"], 2)
        self.assertEqual(self.a.post(f"/api/registrar/document-types/{nid}/archive/").status_code, 200)
        self.assertNotIn(nid, [d["id"] for d in self.s.get("/api/student/document-types/?category=GRADUATING").data["results"]])
        self.assertEqual(self.a.post(f"/api/registrar/document-types/{nid}/restore/").status_code, 200)
        sub = self.s.post("/api/student/requests/", {"category": "GRADUATING", "documents": [{"document_type": nid}], "answers": {"scholarship": "City"}}, format="json")
        self.assertEqual(sub.status_code, 201, sub.data)
        self.assertEqual([i["label"] for i in sub.data["items"]], ["Scholarship office signature"])
        self.assertTrue(DocumentType.objects.filter(pk=nid, request_documents__isnull=False).exists())
