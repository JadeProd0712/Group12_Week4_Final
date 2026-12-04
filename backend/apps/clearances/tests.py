"""
Run with:  python manage.py test apps.clearances
The checklist templates come from migration 0002, so they exist in the test database too.
"""

from datetime import timedelta

from django.core.cache import cache
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import Role, User
from apps.notifications.models import Notification

from .models import ClearanceRequest, DocumentType, RequestDocument, Status


def doc_id(slug):
    """Document types are seeded by migration 0005, so they exist in the test database."""
    return DocumentType.objects.get(slug=slug).pk


def doc_request(category="TRANSFERRING", **answers):
    return {
        "category": category,
        "documents": [
            {"document_type": doc_id("transcript-of-records"), "copy_option": "Original", "copies": 1},
            {"document_type": doc_id("honorable-dismissal"), "copy_option": "Original"},
        ],
        "answers": {"purpose": "Transfer", "copy_for": "Sample University", "year_entered": 2023, **answers},
    }


def grad_app(category="GRADUATING", **answers):
    return {
        "category": category,
        "documents": [{"document_type": doc_id("application-for-graduation")}],
        "answers": {
            "semester": "Second semester", "school_year": "2026-2027", "date_of_admission": "August 2023",
            "contact_number": "0917 000 0000", "address": "Lucena City", "subjects": "IT 401, 3, Prof. A", **answers,
        },
    }


class WorkflowTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()
        self.registrar = User.objects.create_superuser(email="reg@test.com", password="x", first_name="Rosa")
        self.graduating = User.objects.create_user(
            email="g@test.com", password="x", role=Role.STUDENT, student_id="023A-10001", category="GRADUATING",
            first_name="Juan", last_name="Dela Cruz",
        )
        self.transferring = User.objects.create_user(
            email="t@test.com", password="x", role=Role.STUDENT, student_id="023A-10002", category="TRANSFERRING",
            first_name="Maria", last_name="Santos",
        )

    def as_user(self, user):
        self.client.force_authenticate(user)

    def submit(self, user, payload):
        self.as_user(user)
        return self.client.post("/api/student/requests/", payload, format="json")

    def act(self, pk, action, **extra):
        self.as_user(self.registrar)
        return self.client.post(f"/api/registrar/requests/{pk}/transition/", {"action": action, **extra}, format="json")

    def test_transferring_checklist_is_merged_and_has_no_alumni_coordinator(self):
        res = self.submit(self.transferring, doc_request())
        self.assertEqual(res.status_code, 201, res.data)
        required = [i["label"] for i in res.data["items"] if i["required"]]
        # TOR + Honorable Dismissal both need these, but each appears ONCE
        self.assertEqual(required, ["Program Head signature", "Librarian signature"])
        self.assertNotIn("Alumni Coordinator signature", [i["label"] for i in res.data["items"]])
        self.assertEqual(len(res.data["documents"]), 2)
        self.assertEqual(res.data["status"], "SUBMITTED")

    def test_graduating_gets_alumni_coordinator(self):
        res = self.submit(self.graduating, doc_request(category="GRADUATING"))
        self.assertIn("Alumni Coordinator signature", [i["label"] for i in res.data["items"]])

    def test_transferring_student_cannot_apply_for_graduation(self):
        self.assertEqual(self.submit(self.transferring, grad_app(category="TRANSFERRING")).status_code, 400)

    def test_server_validates_answers(self):
        res = self.submit(self.transferring, doc_request(purpose=""))
        self.assertEqual(res.status_code, 400)
        self.assertIn("purpose", res.data["answers"])
        res = self.submit(self.transferring, doc_request(purpose="Vacation"))  # not one of the options
        self.assertIn("purpose", res.data["answers"])
        res = self.submit(self.transferring, doc_request(year_entered=1800))  # below min
        self.assertIn("year_entered", res.data["answers"])
        res = self.submit(self.graduating, grad_app(school_year="26-27"))  # regex
        self.assertIn("school_year", res.data["answers"])

    def test_one_document_with_several_copy_types(self):
        """Original AND Certified true copy of the same TOR, each with its own number of copies."""
        DocumentType.objects.filter(slug="transcript-of-records").update(max_copies=3)
        tor = doc_id("transcript-of-records")

        def payload(choices):
            body = doc_request()
            body["documents"] = [{"document_type": tor, "copy_choices": choices}]
            return body

        res = self.submit(self.transferring, payload([
            {"option": "Certified true copy", "copies": 2}, {"option": "Original", "copies": 1},
        ]))
        self.assertEqual(res.status_code, 201, res.data)
        doc = res.data["documents"][0]
        self.assertEqual(len(res.data["documents"]), 1)  # still ONE document row (checklist/fee unchanged)
        # stored in the registrar's order, total copies = 3 (used for the fee)
        self.assertEqual(doc["copy_choices"], [{"option": "Original", "copies": 1}, {"option": "Certified true copy", "copies": 2}])
        self.assertEqual(doc["copies"], 3)
        self.assertEqual(RequestDocument.objects.get(pk=doc["id"]).copy_summary(), "Original x1 + Certified true copy x2")

        bad = [
            [{"option": "Photocopy", "copies": 1}],                                          # not a copy type of TOR
            [{"option": "Original", "copies": 1}, {"option": "Original", "copies": 2}],      # same type twice
            [{"option": "Original", "copies": 4}],                                           # over max_copies (3)
        ]
        for choices in bad:
            self.assertEqual(self.submit(self.graduating, {**payload(choices), "category": "GRADUATING"}).status_code, 400, choices)

    def test_old_single_copy_type_requests_still_read_the_same(self):
        res = self.submit(self.transferring, doc_request())  # old payload: copy_option + copies
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual(res.data["documents"][0]["copy_choices"], [{"option": "Original", "copies": 1}])
        legacy = RequestDocument.objects.get(pk=res.data["documents"][0]["id"])
        RequestDocument.objects.filter(pk=legacy.pk).update(copy_choices=[], copy_option="Original", copies=2)  # a row saved before this feature
        legacy.refresh_from_db()
        self.assertEqual(legacy.copy_lines(), [{"option": "Original", "copies": 2}])
        self.assertEqual(legacy.copy_summary(), "Original x2")

    def test_same_documents_twice_is_409(self):
        self.assertEqual(self.submit(self.transferring, doc_request()).status_code, 201)
        self.assertEqual(self.submit(self.transferring, doc_request()).status_code, 409)

    def test_full_graduating_flow_to_history(self):
        req_id = self.submit(self.graduating, grad_app()).data["id"]
        self.assertEqual(self.act(req_id, "receive", expected_status="SUBMITTED").data["status"], "UNDER_REVIEW")

        # Can't approve until every REQUIRED item is checked
        self.assertEqual(self.act(req_id, "approve").status_code, 409)
        req = ClearanceRequest.objects.get(pk=req_id)
        for item in req.items.filter(required=True):
            res = self.client.patch(f"/api/registrar/requests/{req_id}/items/{item.pk}/", {"is_complete": True}, format="json")
            self.assertEqual(res.status_code, 200)
        self.assertEqual(self.act(req_id, "approve").data["status"], "APPROVED")

        self.assertEqual(self.act(req_id, "ready").status_code, 400)  # claim date required
        claim_day = (timezone.localdate() + timedelta(days=2)).isoformat()
        res = self.act(req_id, "ready", claim_date=claim_day, or_number="0012345", amount="100.00")
        self.assertEqual(res.data["status"], "READY_FOR_CLAIM")
        self.assertEqual(self.act(req_id, "claim").data["status"], "CLAIMED")

        history = self.client.get("/api/registrar/requests/?scope=history")
        self.assertEqual(history.data["count"], 1)
        statuses = [h["to_status"] for h in ClearanceRequest.objects.get(pk=req_id).history.values("to_status")]
        self.assertEqual(statuses, ["SUBMITTED", "UNDER_REVIEW", "APPROVED", "READY_FOR_CLAIM", "CLAIMED"])
        self.assertGreaterEqual(Notification.objects.filter(user=self.graduating).count(), 5)

    def test_double_click_is_rejected(self):
        req_id = self.submit(self.transferring, doc_request()).data["id"]
        self.assertEqual(self.act(req_id, "receive", expected_status="SUBMITTED").status_code, 200)
        self.assertEqual(self.act(req_id, "receive", expected_status="SUBMITTED").status_code, 409)

    def test_return_for_revision_and_resubmit(self):
        req_id = self.submit(self.transferring, doc_request()).data["id"]
        self.act(req_id, "receive")
        self.assertEqual(self.act(req_id, "return", reason="").status_code, 400)  # reason required
        res = self.act(req_id, "return", reason="Librarian signature is missing.")
        self.assertEqual(res.data["status"], "NEEDS_REVISION")

        self.as_user(self.transferring)
        detail = self.client.get(f"/api/student/requests/{req_id}/")
        self.assertEqual(detail.data["decision_reason"], "Librarian signature is missing.")
        res = self.client.post(f"/api/student/requests/{req_id}/resubmit/", {"student_note": "Signed now."}, format="json")
        self.assertEqual(res.data["status"], "SUBMITTED")

    def test_student_cancel_rules(self):
        req_id = self.submit(self.transferring, doc_request()).data["id"]
        self.act(req_id, "receive")
        self.as_user(self.transferring)
        self.assertEqual(self.client.post(f"/api/student/requests/{req_id}/cancel/").status_code, 409)

    def test_students_only_see_their_own_requests(self):
        req_id = self.submit(self.transferring, doc_request()).data["id"]
        self.as_user(self.graduating)
        self.assertEqual(self.client.get(f"/api/student/requests/{req_id}/").status_code, 404)
        self.assertEqual(self.client.get("/api/registrar/requests/").status_code, 403)

    def test_items_can_only_change_under_review(self):
        req_id = self.submit(self.transferring, doc_request()).data["id"]
        item = ClearanceRequest.objects.get(pk=req_id).items.first()
        self.as_user(self.registrar)
        res = self.client.patch(f"/api/registrar/requests/{req_id}/items/{item.pk}/", {"is_complete": True}, format="json")
        self.assertEqual(res.status_code, 409)

    def test_dashboard_search_export_and_notifications(self):
        req_id = self.submit(self.transferring, doc_request()).data["id"]
        self.as_user(self.registrar)
        dash = self.client.get("/api/registrar/dashboard/").data
        self.assertEqual(dash["counts"][Status.SUBMITTED], 1)
        self.assertEqual(dash["needs_attention"]["to_receive"][0]["id"], req_id)
        search = self.client.get("/api/registrar/search/?q=santos").data
        self.assertEqual(search["students"][0]["student_id"], "023A-10002")
        queue = self.client.get("/api/registrar/requests/?q=023A-10002&status=SUBMITTED").data
        self.assertEqual(queue["count"], 1)
        export = self.client.get("/api/registrar/requests/export.csv?scope=active")
        self.assertIn("Maria Santos", export.content.decode("utf-8-sig"))

        self.as_user(self.transferring)
        notes = self.client.get("/api/notifications/").data
        self.assertEqual(notes["unread"], 1)
        self.client.post("/api/notifications/read/", {"all": True}, format="json")
        self.assertEqual(self.client.get("/api/notifications/").data["unread"], 0)


