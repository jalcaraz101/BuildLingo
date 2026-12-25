from django.core.cache import cache
from django.core.management import call_command

from apps.core.logging import JsonFormatter
from apps.core.throttling import AuthThrottle


def test_health(guest):
    assert guest.get("/api/health/live/").json() == {"status": "ok"}
    assert guest.get("/api/health/ready/").json()["checks"]["database"] == "ok"


def test_responses_carry_security_headers_and_request_id(guest):
    response = guest.get("/api/v1/site/", HTTP_X_REQUEST_ID="abc-12345")
    assert response["X-Request-ID"] == "abc-12345"
    assert "default-src 'self'" in response["Content-Security-Policy"]
    assert response["X-Content-Type-Options"] == "nosniff"
    unsafe = guest.get("/api/v1/site/", HTTP_X_REQUEST_ID="bad id\n")
    assert unsafe["X-Request-ID"] != "bad id\n"


def test_unknown_api_path_is_a_404_not_the_app(guest):
    assert guest.get("/api/v1/nothing/").status_code == 404


def test_auth_endpoints_are_rate_limited(guest, monkeypatch):
    monkeypatch.setattr(AuthThrottle, "THROTTLE_RATES", {"auth": "2/min", "login_account": "100/min"})
    body = {"email": "a@example.com", "password": "x"}
    statuses = [guest.post("/api/v1/auth/login/", body, format="json").status_code for _ in range(3)]
    assert statuses == [400, 400, 429]


def test_redis_outage_degrades_instead_of_failing(guest, student, settings):
    settings.CACHES = {
        "default": {
            "BACKEND": "apps.core.cache.ResilientRedisCache",
            "LOCATION": "redis://127.0.0.1:1/0",
            "OPTIONS": {"socket_connect_timeout": 0.2},
        }
    }
    credentials = {"email": student.email, "password": "correct-horse-battery"}
    assert cache.get("anything") is None
    assert guest.post("/api/v1/auth/login/", credentials, format="json").status_code == 200
    assert guest.get("/api/v1/progress/state/").status_code == 200
    assert guest.get("/api/v1/content/practice/").status_code == 200
    ready = guest.get("/api/health/ready/")
    assert (ready.status_code, ready.json()["checks"]["cache"]) == (200, "degraded")


def test_openapi_schema_has_no_errors(db):
    call_command("spectacular", "--validate", "--fail-on-warn", "--file", "/dev/null")


def test_no_missing_migrations(db):
    call_command("makemigrations", "--check", "--dry-run", verbosity=0)


def test_json_logs_include_context():
    import json
    import logging

    record = logging.LogRecord("x", logging.INFO, "", 0, "hello", None, None)
    record.data = {"status": 200}
    assert json.loads(JsonFormatter().format(record))["status"] == 200


def test_health_checks_accept_a_load_balancer_host(client, db, settings):
    settings.ALLOWED_HOSTS = ["learn.example.org"]
    settings.SECURE_SSL_REDIRECT = True
    for check in ["live", "ready"]:
        assert client.get(f"/api/health/{check}/", HTTP_HOST="10.20.16.7:8000").status_code == 200
    assert client.get("/api/v1/site/", HTTP_HOST="10.20.16.7:8000").status_code == 400


def test_large_json_is_compressed(client, db):
    response = client.get("/api/v1/content/vocabulary/?lang=es", HTTP_ACCEPT_ENCODING="gzip")
    assert response.headers.get("Content-Encoding") == "gzip"
    again = client.get(
        "/api/v1/content/vocabulary/?lang=es",
        HTTP_ACCEPT_ENCODING="gzip",
        HTTP_IF_NONE_MATCH=response["ETag"],
    )
    assert again.status_code == 304
