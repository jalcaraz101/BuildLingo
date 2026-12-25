import logging

from django.conf import settings
from django.core.cache import cache
from django.db import connection
from django.http import FileResponse, HttpResponse, JsonResponse
from drf_spectacular.utils import extend_schema
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import SiteConfiguration
from .serializers import SiteSerializer

logger = logging.getLogger(__name__)


def liveness(request):
    """The process is up. Deliberately checks no dependencies."""
    return JsonResponse({"status": "ok"})


def readiness(request):
    """Fails only when PostgreSQL is down; the app degrades but still works without Redis."""
    checks = {"database": "ok", "cache": "ok"}
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
    except Exception:
        logger.exception("database health check failed")
        checks["database"] = "unavailable"
    try:
        if hasattr(cache, "ping"):
            cache.ping()
    except Exception:
        logger.exception("cache health check failed")
        checks["cache"] = "degraded"
    healthy = checks["database"] == "ok"
    return JsonResponse(
        {"status": "ok" if healthy else "unavailable", "checks": checks},
        status=200 if healthy else 503,
    )


def spa(request):
    index = settings.FRONTEND_DIST / "index.html"
    if not index.is_file():
        return HttpResponse("The frontend build was not found. Run the Vite dev server.", status=404)
    response = FileResponse(index.open("rb"), content_type="text/html; charset=utf-8")
    response["Cache-Control"] = "no-cache"
    return response


class SiteView(APIView):
    """Public site configuration used to render the shell."""

    permission_classes = [AllowAny]

    @extend_schema(responses=SiteSerializer)
    def get(self, request):
        return Response(SiteSerializer(SiteConfiguration.load()).data)
