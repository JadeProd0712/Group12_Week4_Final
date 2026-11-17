"""
Document types (registrar CRUD) + student file uploads.

  GET/POST          /api/registrar/document-types/?q=&status=active|archived
  GET/PATCH/DELETE  /api/registrar/document-types/<id>/        (PATCH replaces fields/requirements if sent)
  POST              /api/registrar/document-types/<id>/duplicate/ | archive/ | restore/
  POST              /api/registrar/document-types/reorder/       { ids: [3, 1, 2] }

  POST /api/student/uploads/            (multipart "file")  → { id, name, size }  for "file" questions
  GET  /api/student/uploads/<id>/       the owner downloads their own file
  GET  /api/registrar/uploads/<id>/     a registrar opens a student's file

Rules: registrar-only, every change goes to the activity log, a type that was used by any request
can't be deleted (archive it instead), an archived type can't be edited until restored.
"""

from django.core.cache import cache
from django.db import transaction
from django.db.models import Count, Q
from django.http import FileResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from PIL import Image, UnidentifiedImageError
from rest_framework import generics, status
from rest_framework.parsers import MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.activity_logs.models import log_activity
from core.permissions import IsRegistrar, IsStudent

from .models import DocumentFormField, DocumentRequirement, DocumentType, StudentUpload
from .serializers import DocumentTypeSerializer, unique_slug

REGISTRAR = [IsAuthenticated, IsRegistrar]
STUDENT = [IsAuthenticated, IsStudent]


def doc_queryset():
    return DocumentType.objects.annotate(usage_count=Count("request_documents", distinct=True)).prefetch_related(
        "fields", "requirements"
    )


class DocumentTypeListCreateView(generics.ListCreateAPIView):
    permission_classes = REGISTRAR
    serializer_class = DocumentTypeSerializer
    pagination_class = None  # a school has tens of documents, not thousands; the list is reorderable

    def get_queryset(self):
        qs = doc_queryset()
        p = self.request.query_params
        if q := p.get("q", "").strip():
            qs = qs.filter(Q(name__icontains=q) | Q(description__icontains=q))
        state = p.get("status", "active")
        if state == "active":
            qs = qs.filter(archived_at__isnull=True)
        elif state == "archived":
            qs = qs.filter(archived_at__isnull=False)
        return qs.order_by("sort_order", "name")

    def create(self, request, *args, **kwargs):
        # double-tap guard: the same name submitted twice within a few seconds
        lock = f"doctype-create:{request.user.pk}:{str(request.data.get('name', '')).strip().lower()}"
        if not cache.add(lock, 1, timeout=5):
            return Response({"detail": "This document type is already being saved."}, status=409)
        return super().create(request, *args, **kwargs)

    def perform_create(self, serializer):
        doc = serializer.save()
        log_activity(self.request.user, "DOCTYPE_CREATED", f"Created document type “{doc.name}”", doc.name[:160])


class DocumentTypeDetailView(generics.RetrieveUpdateDestroyAPIView):
    permission_classes = REGISTRAR
    serializer_class = DocumentTypeSerializer
    http_method_names = ["get", "patch", "delete"]

    def get_queryset(self):
        return doc_queryset()

    def perform_update(self, serializer):
        doc = serializer.save()
        log_activity(self.request.user, "DOCTYPE_UPDATED", f"Edited document type “{doc.name}” (now version {doc.version})", doc.name[:160])

    def destroy(self, request, *args, **kwargs):
        doc = self.get_object()
        if doc.request_documents.exists():
            return Response(
                {"detail": "This document type was already used by requests, so it can't be deleted. Archive it instead."},
                status=status.HTTP_409_CONFLICT,
            )
        name = doc.name
        doc.delete()
        log_activity(request.user, "DOCTYPE_DELETED", f"Deleted document type “{name}”", name[:160])
        return Response(status=status.HTTP_204_NO_CONTENT)


