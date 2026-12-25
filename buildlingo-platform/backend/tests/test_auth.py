import re

import pytest
from django.core import mail
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.core.models import AuditLog, SiteConfiguration

from .conftest import make_user

NEW = {
    "email": "New@Example.com",
    "password": "a-long-passphrase",
    "first_name": "New",
    "last_name": "Person",
}


def test_register_creates_a_signed_in_student(guest):
    response = guest.post("/api/v1/auth/register/", {**NEW, "role": "admin", "is_staff": True}, format="json")
    assert response.status_code == 201
    user = User.objects.get(email="new@example.com")
    assert (user.role, user.is_staff) == ("student", False)
    assert guest.get("/api/v1/auth/me/").data["user"]["email"] == "new@example.com"


@pytest.mark.parametrize("password", ["short", "password123", "1234567890123"])
def test_register_rejects_weak_passwords(guest, password):
    response = guest.post("/api/v1/auth/register/", {**NEW, "password": password}, format="json")
    assert response.status_code == 400
    assert "password" in response.data["fields"]


def test_register_rejects_duplicate_email_in_any_case(guest):
    make_user("new@example.com")
    response = guest.post("/api/v1/auth/register/", NEW, format="json")
    assert "email" in response.data["fields"]


def test_registration_can_be_closed(guest):
    config = SiteConfiguration.load()
    config.registration_open = False
    config.save()
    assert guest.post("/api/v1/auth/register/", NEW, format="json").status_code == 403


def test_login_logout(guest, student):
    credentials = {"email": "STUDENT@example.com", "password": "correct-horse-battery"}
    assert guest.post("/api/v1/auth/login/", credentials, format="json").status_code == 200
    assert guest.get("/api/v1/progress/state/").status_code == 200
    assert guest.post("/api/v1/auth/logout/").status_code == 204
    assert guest.get("/api/v1/progress/state/").status_code == 401


def test_login_failures_look_the_same(guest, student):
    wrong = guest.post("/api/v1/auth/login/", {"email": student.email, "password": "nope"}, format="json")
    missing = guest.post(
        "/api/v1/auth/login/", {"email": "ghost@example.com", "password": "nope"}, format="json"
    )
    assert wrong.status_code == missing.status_code == 400
    assert wrong.data == missing.data


def test_disabled_user_loses_access_immediately(as_student, student):
    assert as_student.get("/api/v1/progress/state/").status_code == 200
    student.is_active = False
    student.save()
    assert as_student.get("/api/v1/progress/state/").status_code == 401


@pytest.mark.parametrize("path", ["login", "register", "password/reset", "password/reset/confirm"])
def test_anonymous_auth_posts_require_csrf(db, path):
    client = APIClient(enforce_csrf_checks=True)
    assert client.post(f"/api/v1/auth/{path}/", {}, format="json").status_code == 403


def test_login_accepts_csrf_token_issued_by_me(student):
    client = APIClient(enforce_csrf_checks=True)
    client.get("/api/v1/auth/me/")
    token = client.cookies["csrftoken"].value
    credentials = {"email": student.email, "password": "correct-horse-battery"}
    response = client.post("/api/v1/auth/login/", credentials, format="json", HTTP_X_CSRFTOKEN=token)
    assert response.status_code == 200


def test_signed_in_writes_require_csrf(student):
    client = APIClient(enforce_csrf_checks=True)
    client.force_login(student)
    assert client.put("/api/v1/progress/favorites/1/").status_code == 403


def test_password_reset_round_trip(guest, student):
    guest.post("/api/v1/auth/password/reset/", {"email": student.email}, format="json")
    uid, token = re.search(r"/reset-password/([^/]+)/(\S+)", mail.outbox[0].body).groups()
    body = {"uid": uid, "token": token, "new_password": "another-long-phrase"}
    assert guest.post("/api/v1/auth/password/reset/confirm/", body, format="json").status_code == 204
    student.refresh_from_db()
    assert student.check_password("another-long-phrase")
    assert guest.post("/api/v1/auth/password/reset/confirm/", body, format="json").status_code == 400


def test_password_reset_does_not_reveal_accounts(guest, db):
    response = guest.post("/api/v1/auth/password/reset/", {"email": "ghost@example.com"}, format="json")
    assert response.status_code == 204
    assert not mail.outbox


def test_password_change_requires_the_current_one_and_ends_other_sessions(as_student, student):
    other = APIClient()
    other.force_login(student)
    url = "/api/v1/auth/password/change/"
    bad = as_student.post(url, {"current_password": "x", "new_password": "a-new-passphrase"}, format="json")
    assert "current_password" in bad.data["fields"]
    good = {"current_password": "correct-horse-battery", "new_password": "a-new-passphrase"}
    assert as_student.post(url, good, format="json").status_code == 204
    assert as_student.get("/api/v1/progress/state/").status_code == 200
    assert other.get("/api/v1/progress/state/").status_code == 401


def test_profile_update_cannot_change_role_or_email(as_student, student):
    body = {"first_name": "Renamed", "role": "admin", "email": "x@example.com", "practice_language": "ht"}
    assert as_student.patch("/api/v1/auth/me/", body, format="json").status_code == 200
    student.refresh_from_db()
    assert (student.first_name, student.practice_language) == ("Renamed", "ht")
    assert (student.role, student.email) == ("student", "student@example.com")


def test_staff_sign_in_is_audited(guest, admin):
    guest.post(
        "/api/v1/auth/login/", {"email": admin.email, "password": "correct-horse-battery"}, format="json"
    )
    assert AuditLog.objects.filter(action="account.signed_in", actor=admin).exists()
