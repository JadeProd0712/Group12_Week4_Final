from django.db import transaction
from django.utils.text import slugify
from rest_framework import serializers

from apps.accounts.models import StudentCategory

from . import documents as docs_logic
from .models import (
    AppliesTo,
    ClearanceRequest,
    DocumentFormField,
    DocumentRequirement,
    DocumentType,
    FieldType,
    ItemType,
    RequestDocument,
    RequestItem,
    StatusHistory,
)

# --- Requests (read) ------------------------------------------------------------


class RequestItemSerializer(serializers.ModelSerializer):
    item_type_label = serializers.CharField(source="get_item_type_display", read_only=True)
    completed_by_name = serializers.CharField(source="completed_by.full_name", read_only=True, default="")

    class Meta:
        model = RequestItem
        fields = (
            "id", "label", "item_type", "item_type_label", "issued_by", "help_text", "required", "is_placeholder",
            "is_complete", "value", "note", "completed_by_name", "completed_at",
        )


class HistorySerializer(serializers.ModelSerializer):
    actor_name = serializers.SerializerMethodField()
    to_label = serializers.CharField(source="get_to_status_display", read_only=True)

    class Meta:
        model = StatusHistory
        fields = ("id", "from_status", "to_status", "to_label", "actor_name", "note", "created_at")

    def get_actor_name(self, obj):
        if obj.actor is None:
            return "System"
        return "Registrar's Office" if obj.actor.role == "REGISTRAR" and self.context.get("student_view") else obj.actor.full_name


class StudentMiniSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    student_id = serializers.CharField()
    full_name = serializers.CharField()
    first_name = serializers.CharField()
    last_name = serializers.CharField()
    email = serializers.EmailField()
    program = serializers.CharField()
    category = serializers.CharField()


class RequestDocumentSerializer(serializers.ModelSerializer):
    """One document on a request, from the snapshot (never from the live document type)."""

    icon = serializers.SerializerMethodField()
    version = serializers.SerializerMethodField()
    fee_amount = serializers.SerializerMethodField()
    claim_instructions = serializers.SerializerMethodField()
    copy_choices = serializers.SerializerMethodField()

    class Meta:
        model = RequestDocument
        fields = ("id", "document_type", "name", "copy_option", "copies", "copy_choices", "icon", "version", "fee_amount", "claim_instructions")

    def get_copy_choices(self, obj):
        return obj.copy_lines()  # old requests get a list built from copy_option/copies

    def get_icon(self, obj):
        return obj.snapshot.get("icon", "FileText")

    def get_version(self, obj):
        return obj.snapshot.get("version")

    def get_fee_amount(self, obj):
        return obj.snapshot.get("fee_amount")

    def get_claim_instructions(self, obj):
        return obj.snapshot.get("claim_instructions", "")


class RequestListSerializer(serializers.ModelSerializer):
    reference = serializers.CharField(read_only=True)
    # `request_type_label` kept as an alias of the title so older screens keep working
    request_type_label = serializers.CharField(source="title", read_only=True)
    category_label = serializers.CharField(source="get_category_display", read_only=True)
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    student = StudentMiniSerializer(read_only=True)
    items_total = serializers.IntegerField(read_only=True)
    items_done = serializers.IntegerField(read_only=True)
    required_total = serializers.IntegerField(read_only=True)
    required_done = serializers.IntegerField(read_only=True)
    document_labels = serializers.SerializerMethodField()
    icon = serializers.SerializerMethodField()

    class Meta:
        model = ClearanceRequest
        fields = (
            "id", "reference", "title", "request_type_label", "icon", "category", "category_label", "status",
            "status_label", "student", "document_labels", "claim_date", "decision_reason", "is_demo",
            "created_at", "updated_at", "received_at", "decided_at", "ready_at", "closed_at",
            "items_total", "items_done", "required_total", "required_done",
        )

    def get_document_labels(self, obj):
        return [d.name for d in obj.documents.all()]

    def get_icon(self, obj):
        first = obj.documents.all()[:1]
        return first[0].snapshot.get("icon", "FileText") if first else "FileText"