class DocumentTypeActionView(APIView):
    """POST …/<id>/duplicate/ | archive/ | restore/"""

    permission_classes = REGISTRAR
    action = ""

    @transaction.atomic
    def post(self, request, pk):
        doc = get_object_or_404(DocumentType.objects.select_for_update(), pk=pk)
        if self.action == "archive":
            if doc.archived_at is None:  # already archived → nothing to do (safe double-click)
                doc.archived_at, doc.is_active = timezone.now(), False
                doc.save(update_fields=["archived_at", "is_active", "updated_at"])
                log_activity(request.user, "DOCTYPE_ARCHIVED", f"Archived document type “{doc.name}”", doc.name[:160])
        elif self.action == "restore":
            if doc.archived_at is not None:
                doc.archived_at, doc.is_active = None, True
                doc.save(update_fields=["archived_at", "is_active", "updated_at"])
                log_activity(request.user, "DOCTYPE_RESTORED", f"Restored document type “{doc.name}”", doc.name[:160])
        elif self.action == "duplicate":
            fields, reqs = list(doc.fields.all()), list(doc.requirements.all())
            copy_name = f"{doc.name} (copy)"
            n = 2
            while DocumentType.objects.filter(name__iexact=copy_name).exists():
                copy_name = f"{doc.name} (copy {n})"
                n += 1
            last = DocumentType.objects.order_by("-sort_order").first()
            doc.pk, doc.id = None, None
            doc.name, doc.slug, doc.version = copy_name, unique_slug(copy_name), 1
            doc.archived_at, doc.is_active = None, True
            doc.sort_order = last.sort_order + 10 if last else 0
            doc.save()
            for f in fields:
                f.pk, f.document_type = None, doc
            for r in reqs:
                r.pk, r.document_type = None, doc
            DocumentFormField.objects.bulk_create(fields)
            DocumentRequirement.objects.bulk_create(reqs)
            log_activity(request.user, "DOCTYPE_CREATED", f"Duplicated document type as “{doc.name}”", doc.name[:160])
            return Response(DocumentTypeSerializer(doc_queryset().get(pk=doc.pk)).data, status=201)
        return Response(DocumentTypeSerializer(doc_queryset().get(pk=doc.pk)).data)


class DocumentTypeReorderView(APIView):
    permission_classes = REGISTRAR

    @transaction.atomic
    def post(self, request):
        ids = request.data.get("ids")
        if not isinstance(ids, list) or not all(isinstance(i, int) for i in ids):
            return Response({"ids": ["Send the document type ids in the new order."]}, status=400)
        existing = set(DocumentType.objects.filter(pk__in=ids).values_list("pk", flat=True))
        for position, pk in enumerate(i for i in ids if i in existing):
            DocumentType.objects.filter(pk=pk).update(sort_order=position * 10)
        log_activity(request.user, "DOCTYPE_REORDERED", "Changed the order of document types")
        return Response({"ok": True})


# --- Student uploads (for "file" questions) -------------------------------------------

MAX_UPLOAD = 10 * 1024 * 1024  # hard ceiling; each question can set a lower max_mb
ALLOWED = {"pdf": "application/pdf", "jpg": "image/jpeg", "jpeg": "image/jpeg", "png": "image/png"}


def _real_type(upload, ext):
    """Check the CONTENT, not just the name: a PDF starts with %PDF, a picture must open in Pillow."""
    head = upload.read(5)
    upload.seek(0)
    if ext == "pdf":
        return head.startswith(b"%PDF")
    try:
        Image.open(upload).verify()
        return True
    except (UnidentifiedImageError, OSError, SyntaxError):
        return False
    finally:
        upload.seek(0)


class StudentUploadView(APIView):
    permission_classes = STUDENT
    parser_classes = [MultiPartParser]

    def post(self, request):
        upload = request.FILES.get("file")
        if upload is None:
            return Response({"file": ["Choose a file."]}, status=400)
        ext = upload.name.rsplit(".", 1)[-1].lower() if "." in upload.name else ""
        if ext not in ALLOWED:
            return Response({"file": ["Use a PDF, JPG or PNG file."]}, status=400)
        if upload.size > MAX_UPLOAD:
            return Response({"file": ["The file must be under 10 MB."]}, status=400)
        if not _real_type(upload, ext):
            return Response({"file": ["This file is damaged or isn't really a PDF / image."]}, status=400)
        saved = StudentUpload.objects.create(
            owner=request.user, file=upload, original_name=upload.name[:200], content_type=ALLOWED[ext], size=upload.size,
        )
        return Response({"id": saved.pk, "name": saved.original_name, "size": saved.size}, status=201)


class UploadDownloadView(APIView):
    """Files are private: never served from /media/ directly, only through this permission check."""

    owner_only = True

    def get_permissions(self):
        return [IsAuthenticated(), (IsStudent() if self.owner_only else IsRegistrar())]

    def get(self, request, pk):
        qs = StudentUpload.objects.filter(owner=request.user) if self.owner_only else StudentUpload.objects.all()
        upload = get_object_or_404(qs, pk=pk)
        response = FileResponse(upload.file.open("rb"), content_type=upload.content_type)
        response["Content-Disposition"] = f'inline; filename="{upload.original_name.replace(chr(34), "")}"'
        return response
