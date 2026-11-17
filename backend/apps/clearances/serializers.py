import re

from rest_framework import serializers

from apps.accounts.models import StudentCategory

from . import options
from .models import (
    ChecklistTemplate,
    ChecklistTemplateItem,
    ClearanceRequest,
    RequestItem,
    RequestType,
    StatusHistory,
)

SCHOOL_YEAR = re.compile(r"^(\d{4})-(\d{4})$")
MONTH = re.compile(r"^\d{4}-(0[1-9]|1[0-2])$")


# --- Read serializers -----------------------------------------------------------


class TemplateItemSerializer(serializers.ModelSerializer):
    item_type_label = serializers.CharField(source="get_item_type_display", read_only=True)

    class Meta:
        model = ChecklistTemplateItem
        fields = ("id", "label", "item_type", "item_type_label", "issued_by", "help_text", "required", "is_placeholder")


class TemplateSerializer(serializers.ModelSerializer):
    items = TemplateItemSerializer(many=True, read_only=True)
    request_type_label = serializers.CharField(source="get_request_type_display", read_only=True)
    category_label = serializers.CharField(source="get_category_display", read_only=True)

    class Meta:
        model = ChecklistTemplate
        fields = ("id", "name", "description", "request_type", "request_type_label", "category", "category_label", "items")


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


def _document_labels(codes):
    lookup = {d["code"]: d["label"] for d in options.DOCUMENTS}
    return [lookup.get(code, code) for code in codes or []]


class RequestListSerializer(serializers.ModelSerializer):
    reference = serializers.CharField(read_only=True)
    request_type_label = serializers.CharField(source="get_request_type_display", read_only=True)
    category_label = serializers.CharField(source="get_category_display", read_only=True)
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    student = StudentMiniSerializer(read_only=True)
    items_total = serializers.IntegerField(read_only=True)
    items_done = serializers.IntegerField(read_only=True)
    required_total = serializers.IntegerField(read_only=True)
    required_done = serializers.IntegerField(read_only=True)
    document_labels = serializers.SerializerMethodField()

    class Meta:
        model = ClearanceRequest
        fields = (
            "id", "reference", "request_type", "request_type_label", "category", "category_label", "status",
            "status_label", "student", "documents", "document_labels", "purpose", "claim_date", "decision_reason",
            "created_at", "updated_at", "received_at", "decided_at", "ready_at", "closed_at",
            "items_total", "items_done", "required_total", "required_done",
        )

    def get_document_labels(self, obj):
        return _document_labels(obj.documents)


class RequestDetailSerializer(RequestListSerializer):
    items = RequestItemSerializer(many=True, read_only=True)
    history = serializers.SerializerMethodField()
    purpose_label = serializers.SerializerMethodField()
    copy_type_label = serializers.SerializerMethodField()

    class Meta(RequestListSerializer.Meta):
        fields = RequestListSerializer.Meta.fields + (
            "copy_type", "copy_type_label", "purpose_label", "purpose_other", "receiving_school",
            "first_time_job_seeker", "details", "student_note", "or_number", "amount", "items", "history",
        )

    def get_history(self, obj):
        return HistorySerializer(obj.history.select_related("actor"), many=True, context=self.context).data

    def get_purpose_label(self, obj):
        return next((p["label"] for p in options.PURPOSES if p["code"] == obj.purpose), obj.purpose)

    def get_copy_type_label(self, obj):
        return next((c["label"] for c in options.COPY_TYPES if c["code"] == obj.copy_type), obj.copy_type)


# --- Write serializers ----------------------------------------------------------


class SubjectSerializer(serializers.Serializer):
    code = serializers.CharField(max_length=20)
    title = serializers.CharField(max_length=120, required=False, allow_blank=True)
    units = serializers.DecimalField(max_digits=4, decimal_places=1, min_value=0, max_value=12)
    instructor = serializers.CharField(max_length=120)


