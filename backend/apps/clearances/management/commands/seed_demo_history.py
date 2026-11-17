"""
DEVELOPMENT ONLY: about 120 FAKE requests spread over the last 90 days, so the registrar
dashboard charts have something to show.

    python manage.py seed_demo_history            # add the fake history
    python manage.py seed_demo_history --count 200
    python manage.py clear_demo_history           # remove ALL of it again

Every fake request has is_demo=True and a reference like CT-DEMO-00042, so it can never
be confused with (or mixed into) real requests. It uses the fake demo students only.
Refuses to run when DEBUG is False.
"""

import random
from datetime import timedelta

from django.conf import settings
from django.core.management import call_command
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from apps.accounts.models import Role, User
from apps.clearances.documents import merge_fields, merge_requirements, snapshot_of
from apps.clearances.models import ClearanceRequest, DocumentType, RequestDocument, RequestItem, Status, StatusHistory
from apps.clearances.services import build_items

# rough "popularity" so the bar chart looks realistic (TOR and Good Moral asked most)
DOC_WEIGHTS = {"transcript-of-records": 9, "certification-good-moral": 8, "honorable-dismissal": 6,
               "certification-enrollment": 4, "diploma": 4, "certification-graduation": 3}
PURPOSES = ["Employment", "Transfer", "Further study", "PRC Board Examination"]


