import csv
import io
from datetime import datetime, time

from django.db.models import Count, Q
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import Role, User
from apps.activity_logs.models import ActivityLog
from core.csv_safe import SafeWriter
from core.permissions import IsRegistrar, IsStudent

from . import services
from .models import (
    ACTIVE_STATUSES,
    FINAL_STATUSES,
    AppliesTo,
    ClearanceRequest,
    DocumentType,
    FieldType,
    ItemType,
    Status,
)
from .serializers import (
    ItemUpdateSerializer,
    RequestCreateSerializer,
    RequestDetailSerializer,
    RequestItemSerializer,
    RequestListSerializer,
    StudentDocumentTypeSerializer,
    TransitionSerializer,
)

STUDENT = [IsAuthenticated, IsStudent]
REGISTRAR = [IsAuthenticated, IsRegistrar]


def with_progress(qs):
    """Adds checklist counts to each request (for progress bars)."""
    return qs.select_related("student").prefetch_related("documents").annotate(
        items_total=Count("items", distinct=True),
        items_done=Count("items", filter=Q(items__is_complete=True), distinct=True),
        required_total=Count("items", filter=Q(items__required=True), distinct=True),
        required_done=Count("items", filter=Q(items__required=True, items__is_complete=True), distinct=True),
    )


def error_response(error):
    body = {"detail": error.message}
    if error.field:
        body = {error.field: [error.message], "detail": error.message}
    if error.details:  # per-question messages, e.g. {"answers": {"purpose": "This field is required."}}
        body[error.field or "answers"] = error.details
    return Response(body, status=error.status_code)


def parse_date(value, end=False):
    try:
        day = datetime.strptime(value, "%Y-%m-%d").date()
    except (TypeError, ValueError):
        return None
    return timezone.make_aware(datetime.combine(day, time.max if end else time.min))


def apply_filters(qs, params):
    """Shared by the registrar queue, history and CSV export."""
    if q := params.get("q", "").strip():
        id_match = Q(pk=int(q.rsplit("-", 1)[-1])) if q.upper().startswith("CT-") and q.rsplit("-", 1)[-1].isdigit() else Q()
        qs = qs.filter(
            Q(student__student_id__icontains=q) | Q(student__first_name__icontains=q)
            | Q(student__last_name__icontains=q) | Q(student__email__icontains=q) | Q(title__icontains=q) | id_match
        )
    if statuses := [s for s in params.get("status", "").split(",") if s in Status.values]:
        qs = qs.filter(status__in=statuses)
    if (doc := params.get("document", "")).isdigit():  # requests that include this document type
        qs = qs.filter(documents__document_type_id=int(doc)).distinct()
    if category := params.get("category"):
        qs = qs.filter(category=category)
    if start := parse_date(params.get("date_from")):
        qs = qs.filter(created_at__gte=start)
    if end := parse_date(params.get("date_to"), end=True):
        qs = qs.filter(created_at__lte=end)
    ordering = {
        "newest": "-created_at", "oldest": "created_at", "updated": "-updated_at", "name": "student__last_name",
    }.get(params.get("ordering", ""), None)
    if ordering:
        qs = qs.order_by(ordering, "-id")
    return qs


# --- Shared ---------------------------------------------------------------------


