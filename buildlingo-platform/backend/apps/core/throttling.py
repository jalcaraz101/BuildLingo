import hashlib
import logging

from redis.exceptions import RedisError
from rest_framework.throttling import AnonRateThrottle, SimpleRateThrottle, UserRateThrottle

logger = logging.getLogger(__name__)


class ResilientMixin:
    """Let requests through if Redis is unavailable rather than failing the whole API."""

    def allow_request(self, request, view):
        try:
            return super().allow_request(request, view)
        except (RedisError, OSError):
            logger.exception("throttle backend unavailable")
            return True


class ResilientAnonThrottle(ResilientMixin, AnonRateThrottle):
    pass


class ResilientUserThrottle(ResilientMixin, UserRateThrottle):
    pass


class AuthThrottle(ResilientMixin, SimpleRateThrottle):
    """Per-IP limit on sign-in, registration, and password reset."""

    scope = "auth"

    def get_cache_key(self, request, view):
        return self.cache_format % {"scope": self.scope, "ident": self.get_ident(request)}


class TranslateThrottle(AuthThrottle):
    """Per-IP limit, because each translation uses noticeable CPU time."""

    scope = "translate"


class LoginAccountThrottle(ResilientMixin, SimpleRateThrottle):
    """Per-account limit so one address cannot be guessed at from many IPs."""

    scope = "login_account"

    def get_cache_key(self, request, view):
        email = str(request.data.get("email", "")).strip().lower()
        if not email:
            return None
        ident = hashlib.sha256(email.encode()).hexdigest()
        return self.cache_format % {"scope": self.scope, "ident": ident}
