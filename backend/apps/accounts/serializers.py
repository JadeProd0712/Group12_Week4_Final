from rest_framework import serializers

from .models import User


class UserSerializer(serializers.ModelSerializer):
    """What the frontend is allowed to know about the logged-in user."""

    full_name = serializers.CharField(read_only=True)
    role_label = serializers.CharField(source="get_role_display", read_only=True)

    class Meta:
        model = User
        fields = ("id", "email", "student_id", "first_name", "last_name", "full_name", "role", "role_label")
        read_only_fields = fields


class LoginSerializer(serializers.Serializer):
    identifier = serializers.CharField()  # Student ID or email
    password = serializers.CharField(trim_whitespace=False)
