import logging

from django.core.cache.backends.redis import RedisCache
from redis.exceptions import RedisError

logger = logging.getLogger(__name__)


class ResilientRedisCache(RedisCache):
    """Treat a Redis outage as a cache miss so sessions and pages fall back to PostgreSQL."""

    def _safely(self, operation, fallback, *args, **kwargs):
        try:
            return operation(*args, **kwargs)
        except (RedisError, OSError):
            logger.warning("cache unavailable", exc_info=True)
            return fallback

    def get(self, key, default=None, version=None):
        return self._safely(super().get, default, key, default, version)

    def set(self, key, value, *args, **kwargs):
        return self._safely(super().set, None, key, value, *args, **kwargs)

    def add(self, key, value, *args, **kwargs):
        # True lets session creation continue; the database still enforces uniqueness.
        return self._safely(super().add, True, key, value, *args, **kwargs)

    def delete(self, key, version=None):
        return self._safely(super().delete, False, key, version)

    def has_key(self, key, version=None):
        return self._safely(super().has_key, False, key, version)

    def ping(self):
        self._cache.get_client(write=True).ping()