class AnalyticsTests(TestCase):
    URL = "/api/registrar/analytics/"

    def setUp(self):
        cache.clear()
        self.client = APIClient()
        self.registrar = User.objects.create_superuser(email="reg2@test.com", password="x", first_name="Rosa")
        self.student = User.objects.create_user(
            email="s2@test.com", password="x", role=Role.STUDENT, student_id="023A-20001", category="GRADUATING",
        )

    def make(self, days_ago, status=Status.SUBMITTED, received_after=None, decided_after=None, closed_after=None,
             docs=("transcript-of-records",)):
        created = timezone.now() - timedelta(days=days_ago)
        req = ClearanceRequest.objects.create(student=self.student, category="GRADUATING", status=status)
        for slug in docs:
            d = DocumentType.objects.get(slug=slug)
            RequestDocument.objects.create(request=req, document_type=d, name=d.name, snapshot={})
        fields = {"created_at": created}
        if received_after is not None:
            fields["received_at"] = created + timedelta(days=received_after)
        if decided_after is not None:
            fields["decided_at"] = created + timedelta(days=decided_after)
        if closed_after is not None:
            fields["closed_at"] = created + timedelta(days=closed_after)
        ClearanceRequest.objects.filter(pk=req.pk).update(**fields)
        return req

    def test_registrar_only_and_range_validation(self):
        self.assertEqual(self.client.get(self.URL).status_code, 401)
        self.client.force_authenticate(self.student)
        self.assertEqual(self.client.get(self.URL).status_code, 403)
        self.client.force_authenticate(self.registrar)
        self.assertEqual(self.client.get(self.URL, {"range": "1y"}).status_code, 400)
        self.assertEqual(self.client.get(self.URL, {"range": "7d"}).status_code, 200)

    def test_zero_filled_series_and_previous_period(self):
        self.make(1)
        self.make(2)
        self.make(3, docs=("transcript-of-records", "certification-good-moral"))
        self.make(10)  # previous 7-day window
        self.client.force_authenticate(self.registrar)
        data = self.client.get(self.URL, {"range": "7d"}).data
        self.assertEqual(len(data["series"]), 7)  # every day present, even empty ones
        self.assertEqual(sum(d["submitted"] for d in data["series"]), 3)
        self.assertEqual(data["kpis"]["submitted"]["value"], 3)
        self.assertEqual(data["kpis"]["submitted"]["previous"], 1)
        self.assertEqual(data["kpis"]["submitted"]["change"], 200)  # 1 → 3 = +200%
        tor = next(d for d in data["by_document"] if d["label"].startswith("Transcript"))
        self.assertEqual(tor["count"], 3)
        self.assertEqual(sum(d["count"] for d in data["by_weekday"]), 3)

    def test_requests_by_course(self):
        # 2 requests from BSIT (one typed with extra spaces/lowercase = same course), 1 from BSBA,
        # 1 from a student with no course on file, and 1 BSIT request outside the 7-day range.
        self.student.program = "BS Information Technology"
        self.student.save()
        bsba = User.objects.create_user(email="s3@test.com", password="x", role=Role.STUDENT,
                                        student_id="023A-20002", program="BS Business Administration")
        messy = User.objects.create_user(email="s4@test.com", password="x", role=Role.STUDENT,
                                         student_id="023A-20003", program="  bs information  technology ")
        none = User.objects.create_user(email="s5@test.com", password="x", role=Role.STUDENT, student_id="023A-20004")
        self.make(1)
        self.make(30)  # too old for 7d
        for student, category in ((messy, "TRANSFERRING"), (bsba, "GRADUATING"), (none, "GRADUATING")):
            ClearanceRequest.objects.create(student=student, category=category)
        self.client.force_authenticate(self.registrar)
        rows = self.client.get(self.URL, {"range": "7d"}).data["by_program"]
        self.assertEqual(rows[0], {"label": "BS Information Technology", "count": 2, "graduating": 1, "transferring": 1})
        self.assertEqual({r["label"]: r["count"] for r in rows[1:]},
                         {"BS Business Administration": 1, "No course on file": 1})

    def test_stage_durations_and_slowest(self):
        # received after 1 day, approved 2 days later, claimed 5 days after approval (3 samples = enough)
        for _ in range(3):
            self.make(20, Status.CLAIMED, received_after=1, decided_after=3, closed_after=8)
        self.client.force_authenticate(self.registrar)
        data = self.client.get(self.URL, {"range": "30d"}).data
        stages = {s["key"]: s["days"] for s in data["turnaround"]["stages"]}
        self.assertEqual(stages, {"receive": 1.0, "decide": 2.0, "release": 5.0})
        self.assertEqual(data["turnaround"]["slowest"], "release")
        self.assertEqual(data["turnaround"]["overall_days"], 8.0)

    def test_turnaround_needs_three_samples(self):
        self.make(20, Status.CLAIMED, received_after=1, decided_after=3, closed_after=8)  # only one
        self.client.force_authenticate(self.registrar)
        data = self.client.get(self.URL, {"range": "30d"}).data
        self.assertFalse(any(s["enough"] for s in data["turnaround"]["stages"]))
        self.assertIsNone(data["turnaround"]["slowest"])
        self.assertIsNone(data["turnaround"]["overall_days"])

    def test_csv_export(self):
        self.make(1)
        self.client.force_authenticate(self.registrar)
        res = self.client.get(self.URL, {"range": "30d", "export": "csv"})
        self.assertEqual(res.status_code, 200)
        self.assertIn("Requests submitted", res.content.decode("utf-8-sig"))

    def test_demo_history_commands(self):
        from django.core.management import call_command
        from io import StringIO

        with self.settings(DEBUG=True):
            call_command("seed_demo_history", count=15, stdout=StringIO())
            self.assertEqual(ClearanceRequest.objects.filter(is_demo=True).count(), 15)
            demo = ClearanceRequest.objects.filter(is_demo=True).first()
            self.assertTrue(demo.reference.startswith("CT-DEMO-"))
            call_command("clear_demo_history", stdout=StringIO())
            self.assertFalse(ClearanceRequest.objects.filter(is_demo=True).exists())
        with self.settings(DEBUG=False):
            from django.core.management.base import CommandError

            with self.assertRaises(CommandError):
                call_command("seed_demo_history", stdout=StringIO())