class RequestDetailSerializer(RequestListSerializer):
    items = RequestItemSerializer(many=True, read_only=True)
    history = serializers.SerializerMethodField()
    documents = RequestDocumentSerializer(many=True, read_only=True)
    answer_rows = serializers.SerializerMethodField()

    class Meta(RequestListSerializer.Meta):
        fields = RequestListSerializer.Meta.fields + (
            "documents", "form_snapshot", "answers", "answer_rows", "student_note", "or_number", "amount", "items", "history",
        )

    def get_history(self, obj):
        return HistorySerializer(obj.history.select_related("actor"), many=True, context=self.context).data

    def get_answer_rows(self, obj):
        """The student's answers in form order, with the labels as they were when submitted."""
        rows = []
        for f in obj.form_snapshot or []:
            value = obj.answers.get(f["key"])
            rows.append({"key": f["key"], "label": f["label"], "field_type": f["field_type"], "value": value})
        return rows


# --- Requests (write) -----------------------------------------------------------


class CopyChoiceSerializer(serializers.Serializer):
    """One copy type of a document, e.g. {"option": "Certified true copy", "copies": 2}."""

    option = serializers.CharField(max_length=60)
    copies = serializers.IntegerField(min_value=1, max_value=50, default=1)


class ChosenDocumentSerializer(serializers.Serializer):
    document_type = serializers.IntegerField()
    # Either ONE copy type (copy_option + copies, the old way) ...
    copy_option = serializers.CharField(required=False, allow_blank=True, default="", max_length=60)
    copies = serializers.IntegerField(required=False, default=1, min_value=1, max_value=50)
    # ... or SEVERAL copy types of the same document (e.g. Original AND Certified true copy).
    copy_choices = CopyChoiceSerializer(many=True, required=False)


class RequestCreateSerializer(serializers.Serializer):
    category = serializers.ChoiceField(choices=StudentCategory.choices, required=False, allow_blank=True, default="")
    documents = ChosenDocumentSerializer(many=True)
    answers = serializers.DictField(required=False, default=dict)
    student_note = serializers.CharField(required=False, allow_blank=True, default="", max_length=1000)


class TransitionSerializer(serializers.Serializer):
    action = serializers.ChoiceField(choices=["receive", "approve", "return", "reject", "ready", "claim"])
    expected_status = serializers.CharField(required=False, allow_blank=True)
    reason = serializers.CharField(required=False, allow_blank=True, max_length=1000, default="")
    claim_date = serializers.DateField(required=False, allow_null=True)
    or_number = serializers.CharField(required=False, allow_blank=True, max_length=40, default="")
    amount = serializers.DecimalField(required=False, allow_null=True, max_digits=10, decimal_places=2, min_value=0)


class ItemUpdateSerializer(serializers.Serializer):
    is_complete = serializers.BooleanField()
    value = serializers.CharField(required=False, allow_blank=True, max_length=120)
    note = serializers.CharField(required=False, allow_blank=True, max_length=255)


# --- Document types (registrar CRUD) --------------------------------------------


class FormFieldSerializer(serializers.ModelSerializer):
    field_type_label = serializers.CharField(source="get_field_type_display", read_only=True)

    class Meta:
        model = DocumentFormField
        fields = ("id", "key", "label", "field_type", "field_type_label", "required", "helper_text", "options",
                  "validation", "applies_to", "order")
        extra_kwargs = {"key": {"validators": []}, "id": {"read_only": True}}

    def validate(self, attrs):
        kind = attrs.get("field_type", FieldType.TEXT)
        options = [str(o).strip() for o in attrs.get("options") or [] if str(o).strip()]
        if kind in (FieldType.SELECT, FieldType.RADIO):
            if len(options) < 2:
                raise serializers.ValidationError({"options": "Add at least 2 choices."})
            if len(set(options)) != len(options):
                raise serializers.ValidationError({"options": "Each choice must be different."})
        attrs["options"] = options if kind in (FieldType.SELECT, FieldType.RADIO) else []
        if not isinstance(attrs.get("validation") or {}, dict):
            raise serializers.ValidationError({"validation": "Invalid rules."})
        return attrs


class RequirementSerializer(serializers.ModelSerializer):
    item_type_label = serializers.CharField(source="get_item_type_display", read_only=True)

    class Meta:
        model = DocumentRequirement
        fields = ("id", "label", "item_type", "item_type_label", "issued_by", "help_text", "required",
                  "is_placeholder", "applies_to", "order")
        extra_kwargs = {"id": {"read_only": True}}


