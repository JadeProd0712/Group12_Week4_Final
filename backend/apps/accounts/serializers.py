from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from .models import ImportBatch, ImportRejectedRow, Role, StudentCategory, User
from .student_id import normalize_student_id, validate_student_id_format


class UserSerializer(serializers.ModelSerializer):
    """What the frontend is allowed to know about the logged-in user."""

    # `category` (GRADUATING / TRANSFERRING) is only the roster default for new requests.
    # It is NOT shown as the person's identity: everyone is simply a "Student".
    full_name = serializers.CharField(read_only=True)
    role_label = serializers.CharField(source="get_role_display", read_only=True)
    avatar_url = serializers.SerializerMethodField()
    has_name = serializers.BooleanField(read_only=True)
    pending_email = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = (
            "id", "email", "student_id", "first_name", "last_name", "full_name", "has_name", "pending_email",
            "must_change_password",
            "role", "role_label", "program", "category", "avatar_url", "date_joined", "last_login",
        )
        read_only_fields = fields

    def get_pending_email(self, user):
        """A student's email change waiting for the confirmation link (or None)."""
        from django.utils import timezone

        from .models import AccountToken

        token = AccountToken.objects.filter(
            user=user, purpose=AccountToken.Purpose.EMAIL, used_at__isnull=True, expires_at__gt=timezone.now()
        ).first()
        return token.new_email if token else None

    def get_avatar_url(self, user):
        return avatar_url(user, self.context.get("request"))


def avatar_url(user, request=None):
    """Full URL of the profile picture (or None). The React app runs on another port, so it must be absolute."""
    if not user.avatar:
        return None
    url = user.avatar.url
    return request.build_absolute_uri(url) if request else url


class LoginSerializer(serializers.Serializer):
    identifier = serializers.CharField()  # Student ID or email
    password = serializers.CharField(trim_whitespace=False)


class StudentIdSerializer(serializers.Serializer):
    student_id = serializers.CharField(max_length=40)


class IdentifierSerializer(serializers.Serializer):
    identifier = serializers.CharField(max_length=254)


class SetPasswordSerializer(serializers.Serializer):
    token = serializers.CharField()
    password = serializers.CharField(trim_whitespace=False, min_length=8)
    confirm_password = serializers.CharField(trim_whitespace=False)

    def validate(self, attrs):
        if attrs["password"] != attrs["confirm_password"]:
            raise serializers.ValidationError({"confirm_password": "Passwords don't match."})
        user = self.context.get("user")
        try:
            validate_password(attrs["password"], user=user)
        except DjangoValidationError as error:
            raise serializers.ValidationError({"password": list(error.messages)}) from error
        return attrs


class ChangePasswordSerializer(serializers.Serializer):
    current_password = serializers.CharField(trim_whitespace=False)
    new_password = serializers.CharField(trim_whitespace=False, min_length=8)
    confirm_password = serializers.CharField(trim_whitespace=False)

    def validate(self, attrs):
        user = self.context["request"].user
        if not user.check_password(attrs["current_password"]):
            raise serializers.ValidationError({"current_password": "Your current password is incorrect."})
        if attrs["new_password"] != attrs["confirm_password"]:
            raise serializers.ValidationError({"confirm_password": "Passwords don't match."})
        try:
            validate_password(attrs["new_password"], user=user)
        except DjangoValidationError as error:
            raise serializers.ValidationError({"new_password": list(error.messages)}) from error
        return attrs


# --- Registrar: student roster ------------------------------------------------


class StudentSerializer(serializers.ModelSerializer):
    """Roster row. The registrar creates/edits students; they have no password until they activate."""

    full_name = serializers.CharField(read_only=True)
    category_label = serializers.CharField(source="get_category_display", read_only=True)
    account_status = serializers.CharField(read_only=True)
    active_requests = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = User
        fields = (
            "id", "student_id", "first_name", "last_name", "full_name", "email", "program",
            "category", "category_label", "account_status", "is_active", "activated_at",
            "date_joined", "last_login", "active_requests",
        )
        read_only_fields = ("id", "is_active", "activated_at", "date_joined", "last_login")
        extra_kwargs = {
            "first_name": {"required": True, "allow_blank": False},
            "last_name": {"required": True, "allow_blank": False},
            "program": {"required": True, "allow_blank": False},
            "category": {"required": True, "allow_blank": False},
            "student_id": {"required": True, "allow_null": False, "allow_blank": False, "validators": []},
            "email": {"validators": []},
        }

    def validate_student_id(self, value):
        value = normalize_student_id(value)
        try:
            validate_student_id_format(value)
        except DjangoValidationError as error:
            raise serializers.ValidationError(error.messages) from error
        clash = User.objects.filter(student_id=value)
        if self.instance:
            clash = clash.exclude(pk=self.instance.pk)
        if clash.exists():
            raise serializers.ValidationError("A student with this Student ID already exists.")
        return value

    def validate_email(self, value):
        value = value.strip().lower()
        clash = User.objects.filter(email__iexact=value)
        if self.instance:
            clash = clash.exclude(pk=self.instance.pk)
        if clash.exists():
            raise serializers.ValidationError("This email is already used by another account.")
        return value

    def validate_category(self, value):
        if value not in StudentCategory.values:
            raise serializers.ValidationError("Choose Graduating or Transferring.")
        return value

    def create(self, validated_data):
        return User.objects.create_user(role=Role.STUDENT, password=None, **validated_data)


class ImportRejectedRowSerializer(serializers.ModelSerializer):
    class Meta:
        model = ImportRejectedRow
        fields = ("row_number", "data", "reasons")


class ImportBatchSerializer(serializers.ModelSerializer):
    uploaded_by_name = serializers.CharField(source="uploaded_by.full_name", read_only=True, default="")

    class Meta:
        model = ImportBatch
        fields = ("id", "file_name", "uploaded_by_name", "created_at", "total_rows", "saved_count", "rejected_count")
