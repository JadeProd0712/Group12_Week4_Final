from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response


@api_view(["GET"])
@permission_classes([AllowAny])  # public: used by the frontend to check the API is up
def health_check(request):
    return Response({"status": "ok"})