class GraduationDetailsSerializer(serializers.Serializer):
    semester = serializers.ChoiceField(choices=sorted(options.SEMESTER_CODES))
    school_year = serializers.CharField(max_length=9)
    date_of_admission = serializers.CharField(max_length=7, help_text="YYYY-MM")
    thesis_title = serializers.CharField(max_length=255, required=False, allow_blank=True)
    with_honors = serializers.BooleanField(default=False)
    contact_number = serializers.CharField(max_length=20)
    address = serializers.CharField(max_length=255)
    subjects = SubjectSerializer(many=True)

    def validate_school_year(self, value):
        match = SCHOOL_YEAR.match(value.strip())
        if not match or int(match.group(2)) != int(match.group(1)) + 1:
            raise serializers.ValidationError("Use the format 2026-2027.")
        return value.strip()

    def validate_date_of_admission(self, value):
        if not MONTH.match(value.strip()):
            raise serializers.ValidationError("Choose the month and year you were admitted.")
        return value.strip()

    def validate_contact_number(self, value):
        digits = re.sub(r"\D", "", value)
        if len(digits) < 7 or len(digits) > 13:
            raise serializers.ValidationError("Enter a valid contact number, e.g. 0917 123 4567.")
        return value.strip()

    def validate_subjects(self, value):
        if not value:
            raise serializers.ValidationError("Add at least one subject you are enrolled in this semester.")
        if len(value) > 15:
            raise serializers.ValidationError("Add at most 15 subjects.")
        return [{**s, "units": float(s["units"])} for s in value]


class RequestCreateSerializer(serializers.Serializer):
    request_type = serializers.ChoiceField(choices=RequestType.choices)
    # Optional: GRADUATING or TRANSFERRING. Empty = the roster default.
    category = serializers.ChoiceField(choices=StudentCategory.choices, required=False, allow_blank=True, default="")
    documents = serializers.ListField(child=serializers.CharField(), required=False, default=list)
    copy_type = serializers.CharField(required=False, allow_blank=True, default="")
    purpose = serializers.CharField(required=False, allow_blank=True, default="")
    purpose_other = serializers.CharField(required=False, allow_blank=True, default="", max_length=160)
    receiving_school = serializers.CharField(required=False, allow_blank=True, default="", max_length=200)
    first_time_job_seeker = serializers.BooleanField(required=False, default=False)
    details = serializers.DictField(required=False, default=dict)
    student_note = serializers.CharField(required=False, allow_blank=True, default="", max_length=1000)

    def validate(self, attrs):
        if attrs["request_type"] == RequestType.DOCUMENT_REQUEST:
            return self._validate_document_request(attrs)
        return self._validate_graduation(attrs)

    def _validate_document_request(self, attrs):
        errors = {}
        docs = list(dict.fromkeys(attrs["documents"]))  # de-duplicate, keep order
        if not docs:
            errors["documents"] = "Choose at least one document."
        elif any(d not in options.DOCUMENT_CODES for d in docs):
            errors["documents"] = "One of the chosen documents isn't available."
        if attrs["copy_type"] not in options.COPY_CODES:
            errors["copy_type"] = "Choose Original or Authenticated copy."
        purpose = next((p for p in options.PURPOSES if p["code"] == attrs["purpose"]), None)
        if purpose is None:
            errors["purpose"] = "Choose the purpose of your request."
        else:
            if purpose.get("needs_school") and not attrs["receiving_school"].strip():
                errors["receiving_school"] = "Enter the name of the receiving school."
            if purpose.get("needs_other") and not attrs["purpose_other"].strip():
                errors["purpose_other"] = "Tell us the purpose."
        if errors:
            raise serializers.ValidationError(errors)
        attrs["documents"] = docs
        attrs["details"] = {}
        return attrs

    def _validate_graduation(self, attrs):
        details = GraduationDetailsSerializer(data=attrs["details"])
        if not details.is_valid():
            raise serializers.ValidationError({"details": details.errors})
        attrs["details"] = details.validated_data
        for key in ("documents", "copy_type", "purpose", "purpose_other", "receiving_school"):
            attrs[key] = [] if key == "documents" else ""
        attrs["first_time_job_seeker"] = False
        return attrs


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
