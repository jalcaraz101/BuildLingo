import os

os.environ.setdefault("LOG_FORMAT", "plain")

from .base import *  # noqa: E402, F403

DEBUG = True
WHITENOISE_MAX_AGE = 0
SECRET_KEY = os.environ.get(
    "DJANGO_SECRET_KEY", "development-only-not-a-secret-development-only-not-a-secret"
)
ALLOWED_HOSTS = ["localhost", "127.0.0.1", "[::1]", "testserver", "backend"]
CSRF_TRUSTED_ORIGINS = ["http://localhost:5180", "http://127.0.0.1:5180"]
# To sign in from a phone, set this to http://<this computer's Wi-Fi address>:5180.
CSRF_TRUSTED_ORIGINS += env_list("DJANGO_CSRF_TRUSTED_ORIGINS")  # noqa: F405
EMAIL_BACKEND = "django.core.mail.backends.console.EmailBackend"
CELERY_TASK_ALWAYS_EAGER = env_bool("CELERY_TASK_ALWAYS_EAGER", True)  # noqa: F405
STORAGES["staticfiles"] = {  # noqa: F405
    "BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"
}
FIVE_CLICK_ADMIN_EMAIL = os.environ.get("FIVE_CLICK_ADMIN_EMAIL", "admin@example.com")
