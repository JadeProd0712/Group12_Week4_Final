"""
Registrar analytics: GET /api/registrar/analytics/?range=7d|30d|90d

Everything is counted by the DATABASE (COUNT, AVG, GROUP BY), never by loading every
request into Python. Days start and end at midnight Manila time (settings.TIME_ZONE).

Returned blocks:
  kpis           totals for the range + the same numbers for the previous range of equal length
  series         one row per day: submitted, claimed (days with nothing are filled with 0)
  status         how many requests are in each status RIGHT NOW
  by_document    which documents are asked for most (top 6 + "Other")
  by_program     which courses (student's program) send the most requests (top 8 + "Other")
  by_weekday     submissions per weekday (Mon..Sun)
  turnaround     average days per stage, and which stage is slowest
  by_category    Graduating vs Transferring
"""

from datetime import datetime, timedelta

from django.core.cache import cache
from django.db.models import Avg, Count, Q, DurationField, ExpressionWrapper, F
from django.db.models.functions import ExtractIsoWeekDay, TruncDate
from django.utils import timezone

from .models import ACTIVE_STATUSES, ClearanceRequest, RequestDocument, Status

RANGES = {"7d": 7, "30d": 30, "90d": 90}
TOP_PROGRAMS = 8
NO_PROGRAM = "No course on file"
CACHE_SECONDS = 30
WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]


def _window(days, offset=0):
    """[start, end) for the last `days` days ending today (Manila time), shifted back `offset` windows."""
    today = timezone.localdate()
    end_day = today + timedelta(days=1) - timedelta(days=days * offset)
    start_day = end_day - timedelta(days=days)
    tz = timezone.get_current_timezone()
    def to_dt(d):
        return timezone.make_aware(datetime(d.year, d.month, d.day), tz)

    return start_day, to_dt(start_day), to_dt(end_day)


MIN_SAMPLES = 3  # fewer finished requests than this = "not enough data yet" (an average of 1 is misleading)


def _avg_days(qs, start_field, end_field, with_count=False):
    """Average (end - start) in days, computed in SQL. None when there is nothing to average."""
    duration = ExpressionWrapper(F(end_field) - F(start_field), output_field=DurationField())
    agg = qs.filter(**{f"{start_field}__isnull": False, f"{end_field}__isnull": False}).aggregate(v=Avg(duration), n=Count("id"))
    value = round(agg["v"].total_seconds() / 86400, 1) if agg["v"] is not None else None
    return (value, agg["n"]) if with_count else value


def _kpis(start, end):
    created = ClearanceRequest.objects.filter(created_at__gte=start, created_at__lt=end)
    claimed = ClearanceRequest.objects.filter(status=Status.CLAIMED, closed_at__gte=start, closed_at__lt=end)
    return {
        "submitted": created.count(),
        "claimed": claimed.count(),
        "rejected": ClearanceRequest.objects.filter(status=Status.REJECTED, closed_at__gte=start, closed_at__lt=end).count(),
        "avg_turnaround_days": _avg_days(claimed, "created_at", "closed_at"),
    }


def _change(current, previous):
    """Percent change, or None when it can't be computed (no previous data)."""
    if current is None or previous in (None, 0):
        return None
    return round((current - previous) / previous * 100)


def _by_program(in_range):
    """
    Requests per course in the range, most first. The course is the student's `program`
    (from the roster import). One GROUP BY query: total + how many were Graduating/Transferring.
    Students without a course are grouped as "No course on file"; after the top 8 the rest
    are added up as "Other" so the chart stays readable.
    """
    rows = list(
        in_range.values("student__program")
        .annotate(
            n=Count("id"),
            grad=Count("id", filter=Q(category="GRADUATING")),
            trans=Count("id", filter=Q(category="TRANSFERRING")),
        )
        .order_by("-n", "student__program")
    )
    # The same course typed with different spaces/case (e.g. "bs it" vs "BS IT ") is one course.
    # The label shown is the spelling used by the most requests (ties: the one typed cleanly).
    merged, best = {}, {}
    for r in rows:
        raw = r["student__program"] or ""
        name = " ".join(raw.split())
        key = name.casefold()
        if key not in merged:
            merged[key] = {"label": name or NO_PROGRAM, "count": 0, "graduating": 0, "transferring": 0}
        rank = (r["n"], raw == name)
        if name and rank > best.get(key, (0, False)):
            best[key] = rank
            merged[key]["label"] = name
        merged[key]["count"] += r["n"]
        merged[key]["graduating"] += r["grad"]
        merged[key]["transferring"] += r["trans"]
    ranked = sorted(merged.values(), key=lambda r: (-r["count"], r["label"]))
    top, rest = ranked[:TOP_PROGRAMS], ranked[TOP_PROGRAMS:]
    if rest:
        top.append({
            "label": "Other",
            "count": sum(r["count"] for r in rest),
            "graduating": sum(r["graduating"] for r in rest),
            "transferring": sum(r["transferring"] for r in rest),
        })
    return top


