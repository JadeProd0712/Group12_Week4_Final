"""
Registrar-only API for the student roster:

    GET/POST   /api/registrar/students/                 list (search, filters) / add one student
    GET/PATCH  /api/registrar/students/<id>/            view / edit
    POST       /api/registrar/students/<id>/disable/    disable login
    POST       /api/registrar/students/<id>/enable/
    POST       /api/registrar/students/<id>/send-link/  (re)send activation or reset link
    GET        /api/registrar/students/summary/         counts for the stat strip
    GET        /api/registrar/students/template.csv     empty CSV template
    POST       /api/registrar/students/import/          CSV upload (?preview=1 checks without saving)
    GET        /api/registrar/imports/                  import history
    GET        /api/registrar/imports/<id>/             one batch + rejected rows
    GET        /api/registrar/imports/<id>/rejected.csv export rejected rows with a "reason" column
"""

from django.db.models import Count, Q
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from rest_framework import generics, status
from rest_framework.parsers import MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.activity_logs.models import log_activity
from apps.clearances.models import ACTIVE_STATUSES
from core.permissions import IsRegistrar

from . import roster_import, tokens
from .models import AccountToken, ImportBatch, Role, User
from .serializers import ImportBatchSerializer, ImportRejectedRowSerializer, StudentSerializer

REGISTRAR = [IsAuthenticated, IsRegistrar]


def students_queryset():
    return User.objects.filter(role=Role.STUDENT).annotate(
        active_requests=Count("clearance_requests", filter=Q(clearance_requests__status__in=ACTIVE_STATUSES))
    )


class StudentListCreateView(generics.ListCreateAPIView):
    permission_classes = REGISTRAR
    serializer_class = StudentSerializer

    def get_queryset(self):
        qs = students_queryset()
        p = self.request.query_params
        if q := p.get("q", "").strip():
            qs = qs.filter(
                Q(student_id__icontains=q) | Q(first_name__icontains=q) | Q(last_name__icontains=q)
                | Q(email__icontains=q) | Q(program__icontains=q)
            )
        if category := p.get("category"):
            qs = qs.filter(category=category)
        if program := p.get("program"):
            qs = qs.filter(program=program)
        account = p.get("account_status")
        if account == "DISABLED":
            qs = qs.filter(is_active=False)
        elif account == "NOT_ACTIVATED":
            qs = qs.filter(is_active=True, password__startswith="!")  # "!" = unusable password
        elif account == "ACTIVE":
            qs = qs.filter(is_active=True).exclude(password__startswith="!")
        ordering = {
            "name": ("last_name", "first_name"), "-name": ("-last_name", "-first_name"),
            "student_id": ("student_id",), "newest": ("-date_joined",), "oldest": ("date_joined",),
        }.get(p.get("ordering", "name"), ("last_name", "first_name"))
        return qs.order_by(*ordering)

    def perform_create(self, serializer):
        student = serializer.save()
        log_activity(self.request.user, "STUDENT_ADDED", f"Added student {student.full_name}", student.student_id)


class StudentDetailView(generics.RetrieveUpdateAPIView):
    permission_classes = REGISTRAR
    serializer_class = StudentSerializer
    http_method_names = ["get", "patch"]

    def get_queryset(self):
        return students_queryset()

    def perform_update(self, serializer):
        student = serializer.save()
        changed = ", ".join(sorted(serializer.validated_data.keys())) or "no fields"
        log_activity(self.request.user, "STUDENT_UPDATED", f"Edited {student.full_name} ({changed})", student.student_id)


class StudentSummaryView(APIView):
    permission_classes = REGISTRAR

    def get(self, request):
        qs = User.objects.filter(role=Role.STUDENT)
        return Response({
            "total": qs.count(),
            "active": qs.filter(is_active=True).exclude(password__startswith="!").count(),
            "not_activated": qs.filter(is_active=True, password__startswith="!").count(),
            "disabled": qs.filter(is_active=False).count(),
            "programs": sorted(p for p in qs.values_list("program", flat=True).distinct() if p),
        })


class StudentToggleView(APIView):
    permission_classes = REGISTRAR
    enable = False

    def post(self, request, pk):
        student = get_object_or_404(User, pk=pk, role=Role.STUDENT)
        if student.is_active == self.enable:  # already in that state → nothing to do (safe double-click)
            return Response(StudentSerializer(students_queryset().get(pk=pk)).data)
        student.is_active = self.enable
        student.save(update_fields=["is_active"])
        if not self.enable:
            tokens.end_all_sessions(student)
        verb = "Enabled" if self.enable else "Disabled"
        log_activity(request.user, f"STUDENT_{verb.upper()}", f"{verb} {student.full_name}'s account", student.student_id)
        return Response(StudentSerializer(students_queryset().get(pk=pk)).data)