class OptionsView(APIView):
    """GET /api/options/ — choice lists for forms and filters (document types come from their own endpoints)."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response({
            "statuses": [{"code": c, "label": label} for c, label in Status.choices],
            "field_types": [{"code": c, "label": label} for c, label in FieldType.choices],
            "item_types": [{"code": c, "label": label} for c, label in ItemType.choices],
            "applies_to": [{"code": c, "label": label} for c, label in AppliesTo.choices],
            "document_types": list(DocumentType.objects.values("id", "name", "icon", "is_active")),
        })


class StudentDocumentTypesView(APIView):
    """GET /api/student/document-types/?category=GRADUATING — active documents this student can request."""

    permission_classes = STUDENT

    def get(self, request):
        category = request.query_params.get("category") or request.user.category or AppliesTo.GRADUATING
        if category not in (AppliesTo.GRADUATING, AppliesTo.TRANSFERRING):
            return Response({"category": ["Choose Graduating or Transferring."]}, status=400)
        qs = DocumentType.objects.filter(is_active=True, archived_at__isnull=True, categories_allowed__in=[AppliesTo.BOTH, category])
        qs = qs.prefetch_related("fields", "requirements")
        return Response({"category": category, "results": StudentDocumentTypeSerializer(qs, many=True, context={"category": category}).data})


# --- Student --------------------------------------------------------------------


class StudentRequestListCreateView(generics.ListCreateAPIView):
    permission_classes = STUDENT

    def get_serializer_class(self):
        return RequestCreateSerializer if self.request.method == "POST" else RequestListSerializer

    def get_queryset(self):
        qs = with_progress(ClearanceRequest.objects.filter(student=self.request.user))
        scope = self.request.query_params.get("scope")
        if scope == "active":
            qs = qs.filter(status__in=ACTIVE_STATUSES)
        elif scope == "history":
            qs = qs.filter(status__in=FINAL_STATUSES)
        return apply_filters(qs, self.request.query_params)

    def create(self, request, *args, **kwargs):
        serializer = RequestCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            req = services.create_request(request.user, serializer.validated_data)
        except services.WorkflowError as error:
            return error_response(error)
        req = with_progress(ClearanceRequest.objects.filter(pk=req.pk)).get()
        return Response(RequestDetailSerializer(req, context={"student_view": True}).data, status=201)


class StudentRequestDetailView(APIView):
    permission_classes = STUDENT

    def get(self, request, pk):
        req = get_object_or_404(with_progress(ClearanceRequest.objects.filter(student=request.user)), pk=pk)
        return Response(RequestDetailSerializer(req, context={"student_view": True}).data)


class StudentRequestActionView(APIView):
    """POST /api/student/requests/<id>/cancel/ or /resubmit/"""

    permission_classes = STUDENT
    action_name = ""

    def post(self, request, pk):
        fields = {}
        if self.action_name == "resubmit":
            note = str(request.data.get("student_note", "")).strip()[:1000]
            fields["student_note"] = note
        try:
            services.transition(
                pk, self.action_name, request.user, expected_status=request.data.get("expected_status"),
                fields=fields, owner=request.user,
            )
        except services.WorkflowError as error:
            return error_response(error)
        req = with_progress(ClearanceRequest.objects.filter(pk=pk)).get()
        return Response(RequestDetailSerializer(req, context={"student_view": True}).data)


class StudentSummaryView(APIView):
    """GET /api/student/summary/ — everything the Home screen needs in one call."""

    permission_classes = STUDENT

    def get(self, request):
        mine = ClearanceRequest.objects.filter(student=request.user)
        counts = dict(mine.values_list("status").annotate(n=Count("id")).values_list("status", "n"))
        active = with_progress(mine.filter(status__in=ACTIVE_STATUSES)).order_by("-updated_at")
        context = {"student_view": True}
        return Response({
            "counts": counts,
            "active_count": sum(counts.get(s, 0) for s in ACTIVE_STATUSES),
            "ready_count": counts.get(Status.READY_FOR_CLAIM, 0),
            "history_count": sum(counts.get(s, 0) for s in FINAL_STATUSES),
            "current": RequestDetailSerializer(active.first(), context=context).data if active.exists() else None,
            "active": RequestListSerializer(active[:5], many=True).data,
        })


# --- Registrar ------------------------------------------------------------------


class RegistrarRequestListView(generics.ListAPIView):
    """GET /api/registrar/requests/?scope=active|history&q=&status=A,B&type=&category=&date_from=&date_to=&ordering="""

    permission_classes = REGISTRAR
    serializer_class = RequestListSerializer

    def get_queryset(self):
        qs = with_progress(ClearanceRequest.objects.all())
        scope = self.request.query_params.get("scope", "active")
        if scope == "active":
            qs = qs.filter(status__in=ACTIVE_STATUSES).order_by("created_at")  # oldest first = fair queue
        elif scope == "history":
            qs = qs.filter(status__in=FINAL_STATUSES).order_by("-closed_at", "-id")
        if student_pk := self.request.query_params.get("student"):
            qs = qs.filter(student_id=student_pk)
        return apply_filters(qs, self.request.query_params)


class RegistrarRequestDetailView(APIView):
    permission_classes = REGISTRAR

    def get(self, request, pk):
        req = get_object_or_404(with_progress(ClearanceRequest.objects.all()), pk=pk)
        return Response(RequestDetailSerializer(req).data)


class RegistrarTransitionView(APIView):
    permission_classes = REGISTRAR

    def post(self, request, pk):
        serializer = TransitionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        try:
            services.transition(
                pk, data["action"], request.user, expected_status=data.get("expected_status"),
                reason=data.get("reason", ""),
                fields={k: data.get(k) for k in ("claim_date", "or_number", "amount")},
            )
        except services.WorkflowError as error:
            return error_response(error)
        req = with_progress(ClearanceRequest.objects.filter(pk=pk)).get()
        return Response(RequestDetailSerializer(req).data)


class RegistrarItemView(APIView):
    permission_classes = REGISTRAR

    def patch(self, request, pk, item_pk):
        serializer = ItemUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        try:
            item = services.set_item(pk, item_pk, request.user, data["is_complete"], data.get("value"), data.get("note"))
        except services.WorkflowError as error:
            return error_response(error)
        return Response(RequestItemSerializer(item).data)


class RegistrarDashboardView(APIView):
    permission_classes = REGISTRAR

    def get(self, request):
        all_requests = ClearanceRequest.objects.all()
        counts = dict(all_requests.values_list("status").annotate(n=Count("id")).values_list("status", "n"))
        today = timezone.localdate()
        progress = with_progress(all_requests)
        # Needs attention: new submissions waiting, and reviews where every required item is checked.
        submitted = progress.filter(status=Status.SUBMITTED).order_by("created_at")[:5]
        decide = [
            r for r in progress.filter(status=Status.UNDER_REVIEW).order_by("received_at")
            if r.required_total and r.required_done == r.required_total
        ][:5]
        claims_today = progress.filter(status=Status.READY_FOR_CLAIM, claim_date__lte=today).order_by("claim_date")[:5]
        recent = ActivityLog.objects.select_related("actor")[:8]
        return Response({
            "counts": counts,
            "active_total": sum(counts.get(s, 0) for s in ACTIVE_STATUSES),
            "claimed_this_month": all_requests.filter(
                status=Status.CLAIMED, closed_at__year=today.year, closed_at__month=today.month
            ).count(),
            "students_total": User.objects.filter(role=Role.STUDENT).count(),
            "needs_attention": {
                "to_receive": RequestListSerializer(submitted, many=True).data,
                "to_decide": RequestListSerializer(decide, many=True).data,
                "to_release": RequestListSerializer(claims_today, many=True).data,
            },
            "recent_activity": [
                {
                    "id": a.id, "summary": a.summary, "action": a.action, "target_label": a.target_label,
                    "request_id": a.request_id, "created_at": a.created_at,
                    "actor_name": a.actor.full_name if a.actor else "System",
                }
                for a in recent
            ],
        })


class RegistrarExportView(APIView):
    """GET /api/registrar/requests/export.csv — same filters as the list."""

    permission_classes = REGISTRAR

    def get(self, request):
        qs = with_progress(ClearanceRequest.objects.all())
        scope = request.query_params.get("scope", "history")
        qs = qs.filter(status__in=FINAL_STATUSES if scope == "history" else ACTIVE_STATUSES).order_by("-created_at")
        qs = apply_filters(qs, request.query_params)
        writer = SafeWriter()  # escapes =, +, -, @ so Excel never runs a cell as a formula
        writer.writerow([
            "Reference", "Student ID", "Student name", "Program", "Category", "Documents",
            "Status", "Submitted", "Closed", "Claim date", "OR number", "Amount", "Reason",
        ])
        for r in qs:
            writer.writerow([
                r.reference, r.student.student_id, r.student.full_name, r.student.program, r.get_category_display(),
                "; ".join(f"{d.name} ({d.copy_option}, x{d.copies})" if d.copy_option else d.name for d in r.documents.all()),
                r.get_status_display(), timezone.localtime(r.created_at).strftime("%Y-%m-%d %H:%M"),
                timezone.localtime(r.closed_at).strftime("%Y-%m-%d %H:%M") if r.closed_at else "",
                r.claim_date or "", r.or_number, r.amount if r.amount is not None else "", r.decision_reason,
            ])
        response = HttpResponse(writer.text(), content_type="text/csv; charset=utf-8")
        response["Content-Disposition"] = f'attachment; filename="cleartrack-{scope}-{timezone.localdate()}.csv"'
        return response


class RegistrarSearchView(APIView):
    """GET /api/registrar/search/?q= — quick search (students + their open requests) for the center button."""

    permission_classes = REGISTRAR

    def get(self, request):
        q = request.query_params.get("q", "").strip()
        if len(q) < 2:
            return Response({"students": []})
        students = User.objects.filter(role=Role.STUDENT).filter(
            Q(student_id__icontains=q) | Q(first_name__icontains=q) | Q(last_name__icontains=q) | Q(email__icontains=q)
        ).order_by("last_name")[:8]
        results = []
        for s in students:
            reqs = with_progress(ClearanceRequest.objects.filter(student=s)).order_by("-created_at")[:3]
            results.append({
                "id": s.id, "student_id": s.student_id, "full_name": s.full_name, "program": s.program,
                "category": s.category, "account_status": s.account_status,
                "requests": RequestListSerializer(reqs, many=True).data,
            })
        return Response({"students": results})


class RegistrarAnalyticsView(APIView):
    """GET /api/registrar/analytics/?range=7d|30d|90d  (add &export=csv for a summary download)"""

    permission_classes = REGISTRAR

    def get(self, request):
        from .analytics import RANGES, get_analytics

        range_key = request.query_params.get("range", "30d")
        if range_key not in RANGES:
            return Response({"range": ["Use 7d, 30d or 90d."]}, status=400)
        data = get_analytics(range_key)
        if request.query_params.get("export") != "csv":
            return Response(data)
        w = SafeWriter()
        w.writerow(["ClearTrack summary", f"{data['start']} to {data['end']}"])
        w.writerow([])
        w.writerow(["Measure", "This period", "Previous period", "Change %"])
        for key, label in (("submitted", "Requests submitted"), ("claimed", "Requests claimed"),
                           ("rejected", "Requests rejected"), ("avg_turnaround_days", "Average days to claim")):
            k = data["kpis"][key]
            w.writerow([label, k["value"] if k["value"] is not None else "", k["previous"] if k["previous"] is not None else "",
                        k["change"] if k["change"] is not None else ""])
        w.writerow([])
        w.writerow(["Date", "Submitted", "Claimed"])
        for row in data["series"]:
            w.writerow([row["date"], row["submitted"], row["claimed"]])
        w.writerow([])
        w.writerow(["Document", "Requests"])
        for row in data["by_document"]:
            w.writerow([row["label"], row["count"]])
        w.writerow([])
        w.writerow(["Course", "Requests", "Graduating", "Transferring"])
        for row in data["by_program"]:
            w.writerow([row["label"], row["count"], row["graduating"], row["transferring"]])
        response = HttpResponse(w.text(), content_type="text/csv; charset=utf-8")
        response["Content-Disposition"] = f'attachment; filename="cleartrack-summary-{range_key}-{data["end"]}.csv"'
        return response
