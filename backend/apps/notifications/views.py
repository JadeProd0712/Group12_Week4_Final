from rest_framework import generics, serializers
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Notification


class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = ("id", "title", "message", "kind", "request", "is_read", "created_at")


class NotificationListView(generics.ListAPIView):
    """GET /api/notifications/ — the logged-in user's notifications (newest first). Adds `unread` count."""

    permission_classes = [IsAuthenticated]
    serializer_class = NotificationSerializer

    def get_queryset(self):
        qs = Notification.objects.filter(user=self.request.user)
        if self.request.query_params.get("unread") == "1":
            qs = qs.filter(is_read=False)
        return qs

    def list(self, request, *args, **kwargs):
        response = super().list(request, *args, **kwargs)
        response.data["unread"] = Notification.objects.filter(user=request.user, is_read=False).count()
        return response


class NotificationReadView(APIView):
    """POST /api/notifications/read/  { ids: [...] }  or  { all: true }"""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        qs = Notification.objects.filter(user=request.user, is_read=False)
        if not request.data.get("all"):
            ids = [i for i in request.data.get("ids", []) if isinstance(i, int)]
            qs = qs.filter(id__in=ids)
        updated = qs.update(is_read=True)
        unread = Notification.objects.filter(user=request.user, is_read=False).count()
        return Response({"updated": updated, "unread": unread})