class StudentSendLinkView(APIView):
    permission_classes = REGISTRAR

    def post(self, request, pk):
        student = get_object_or_404(User, pk=pk, role=Role.STUDENT)
        if not student.is_active:
            return Response({"detail": "Enable this account before sending a link."}, status=400)
        purpose = AccountToken.Purpose.RESET if student.has_usable_password() else AccountToken.Purpose.ACTIVATE
        try:
            sent = tokens.send_account_link(student, purpose)
        except Exception:  # noqa: BLE001 — the registrar may see the real problem; students never do
            tokens.log.exception("Email service failed (registrar send-link, student id %s)", student.pk)
            return Response({"detail": "The email service didn't accept the message. Check the Brevo settings, then try again."}, status=502)
        if not sent:
            return Response(
                {"detail": "This student already received 3 links in the last hour. Try again later."}, status=429
            )
        kind = "activation" if purpose == AccountToken.Purpose.ACTIVATE else "password reset"
        log_activity(request.user, "LINK_SENT", f"Sent {kind} link to {student.full_name}", student.student_id)
        return Response({"detail": f"We emailed a {kind} link to {tokens.mask_email(student.email)}.", "kind": kind})


class TemplateCsvView(APIView):
    permission_classes = REGISTRAR

    def get(self, request):
        body = roster_import.rows_to_csv([(dict(zip(roster_import.COLUMNS, roster_import.TEMPLATE_EXAMPLE)), [])])
        response = HttpResponse(body, content_type="text/csv; charset=utf-8")
        response["Content-Disposition"] = 'attachment; filename="cleartrack-students-template.csv"'
        return response


class StudentImportView(APIView):
    permission_classes = REGISTRAR
    parser_classes = [MultiPartParser]

    def post(self, request):
        upload = request.FILES.get("file")
        if upload is None:
            return Response({"detail": "Choose a CSV file to upload."}, status=400)
        try:
            file_name, rows = roster_import.read_rows(upload)
        except roster_import.ImportFileError as error:
            return Response({"detail": str(error)}, status=400)

        results = roster_import.validate_rows(rows)
        valid = sum(1 for r in results if not r["reasons"])
        rows_out = [{"row_number": r["row_number"], "data": r["data"], "reasons": r["reasons"]} for r in results]

        if request.query_params.get("preview") in ("1", "true"):
            return Response({
                "file_name": file_name, "total_rows": len(results), "valid_count": valid,
                "rejected_count": len(results) - valid, "rows": rows_out,
            })

        batch = roster_import.save_import(file_name, results, request.user)
        log_activity(
            request.user, "STUDENTS_IMPORTED",
            f"Imported {batch.saved_count} student(s) from {file_name} ({batch.rejected_count} rejected)",
            target_label=file_name[:160],
        )
        return Response(ImportBatchSerializer(batch).data, status=status.HTTP_201_CREATED)


class ImportBatchListView(generics.ListAPIView):
    permission_classes = REGISTRAR
    serializer_class = ImportBatchSerializer

    def get_queryset(self):
        return ImportBatch.objects.select_related("uploaded_by")


class ImportBatchDetailView(APIView):
    permission_classes = REGISTRAR

    def get(self, request, pk):
        batch = get_object_or_404(ImportBatch.objects.select_related("uploaded_by"), pk=pk)
        data = ImportBatchSerializer(batch).data
        data["rejected_rows"] = ImportRejectedRowSerializer(batch.rejected_rows.all(), many=True).data
        return Response(data)


class ImportRejectedCsvView(APIView):
    permission_classes = REGISTRAR

    def get(self, request, pk):
        batch = get_object_or_404(ImportBatch, pk=pk)
        body = roster_import.rows_to_csv(((r.data, r.reasons) for r in batch.rejected_rows.all()), with_reason=True)
        response = HttpResponse(body, content_type="text/csv; charset=utf-8")
        stem = batch.file_name.rsplit(".", 1)[0][:60].replace('"', "")
        response["Content-Disposition"] = f'attachment; filename="{stem}-rejected-rows.csv"'
        return response
