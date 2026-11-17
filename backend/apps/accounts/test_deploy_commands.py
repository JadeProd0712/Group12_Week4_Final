"""bootstrap_admin + reset_production_data: safe, idempotent, never automatic."""

import os
from io import StringIO
from unittest.mock import patch

from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import TestCase

from apps.activity_logs.models import log_activity
from apps.clearances.models import ClearanceRequest, DocumentType

from .models import Role, User

STRONG = "Registrar-Lucena-2026!"


def run(name, *args, **env):
    with patch.dict(os.environ, env, clear=False):
        call_command(name, *args, stdout=StringIO())


class BootstrapAdminTests(TestCase):
    def test_creates_once_and_never_overwrites_password(self):
        run("bootstrap_admin", ADMIN_EMAIL="Admin@School.edu", ADMIN_PASSWORD=STRONG, ADMIN_FIRST_NAME="Rosa")
        admin = User.objects.get()
        self.assertEqual((admin.email, admin.role, admin.first_name), ("admin@school.edu", Role.REGISTRAR, "Rosa"))
        self.assertTrue(admin.is_superuser and admin.check_password(STRONG))
        run("bootstrap_admin", ADMIN_EMAIL="admin@school.edu", ADMIN_PASSWORD="Another-Strong-Pass-99")
        admin.refresh_from_db()
        self.assertTrue(admin.check_password(STRONG))  # unchanged
        self.assertEqual(User.objects.count(), 1)

    def test_rejects_weak_or_missing(self):
        for pw in ("short1!", "password1234", "ClearTrack#Dev2026"):
            with self.assertRaises(CommandError):
                run("bootstrap_admin", ADMIN_EMAIL="a@school.edu", ADMIN_PASSWORD=pw)
        with self.assertRaises(CommandError):
            run("bootstrap_admin", ADMIN_EMAIL="", ADMIN_PASSWORD="")
        self.assertFalse(User.objects.exists())


class ResetProductionDataTests(TestCase):
    def setUp(self):
        run("bootstrap_admin", ADMIN_EMAIL="admin@school.edu", ADMIN_PASSWORD=STRONG)
        self.admin = User.objects.get()
        student = User.objects.create_user(email="s@test.com", password="x", role=Role.STUDENT, student_id="023A-12345", category="GRADUATING")
        User.objects.create_superuser(email="other@school.edu", password=STRONG)
        ClearanceRequest.objects.create(student=student, category="GRADUATING", title="x")
        log_activity(self.admin, "TEST", "something")

    def test_needs_both_locks(self):
        with self.assertRaises(CommandError):
            run("reset_production_data", ALLOW_DATA_RESET="true", ADMIN_EMAIL="admin@school.edu")  # no flag
        with self.assertRaises(CommandError):
            run("reset_production_data", "--yes-i-am-sure", ALLOW_DATA_RESET="", ADMIN_EMAIL="admin@school.edu")  # no env
        self.assertEqual(User.objects.count(), 3)  # nothing deleted

    def test_keeps_only_the_admin_and_document_types(self):
        types = DocumentType.objects.count()
        run("reset_production_data", "--yes-i-am-sure", ALLOW_DATA_RESET="true", ADMIN_EMAIL="admin@school.edu")
        self.assertEqual(list(User.objects.values_list("email", flat=True)), ["admin@school.edu"])
        self.assertFalse(ClearanceRequest.objects.exists())
        self.assertEqual(DocumentType.objects.count(), types)
        self.assertTrue(User.objects.get().check_password(STRONG))


class DevCommandsRefuseInProductionTests(TestCase):
    def test_demo_commands_refuse_when_debug_is_false(self):
        for name in ("seed_demo", "seed_dev_users", "seed_demo_history", "clear_demo_history"):
            with self.settings(DEBUG=False), self.assertRaises(CommandError, msg=name):
                call_command(name, stdout=StringIO())
        self.assertFalse(User.objects.filter(email__endswith="@cleartrack.test").exists())


class LiveDatabaseGuardTests(TestCase):
    def test_demo_commands_refuse_on_the_live_database(self):
        for name in ("seed_demo", "seed_dev_users", "seed_demo_history", "clear_demo_history"):
            with self.settings(DEBUG=True, USE_REMOTE_DB=True), self.assertRaises(CommandError, msg=name):
                call_command(name, stdout=StringIO())
