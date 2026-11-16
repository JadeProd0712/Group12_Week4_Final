from django.db.models import Q
from rest_framework import generics, serializers
from rest_framework.permissions import IsAuthenticated

from core.permissions import IsRegistrar

from .models import ActivityLog


class ActivitySerializer(serializers.ModelSerializer):
    actor_name = serializers.SerializerMethodField()
    actor_role = serializers.CharField(source="actor.role", default="", read_only=True)

    class Meta:
        model = ActivityLog
        fields = ("id", "action", "summary", "target_label", "request", "actor_name", "actor_role", "created_at")

    def get_actor_name(self, obj):
        return obj.actor.full_name if obj.actor else "System"


class ActivityListView(generics.ListAPIView):
    """GET /api/registrar/activity/?q=&kind=requests|students|accounts"""

    permission_classes = [IsAuthenticated, IsRegistrar]
    serializer_class = ActivitySerializer

    def get_queryset(self):
        qs = ActivityLog.objects.select_related("actor")
        if q := self.request.query_params.get("q", "").strip():
            qs = qs.filter(Q(summary__icontains=q) | Q(target_label__icontains=q))
        kind = self.request.query_params.get("kind")
        if kind == "requests":
            qs = qs.filter(Q(action__startswith="REQUEST_") | Q(action__startswith="ITEM_"))
        elif kind == "students":
            qs = qs.filter(action__startswith="STUDENT")
        elif kind == "accounts":
            qs = qs.filter(action__in=["ACCOUNT_ACTIVATED", "PASSWORD_RESET", "LINK_SENT"])
        return qs