def build_analytics(range_key):
    days = RANGES[range_key]
    start_day, start, end = _window(days)
    _, prev_start, prev_end = _window(days, offset=1)
    in_range = ClearanceRequest.objects.filter(created_at__gte=start, created_at__lt=end)
    tz = timezone.get_current_timezone()

    # KPIs + previous period
    now, before = _kpis(start, end), _kpis(prev_start, prev_end)
    kpis = {
        key: {"value": now[key], "previous": before[key], "change": _change(now[key], before[key])}
        for key in now
    }
    kpis["open_now"] = {"value": ClearanceRequest.objects.filter(status__in=ACTIVE_STATUSES).count(), "previous": None, "change": None}

    # Daily series, zero-filled
    submitted = dict(
        in_range.annotate(day=TruncDate("created_at", tzinfo=tz)).values("day").annotate(n=Count("id")).values_list("day", "n")
    )
    claimed = dict(
        ClearanceRequest.objects.filter(status=Status.CLAIMED, closed_at__gte=start, closed_at__lt=end)
        .annotate(day=TruncDate("closed_at", tzinfo=tz)).values("day").annotate(n=Count("id")).values_list("day", "n")
    )
    series = []
    for i in range(days):
        day = start_day + timedelta(days=i)
        series.append({"date": day.isoformat(), "submitted": submitted.get(day, 0), "claimed": claimed.get(day, 0)})

    # Current status breakdown
    counts = dict(ClearanceRequest.objects.values("status").annotate(n=Count("id")).values_list("status", "n"))
    status = [{"status": code, "label": label, "count": counts.get(code, 0)} for code, label in Status.choices]

    # Documents requested (each document on a request counts once; names come from the snapshot)
    ranked = list(
        RequestDocument.objects.filter(request__in=in_range).values("name").annotate(n=Count("id")).order_by("-n", "name")
        .values_list("name", "n")
    )
    by_document = [{"label": label, "count": n} for label, n in ranked[:6]]
    other = sum(n for _, n in ranked[6:])
    if other:
        by_document.append({"label": "Other", "count": other})

    by_program = _by_program(in_range)

    # Weekday (ISO: 1 = Monday)
    weekday_counts = dict(
        in_range.annotate(wd=ExtractIsoWeekDay("created_at", tzinfo=tz)).values("wd").annotate(n=Count("id")).values_list("wd", "n")
    )
    by_weekday = [{"day": name, "count": weekday_counts.get(i + 1, 0)} for i, name in enumerate(WEEKDAYS)]

    # Turnaround per stage (requests that reached each stage within the range)
    reached_approved = in_range.filter(status__in=[Status.APPROVED, Status.READY_FOR_CLAIM, Status.CLAIMED])
    claimed_in_range = in_range.filter(status=Status.CLAIMED)
    stages = []
    for key, label, qs_, start_f, end_f in (
        ("receive", "Submitted → Under Review", in_range, "created_at", "received_at"),
        ("decide", "Under Review → Approved", reached_approved, "received_at", "decided_at"),
        ("release", "Approved → Claimed", claimed_in_range, "decided_at", "closed_at"),
    ):
        stage_days, samples = _avg_days(qs_, start_f, end_f, with_count=True)
        stages.append({"key": key, "label": label, "days": stage_days, "samples": samples, "enough": samples >= MIN_SAMPLES})
    measured = [s for s in stages if s["days"] is not None and s["enough"]]
    slowest = max(measured, key=lambda s: s["days"])["key"] if measured else None
    overall, overall_n = _avg_days(claimed_in_range, "created_at", "closed_at", with_count=True)
    turnaround = {"stages": stages, "slowest": slowest, "overall_days": overall if overall_n >= MIN_SAMPLES else None,
                  "overall_samples": overall_n, "min_samples": MIN_SAMPLES}

    # Category split
    cat = dict(in_range.values("category").annotate(n=Count("id")).values_list("category", "n"))
    by_category = [
        {"category": "GRADUATING", "label": "Graduating", "count": cat.get("GRADUATING", 0)},
        {"category": "TRANSFERRING", "label": "Transferring", "count": cat.get("TRANSFERRING", 0)},
    ]

    return {
        "range": range_key,
        "start": start_day.isoformat(),
        "end": (start_day + timedelta(days=days - 1)).isoformat(),
        "kpis": kpis,
        "series": series,
        "status": status,
        "by_document": by_document,
        "by_program": by_program,
        "by_weekday": by_weekday,
        "turnaround": turnaround,
        "by_category": by_category,
        "has_demo_data": ClearanceRequest.objects.filter(is_demo=True).exists(),
        "generated_at": timezone.now().isoformat(),
    }


def get_analytics(range_key):
    """Cached for 30 seconds so many open dashboards don't hammer the database."""
    key = f"registrar-analytics:{range_key}"
    data = cache.get(key)
    if data is None:
        data = build_analytics(range_key)
        cache.set(key, data, CACHE_SECONDS)
    return data