class Command(BaseCommand):
    help = "Create ~120 FAKE requests over the last 90 days for the dashboard charts (development only)."

    def add_arguments(self, parser):
        parser.add_argument("--count", type=int, default=120)
        parser.add_argument("--seed", type=int, default=2026, help="Same seed = same fake data every time.")

    @transaction.atomic
    def handle(self, *args, count, seed, **options):
        if not settings.DEBUG:
            raise CommandError("This command only runs when DEBUG=True. Never use it in production.")
        if getattr(settings, "USE_REMOTE_DB", False):
            raise CommandError("Refusing: DATABASE_TYPE=postgres is the LIVE Supabase database. Demo data only goes into SQLite (DATABASE_TYPE=sqlite).")
        call_command("seed_dev_users", verbosity=0)
        rng = random.Random(seed)
        students = list(User.objects.filter(role=Role.STUDENT, student_id__startswith="023A-999"))
        registrar = User.objects.filter(role=Role.REGISTRAR, is_active=True).first()
        doc_types = list(DocumentType.objects.filter(is_active=True, archived_at__isnull=True).prefetch_related("fields", "requirements"))
        snaps = {d.pk: snapshot_of(d) for d in doc_types}
        if not students or not registrar or not doc_types:
            raise CommandError("Run `python manage.py seed_demo` first (needs demo students, a registrar and checklists).")

        now = timezone.now()
        made = 0
        for _ in range(count):
            student = rng.choice(students)
            category = rng.choice(["GRADUATING", "GRADUATING", "TRANSFERRING"])
            allowed = [d for d in doc_types if d.allows(category)]
            grad = next((d for d in allowed if d.slug == "application-for-graduation"), None)
            if grad and rng.random() < 0.25:
                chosen = [grad]
            else:
                pool = [d for d in allowed if d is not grad]
                if not pool:
                    continue
                weights = [DOC_WEIGHTS.get(d.slug, 1) for d in pool]
                chosen = list({d.pk: d for d in rng.choices(pool, weights=weights, k=rng.choice([1, 1, 2, 3]))}.values())

            # weekdays are busier than weekends, mornings busier than evenings
            created = now - timedelta(days=rng.uniform(0, 89), hours=rng.uniform(0, 8))
            while created.weekday() >= 5 and rng.random() < 0.7:
                created -= timedelta(days=1)

            age_days = (now - created).days
            path = self._pick_path(rng, age_days)
            snapshots = [snaps[d.pk] for d in chosen]
            fields = merge_fields(snapshots, category)
            answers = {"purpose": rng.choice(PURPOSES), "year_entered": rng.choice([2021, 2022, 2023])} if grad not in chosen else {}
            req = ClearanceRequest.objects.create(
                student=student, category=category, status=path[-1], is_demo=True,
                title=" + ".join(d.name for d in chosen)[:255], form_snapshot=fields, answers=answers,
                student_note="Demo history (fake data).",
            )
            for d in chosen:
                RequestDocument.objects.create(request=req, document_type=d, name=d.name, snapshot=snaps[d.pk],
                                               copy_option=(d.copy_options or [""])[0], copies=1)
            build_items(req, merge_requirements(snapshots, category))

            # walk through the statuses with realistic gaps (in days)
            stamps = {"created_at": created}
            t = created
            history = [(None, Status.SUBMITTED, created)]
            gaps = {Status.UNDER_REVIEW: (0.3, 4), Status.APPROVED: (0.5, 3), Status.NEEDS_REVISION: (0.5, 2),
                    Status.READY_FOR_CLAIM: (1, 4), Status.CLAIMED: (0.5, 6), Status.REJECTED: (0.2, 3), Status.CANCELLED: (0.1, 2)}
            previous = Status.SUBMITTED
            for status in path[1:]:
                t = min(t + timedelta(days=rng.uniform(*gaps[status])), now - timedelta(minutes=5))
                history.append((previous, status, t))
                previous = status
                field = {Status.UNDER_REVIEW: "received_at", Status.APPROVED: "decided_at", Status.REJECTED: "decided_at",
                         Status.NEEDS_REVISION: "decided_at", Status.READY_FOR_CLAIM: "ready_at"}.get(status)
                if field:
                    stamps[field] = t
                if status in (Status.CLAIMED, Status.REJECTED, Status.CANCELLED):
                    stamps["closed_at"] = t
            if Status.READY_FOR_CLAIM in path:
                stamps["claim_date"] = stamps["ready_at"].date() + timedelta(days=1)
                stamps["amount"] = rng.choice([50, 100, 150])
                stamps["or_number"] = f"DEMO-{rng.randint(10000, 99999)}"
            if path[-1] in (Status.REJECTED, Status.NEEDS_REVISION):
                stamps["decision_reason"] = "Demo: a required signature is missing."
            stamps["updated_at"] = t
            ClearanceRequest.objects.filter(pk=req.pk).update(**stamps)  # update() skips auto_now

            for from_status, to_status, when in history:
                h = StatusHistory.objects.create(request=req, from_status=from_status or "", to_status=to_status,
                                                 actor=student if to_status in (Status.SUBMITTED, Status.CANCELLED) else registrar)
                StatusHistory.objects.filter(pk=h.pk).update(created_at=when)
            if any(s in path for s in (Status.APPROVED, Status.CLAIMED, Status.READY_FOR_CLAIM)):
                RequestItem.objects.filter(request=req).update(is_complete=True, completed_by=registrar, completed_at=stamps.get("decided_at"))
            made += 1

        self.stdout.write(self.style.SUCCESS(
            f"Created {made} FAKE demo requests (CT-DEMO-…). Remove them with: python manage.py clear_demo_history"
        ))

    @staticmethod
    def _pick_path(rng, age_days):
        """Older requests are mostly finished; recent ones are still moving."""
        S = Status
        if age_days > 14:
            options_ = [([S.SUBMITTED, S.UNDER_REVIEW, S.APPROVED, S.READY_FOR_CLAIM, S.CLAIMED], 76),
                        ([S.SUBMITTED, S.UNDER_REVIEW, S.REJECTED], 10), ([S.SUBMITTED, S.CANCELLED], 6),
                        ([S.SUBMITTED, S.UNDER_REVIEW, S.APPROVED, S.READY_FOR_CLAIM], 8)]
        else:
            options_ = [([S.SUBMITTED], 18), ([S.SUBMITTED, S.UNDER_REVIEW], 22), ([S.SUBMITTED, S.UNDER_REVIEW, S.NEEDS_REVISION], 8),
                        ([S.SUBMITTED, S.UNDER_REVIEW, S.APPROVED], 14), ([S.SUBMITTED, S.UNDER_REVIEW, S.APPROVED, S.READY_FOR_CLAIM], 14),
                        ([S.SUBMITTED, S.UNDER_REVIEW, S.APPROVED, S.READY_FOR_CLAIM, S.CLAIMED], 20), ([S.SUBMITTED, S.CANCELLED], 4)]
        paths, weights = zip(*options_)
        return rng.choices(paths, weights=weights, k=1)[0]
