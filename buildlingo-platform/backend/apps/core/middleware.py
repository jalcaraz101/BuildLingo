import logging
import re
import time
import uuid

from django.conf import settings

from .logging import request_id_var
from .views import liveness, readiness

logger = logging.getLogger("buildlingo.request")


class HealthCheckMiddleware:
    """Answer health checks first: load balancers call by IP address, which ALLOWED_HOSTS rejects."""

    views = {"/api/health/live/": liveness, "/api/health/ready/": readiness}

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        view = self.views.get(request.path)
        return view(request) if view else self.get_response(request)


class RequestContextMiddleware:
    """Tag each request with an ID and emit one structured access-log line."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        supplied = request.headers.get("X-Request-ID", "")
        request_id = supplied if re.fullmatch(r"[\w-]{8,64}", supplied) else uuid.uuid4().hex
        token = request_id_var.set(request_id)
        started = time.monotonic()
        try:
            response = self.get_response(request)
            response["X-Request-ID"] = request_id
            if request.path.startswith("/api/"):
                data = {
                    "method": request.method,
                    "path": request.path,
                    "status": response.status_code,
                    "duration_ms": round((time.monotonic() - started) * 1000, 1),
                }
                logger.info("request", extra={"data": data})
            return response
        finally:
            request_id_var.reset(token)


class ContentSecurityPolicyMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)
        response.setdefault("Content-Security-Policy", settings.CONTENT_SECURITY_POLICY)
        response.setdefault("Permissions-Policy", "camera=(), geolocation=(), microphone=(self)")
        return response
