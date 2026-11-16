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

from .models import ClearanceRequest, Status

DOC_REQUEST = {
    "request_type": "DOCUMENT_REQUEST", "documents": ["TOR", "HONORABLE_DISMISSAL"], "copy_type": "ORIGINAL",
    "purpose": "TRANSFER", "receiving_school": "Sample University",
}
GRAD_APP = {
    "request_type": "GRADUATION_APPLICATION",
    "details": {
        "semester": "SECOND", "school_year": "2026-2027", "date_of_admission": "2023-08", "with_honors": False,
        "contact_number": "09170000000", "address": "Lucena City",
        "subjects": [{"code": "IT 401", "units": 3, "instructor": "Prof. A"}],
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

    def test_transferring_checklist_has_program_head_and_librarian_only(self):
        res = self.submit(self.transferring, DOC_REQUEST)
        self.assertEqual(res.status_code, 201)
        self.assertEqual([i["label"] for i in res.data["items"]], ["Program Head signature", "Librarian signature"])
        self.assertEqual(res.data["status"], "SUBMITTED")

    def test_transferring_student_cannot_apply_for_graduation(self):
        self.assertEqual(self.submit(self.transferring, GRAD_APP).status_code, 400)

    def test_validation_messages(self):
        res = self.submit(self.transferring, {**DOC_REQUEST, "receiving_school": ""})
        self.assertIn("receiving_school", res.data)
        res = self.submit(self.graduating, {**GRAD_APP, "details": {**GRAD_APP["details"], "subjects": []}})
        self.assertIn("details", res.data)

    def test_one_open_request_per_type(self):
        self.assertEqual(self.submit(self.transferring, DOC_REQUEST).status_code, 201)
        self.assertEqual(self.submit(self.transferring, DOC_REQUEST).status_code, 409)

    def test_full_graduating_flow_to_history(self):
        req_id = self.submit(self.graduating, GRAD_APP).data["id"]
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
        req_id = self.submit(self.transferring, DOC_REQUEST).data["id"]
        self.assertEqual(self.act(req_id, "receive", expected_status="SUBMITTED").status_code, 200)
        self.assertEqual(self.act(req_id, "receive", expected_status="SUBMITTED").status_code, 409)

    def test_return_for_revision_and_resubmit(self):
        req_id = self.submit(self.transferring, DOC_REQUEST).data["id"]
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
        req_id = self.submit(self.transferring, DOC_REQUEST).data["id"]
        self.act(req_id, "receive")
        self.as_user(self.transferring)
        self.assertEqual(self.client.post(f"/api/student/requests/{req_id}/cancel/").status_code, 409)

    def test_students_only_see_their_own_requests(self):
        req_id = self.submit(self.transferring, DOC_REQUEST).data["id"]
        self.as_user(self.graduating)
        self.assertEqual(self.client.get(f"/api/student/requests/{req_id}/").status_code, 404)
        self.assertEqual(self.client.get("/api/registrar/requests/").status_code, 403)

    def test_items_can_only_change_under_review(self):
        req_id = self.submit(self.transferring, DOC_REQUEST).data["id"]
        item = ClearanceRequest.objects.get(pk=req_id).items.first()
        self.as_user(self.registrar)
        res = self.client.patch(f"/api/registrar/requests/{req_id}/items/{item.pk}/", {"is_complete": True}, format="json")
        self.assertEqual(res.status_code, 409)

    def test_dashboard_search_export_and_notifications(self):
        req_id = self.submit(self.transferring, DOC_REQUEST).data["id"]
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