class DocumentTypeSerializer(serializers.ModelSerializer):
    """Registrar editor: the document type WITH its fields and requirements (saved together)."""

    # named form_fields (not "fields") so it can't clash with DRF's own Serializer.fields
    form_fields = FormFieldSerializer(many=True, required=False, source="fields")
    requirements = RequirementSerializer(many=True, required=False)
    usage_count = serializers.IntegerField(read_only=True, default=0)
    can_delete = serializers.SerializerMethodField()
    categories_label = serializers.CharField(source="get_categories_allowed_display", read_only=True)

    class Meta:
        model = DocumentType
        fields = (
            "id", "name", "slug", "description", "icon", "categories_allowed", "categories_label", "fee_amount",
            "requires_or_number", "copy_options", "max_copies", "claim_instructions", "sort_order", "is_active",
            "archived_at", "version", "created_at", "updated_at", "usage_count", "can_delete", "form_fields", "requirements",
        )
        read_only_fields = ("slug", "is_active", "archived_at", "version", "created_at", "updated_at", "sort_order")

    def get_can_delete(self, obj):
        return not getattr(obj, "usage_count", None) and not obj.request_documents.exists()

    def validate_name(self, value):
        value = value.strip()
        clash = DocumentType.objects.filter(name__iexact=value)
        if self.instance:
            clash = clash.exclude(pk=self.instance.pk)
        if clash.exists():
            raise serializers.ValidationError("A document type with this name already exists.")
        return value

    def validate_copy_options(self, value):
        cleaned = [str(v).strip() for v in value or [] if str(v).strip()]
        if len(set(cleaned)) != len(cleaned):
            raise serializers.ValidationError("Each copy option must be different.")
        return cleaned

    def validate_form_fields(self, value):
        keys = [f["key"] for f in value]
        if len(set(keys)) != len(keys):
            raise serializers.ValidationError("Two questions have the same key. Each key must be different.")
        return value

    def validate(self, attrs):
        if self.instance and self.instance.archived_at:
            raise serializers.ValidationError({"detail": "Restore this document type before editing it."})
        return attrs

    @transaction.atomic
    def create(self, validated):
        fields, reqs = validated.pop("fields", []), validated.pop("requirements", [])
        validated["slug"] = unique_slug(validated["name"])
        last = DocumentType.objects.order_by("-sort_order").first()
        validated["sort_order"] = (last.sort_order + 10) if last else 0
        doc = DocumentType.objects.create(**validated)
        self._write_children(doc, fields, reqs)
        return doc

    @transaction.atomic
    def update(self, instance, validated):
        fields, reqs = validated.pop("fields", None), validated.pop("requirements", None)
        for key, value in validated.items():
            setattr(instance, key, value)
        instance.version += 1  # requests already submitted keep their own snapshot
        instance.save()
        if fields is not None:
            instance.fields.all().delete()
        if reqs is not None:
            instance.requirements.all().delete()
        self._write_children(instance, fields or [], reqs or [], only_fields=fields is not None, only_reqs=reqs is not None)
        return instance

    @staticmethod
    def _write_children(doc, fields, reqs, only_fields=True, only_reqs=True):
        if only_fields:
            DocumentFormField.objects.bulk_create(
                DocumentFormField(document_type=doc, **{**f, "order": i}) for i, f in enumerate(fields)
            )
        if only_reqs:
            DocumentRequirement.objects.bulk_create(
                DocumentRequirement(document_type=doc, **{**r, "order": i}) for i, r in enumerate(reqs)
            )


def unique_slug(name):
    base = slugify(name)[:120] or "document"
    slug, n = base, 2
    while DocumentType.objects.filter(slug=slug).exists():
        slug = f"{base}-{n}"
        n += 1
    return slug


class StudentDocumentTypeSerializer(serializers.ModelSerializer):
    """What the New request wizard needs, already filtered for the chosen category (context['category'])."""

    form_fields = serializers.SerializerMethodField()
    requirements = serializers.SerializerMethodField()

    class Meta:
        model = DocumentType
        fields = ("id", "name", "description", "icon", "fee_amount", "copy_options", "max_copies", "claim_instructions",
                  "categories_allowed", "form_fields", "requirements")

    def _cat(self):
        return self.context.get("category") or AppliesTo.BOTH

    def get_form_fields(self, obj):
        snap = docs_logic.snapshot_of(obj)
        cat = self._cat()
        return [f for f in snap["fields"] if cat == AppliesTo.BOTH or docs_logic.applies(f, cat)]

    def get_requirements(self, obj):
        snap = docs_logic.snapshot_of(obj)
        cat = self._cat()
        rows = [r for r in snap["requirements"] if cat == AppliesTo.BOTH or docs_logic.applies(r, cat)]
        labels = dict(ItemType.choices)
        return [{**r, "item_type_label": labels.get(r["item_type"], r["item_type"])} for r in rows]
