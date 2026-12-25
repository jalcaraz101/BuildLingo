import logging

from django.core.exceptions import PermissionDenied
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError
from django.http import Http404
from rest_framework import exceptions, status
from rest_framework.response import Response
from rest_framework.views import exception_handler, set_rollback

logger = logging.getLogger(__name__)


def api_exception_handler(exc, context):
    """Give every API error the shape {code, detail, fields?}."""
    if isinstance(exc, DjangoValidationError):
        exc = exceptions.ValidationError(exc.messages)
    if isinstance(exc, IntegrityError):
        logger.warning("integrity error", exc_info=exc)
        set_rollback()
        return Response(
            {"code": "conflict", "detail": "That change conflicts with existing data."},
            status=status.HTTP_409_CONFLICT,
        )
    response = exception_handler(exc, context)
    if response is None:
        return None
    if isinstance(exc, exceptions.ValidationError):
        fields = response.data if isinstance(response.data, dict) else {}
        general = response.data if isinstance(response.data, list) else fields.get("non_field_errors")
        detail = " ".join(map(str, general)) if general else "Check the highlighted fields."
        response.data = {"code": "invalid", "detail": detail, "fields": fields}
    else:
        code = getattr(exc, "default_code", "error")
        if isinstance(exc, Http404):
            code = "not_found"
        elif isinstance(exc, PermissionDenied):
            code = "permission_denied"
        response.data = {"code": code, "detail": str(response.data.get("detail", "Request failed."))}
    return response
