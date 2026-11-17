"""
GET   /api/site/                    public: office contacts + default claim instructions
PATCH /api/registrar/site-settings/ registrar only: edit them (logged in the activity log)
"""

from rest_framework import serializers
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.activity_logs.models import log_activity

from .models import SiteSettings
from .permissions import IsRegistrar

FIELDS = ("office_name", "phone", "email", "address", "hours", "default_claim_instructions")


class SiteSettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = SiteSettings
        fields = (*FIELDS, "updated_at")
        read_only_fields = ("updated_at",)
        extra_kwargs = {f: {"allow_blank": False} for f in FIELDS}

    def validate(self, attrs):
        return {k: v.strip() if isinstance(v, str) else v for k, v in attrs.items()}


class PublicSiteView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request):
        return Response(SiteSettingsSerializer(SiteSettings.load()).data)


class RegistrarSiteSettingsView(APIView):
    permission_classes = [IsAuthenticated, IsRegistrar]

    def get(self, request):
        return Response(SiteSettingsSerializer(SiteSettings.load()).data)

    def patch(self, request):
        obj = SiteSettings.load()
        serializer = SiteSettingsSerializer(obj, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        changed = [f.replace("_", " ") for f, v in serializer.validated_data.items() if getattr(obj, f) != v]
        serializer.save()
        if changed:
            log_activity(request.user, "SETTINGS_UPDATED", f"Updated office settings ({', '.join(changed)})"[:255])
        return Response(serializer.data)