class DocumentTypeTests(TestCase):
    """Document types are DATA: the registrar can add a new one and it works with no code change."""

    URL = "/api/registrar/document-types/"

    def setUp(self):
        cache.clear()
        self.client = APIClient()
        self.registrar = User.objects.create_superuser(email="reg3@test.com", password="x", first_name="Rosa")
        self.student = User.objects.create_user(
            email="s3@test.com", password="x", role=Role.STUDENT, student_id="023A-30001", category="TRANSFERRING",
            first_name="Ana", last_name="Reyes",
        )

    def new_type(self, **extra):
        body = {
            "name": "Certificate of Enrollment for Scholarship",
            "description": "Brand-new document added by the registrar.",
            "icon": "Award", "categories_allowed": "BOTH", "copy_options": ["Original"], "max_copies": 3,
            "form_fields": [
                {"key": "scholarship", "label": "Scholarship name", "field_type": "text", "required": True},
                {"key": "semester_needed", "label": "Semester", "field_type": "radio", "required": True,
                 "options": ["First", "Second"]},
            ],
            "requirements": [
                {"label": "Scholarship office endorsement", "item_type": "SIGNATURE", "issued_by": "Scholarship office"},
                {"label": "Grades printout", "item_type": "ATTACHMENT", "required": False},
                {"label": "Dean signature", "item_type": "SIGNATURE", "applies_to": "GRADUATING"},
            ],
            **extra,
        }
        self.client.force_authenticate(self.registrar)
        return self.client.post(self.URL, body, format="json")

    def submit_new(self, type_id, **answers):
        self.client.force_authenticate(self.student)
        payload = {"category": "TRANSFERRING", "documents": [{"document_type": type_id}],
                   "answers": {"scholarship": "City Scholars", "semester_needed": "First", **answers}}
        return self.client.post("/api/student/requests/", payload, format="json")

    def test_registrar_only(self):
        self.client.force_authenticate(self.student)
        self.assertEqual(self.client.get(self.URL).status_code, 403)
        self.assertEqual(self.client.post(self.URL, {"name": "X"}, format="json").status_code, 403)

    def test_brand_new_type_end_to_end_without_code_change(self):
        res = self.new_type()
        self.assertEqual(res.status_code, 201, res.data)
        new_id = res.data["id"]

        # the student sees it with its own questions; "Dean signature" is graduating-only, so hidden here
        self.client.force_authenticate(self.student)
        listing = self.client.get("/api/student/document-types/?category=TRANSFERRING").data["results"]
        mine = next(d for d in listing if d["id"] == new_id)
        self.assertEqual([f["key"] for f in mine["form_fields"]], ["scholarship", "semester_needed"])
        self.assertNotIn("Dean signature", [r["label"] for r in mine["requirements"]])

        sub = self.submit_new(new_id)
        self.assertEqual(sub.status_code, 201, sub.data)
        req_id = sub.data["id"]

        # the registrar's checklist is exactly the new items
        self.client.force_authenticate(self.registrar)
        review = self.client.get(f"/api/registrar/requests/{req_id}/").data
        self.assertEqual([i["label"] for i in review["items"]], ["Scholarship office endorsement", "Grades printout"])
        self.assertEqual([r["label"] for r in review["answer_rows"]], ["Scholarship name", "Semester"])

        # and the normal workflow runs on it
        url = f"/api/registrar/requests/{req_id}/"
        self.client.post(url + "transition/", {"action": "receive"}, format="json")
        for item in ClearanceRequest.objects.get(pk=req_id).items.filter(required=True):
            self.client.patch(f"{url}items/{item.pk}/", {"is_complete": True}, format="json")
        self.assertEqual(self.client.post(url + "transition/", {"action": "approve"}, format="json").data["status"], "APPROVED")

    def test_snapshot_is_immutable(self):
        new_id = self.new_type().data["id"]
        req_id = self.submit_new(new_id).data["id"]

        self.client.force_authenticate(self.registrar)
        res = self.client.patch(f"{self.URL}{new_id}/", {
            "form_fields": [{"key": "scholarship", "label": "RENAMED", "field_type": "text", "required": True}],
            "requirements": [{"label": "Completely different item", "item_type": "VALUE"}],
        }, format="json")
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(res.data["version"], 2)

        old = self.client.get(f"/api/registrar/requests/{req_id}/").data
        self.assertEqual(old["answer_rows"][0]["label"], "Scholarship name")  # unchanged
        self.assertIn("Scholarship office endorsement", [i["label"] for i in old["items"]])
        self.assertEqual(old["documents"][0]["version"], 1)

    def test_delete_only_when_unused_otherwise_archive(self):
        unused = self.new_type(name="Unused document").data["id"]
        self.assertEqual(self.client.delete(f"{self.URL}{unused}/").status_code, 204)

        used = self.new_type(name="Used document").data["id"]
        self.assertEqual(self.submit_new(used).status_code, 201)
        self.client.force_authenticate(self.registrar)
        self.assertEqual(self.client.delete(f"{self.URL}{used}/").status_code, 409)
        self.assertEqual(self.client.post(f"{self.URL}{used}/archive/").status_code, 200)

        # archived: hidden from students, can't be edited until restored
        self.client.force_authenticate(self.student)
        ids = [d["id"] for d in self.client.get("/api/student/document-types/?category=TRANSFERRING").data["results"]]
        self.assertNotIn(used, ids)
        self.client.force_authenticate(self.registrar)
        self.assertEqual(self.client.patch(f"{self.URL}{used}/", {"description": "x"}, format="json").status_code, 400)
        self.assertEqual(self.client.post(f"{self.URL}{used}/restore/").status_code, 200)
        self.assertEqual(self.client.patch(f"{self.URL}{used}/", {"description": "x"}, format="json").status_code, 200)

    def test_duplicate_reorder_and_validation(self):
        new_id = self.new_type().data["id"]
        dup = self.client.post(f"{self.URL}{new_id}/duplicate/")
        self.assertEqual(dup.status_code, 201)
        self.assertIn("copy", dup.data["name"])
        self.assertEqual(len(dup.data["form_fields"]), 2)
        self.assertEqual(self.client.post(f"{self.URL}reorder/", {"ids": [dup.data["id"], new_id]}, format="json").status_code, 200)

        one_option = [{"key": "a", "label": "A", "field_type": "select", "options": ["only"]}]
        self.assertEqual(self.new_type(name="Bad one", form_fields=one_option).status_code, 400)
        same_keys = [{"key": "a", "label": "A"}, {"key": "a", "label": "B"}]
        self.assertEqual(self.new_type(name="Bad two", form_fields=same_keys).status_code, 400)
        cache.clear()
        self.assertEqual(self.new_type().status_code, 400)  # same name as an existing type

    def test_file_upload_question(self):
        from django.core.files.uploadedfile import SimpleUploadedFile

        fields = [{"key": "proof", "label": "Upload proof", "field_type": "file", "required": True,
                   "validation": {"file_types": ["pdf"], "max_mb": 1}}]
        new_id = self.new_type(name="Needs a file", form_fields=fields, requirements=[]).data["id"]
        self.client.force_authenticate(self.student)
        fake = self.client.post("/api/student/uploads/", {"file": SimpleUploadedFile("x.pdf", b"not a pdf")}, format="multipart")
        self.assertEqual(fake.status_code, 400)
        up = self.client.post("/api/student/uploads/", {"file": SimpleUploadedFile("proof.pdf", b"%PDF-1.4 hello")}, format="multipart")
        self.assertEqual(up.status_code, 201, up.data)
        payload = {"category": "TRANSFERRING", "documents": [{"document_type": new_id}], "answers": {"proof": up.data["id"]}}
        res = self.client.post("/api/student/requests/", payload, format="json")
        self.assertEqual(res.status_code, 201, res.data)
        self.client.force_authenticate(self.registrar)
        self.assertEqual(self.client.get(f"/api/registrar/uploads/{up.data['id']}/").status_code, 200)
