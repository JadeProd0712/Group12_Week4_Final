"""
Small "ping" endpoints that prove Django blocks the wrong role.
(Kept as a quick health check per role; the real data lives in apps/clearances.)
"""

from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from core.permissions import IsRegistrar, IsStudent


def make_ping_view(area, role_permission):
    class PingView(APIView):
        permission_classes = [IsAuthenticated, role_permission]

        def get(self, request):
            return Response({"area": area, "message": f"Hello {request.user.full_name}, you can access the {area} area."})

    PingView.__name__ = f"{area.title()}PingView"
    return PingView.as_view()


registrar_ping = make_ping_view("registrar", IsRegistrar)
student_ping = make_ping_view("student", IsStudent)
