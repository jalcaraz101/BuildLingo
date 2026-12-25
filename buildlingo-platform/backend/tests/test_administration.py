import io

import pytest
from django.core import mail
from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image

from apps.accounts.models import User
from apps.classroom.models import RosterEntry
from apps.content.models import Term
from apps.core.models import AuditLog, PageBlock

from .conftest import client_for

BASE = "/api/v1/admin"


@pytest.mark.parametrize(
    "path",
    [
        "overview/", "users/", "roster/", "terms/", "terms/1/", "blocks/", "site/", "audit/",
        "export/vocabulary.csv", "export/artwork.csv",
    ],
)  # fmt: skip
def test_only_admins_reach_admin_endpoints(guest, as_student, as_instructor, as_admin, path):
    url = f"{BASE}/{path}"
    statuses = [client.get(url).status_code for client in (guest, as_student, as_instructor, as_admin)]
    assert statuses == [401, 403, 403, 200]


def test_create_user_sends_invitation(as_admin, django_capture_on_commit_callbacks):
    body = {"email": "t@example.com", "first_name": "T", "last_name": "Teacher", "role": "instructor"}
    with django_capture_on_commit_callbacks(execute=True):
        response = as_admin.post(f"{BASE}/users/", body, format="json")
    assert response.status_code == 201
    assert "password" not in response.data
    assert "/reset-password/" in mail.outbox[0].body


def test_admin_cannot_lock_themselves_out(as_admin, admin):
    url = f"{BASE}/users/{admin.pk}/"
    assert as_admin.patch(url, {"role": "student"}, format="json").status_code == 400
    assert as_admin.patch(url, {"is_active": False}, format="json").status_code == 400
    assert as_admin.delete(url).status_code == 400


def test_role_change_drops_roster_links(as_admin, instructor, student):
    as_admin.patch(f"{BASE}/users/{instructor.pk}/", {"role": "student"}, format="json")
    assert not RosterEntry.objects.exists()
    entry = AuditLog.objects.get(action="user.updated")
    assert entry.metadata["changes"] == {"role": ["instructor", "student"]}


def test_delete_requires_disabling_first(as_admin, student):
    url = f"{BASE}/users/{student.pk}/"
    assert as_admin.delete(url).status_code == 400
    as_admin.patch(url, {"is_active": False}, format="json")
    assert as_admin.delete(url).status_code == 204
    assert not User.objects.filter(pk=student.pk).exists()


def test_roster_assignment(as_admin, instructor, student, other_student):
    body = {"instructor": instructor.pk, "students": [student.pk, other_student.pk]}
    assert as_admin.post(f"{BASE}/roster/", body, format="json").status_code == 204
    rows = as_admin.get(f"{BASE}/roster/", {"instructor": instructor.pk}).data
    assert rows["count"] == 2
    swapped = {"instructor": student.pk, "students": [other_student.pk]}
    assert as_admin.post(f"{BASE}/roster/", swapped, format="json").status_code == 400
    assert as_admin.delete(f"{BASE}/roster/{rows['results'][0]['id']}/").status_code == 204


def test_edit_and_reset_card(as_admin):
    url = f"{BASE}/terms/1/"
    body = {"en": "Steel stud", "trade": "drywall", "words": {"es": "Perfil"}}
    data = as_admin.patch(url, body, format="json").data
    assert (data["en"], data["trade"], data["words"]["es"]) == ("Steel stud", "drywall", "Perfil")
    assert set(Term.objects.get(pk=1).trades.values_list("slug", flat=True)) == {"drywall"}
    assert as_admin.patch(url, {"words": {"es": " "}}, format="json").status_code == 400
    assert as_admin.patch(url, {"words": {"xx": "a"}}, format="json").status_code == 400
    restored = as_admin.post(f"{url}reset/").data
    assert (restored["en"], restored["trade"]) == ("Metal stud", "framing")


def test_image_upload_is_validated_and_reencoded(as_admin, settings, tmp_path):
    settings.MEDIA_ROOT = tmp_path
    url = f"{BASE}/terms/1/image/"
    fake = SimpleUploadedFile("x.png", b"<script>alert(1)</script>", "image/png")
    assert as_admin.put(url, {"image": fake}, format="multipart").status_code == 400
    buffer = io.BytesIO()
    Image.new("RGB", (20, 20), "red").save(buffer, "PNG")
    real = SimpleUploadedFile("x.png", buffer.getvalue(), "image/png")
    data = as_admin.put(url, {"image": real}, format="multipart").data
    assert data["has_custom_image"]
    assert data["image_url"].endswith(".webp")
    assert as_admin.delete(url).data["image_url"].startswith("/art/")


@pytest.mark.parametrize(
    ("kind", "content", "ok"),
    [
        ("text", {"text": "Hello"}, True),
        ("text", {}, False),
        ("button", {"label": "Go", "url": "javascript:alert(1)"}, False),
        ("button", {"label": "Mail", "url": "mailto:a@example.com"}, True),
        ("image", {"url": "//evil.example/x.png"}, False),
        ("video", {"url": "https://youtu.be/dQw4w9WgXcQ"}, True),
        ("video", {"url": "https://youtube.com/watch?v=bad"}, False),
        ("contact", {"email": "nope"}, False),
        ("columns", {"left": "a", "right": "b"}, True),
        ("divider", {}, True),
    ],
)
def test_block_validation(as_admin, kind, content, ok):
    body = {"page": "help", "type": kind, "content": content}
    assert as_admin.post(f"{BASE}/blocks/", body, format="json").status_code == (201 if ok else 400)


def test_blocks_reorder_and_appear_publicly(as_admin, guest):
    made = [
        as_admin.post(
            f"{BASE}/blocks/", {"page": "help", "type": "text", "content": {"text": t}}, format="json"
        ).data["id"]
        for t in "ab"
    ]
    as_admin.post(f"{BASE}/blocks/reorder/", made[::-1], format="json")
    shown = [block["content"]["text"] for block in guest.get("/api/v1/site/").data["blocks"]]
    assert shown == ["b", "a"]
    assert PageBlock.objects.count() == 2


def test_site_settings(as_admin, as_student):
    url = f"{BASE}/site/"
    good = {"layout": {"columns": "3"}, "hidden_pages": ["interpreter"], "text_overrides": {"en": {"A": "B"}}}
    assert as_admin.patch(url, good, format="json").status_code == 200
    assert as_admin.patch(url, {"layout": {"columns": "9"}}, format="json").status_code == 400
    assert as_admin.patch(url, {"hidden_pages": ["dictionary"]}, format="json").status_code == 400
    assert as_student.patch(url, good, format="json").status_code == 403


def test_vocabulary_export(as_admin):
    body = as_admin.get(f"{BASE}/export/vocabulary.csv").content.decode("utf-8-sig")
    assert body.splitlines()[0].startswith("Trade,English,Spanish")
    assert "Metallständer" in body


def test_admin_sees_every_student(admin, student, other_student):
    assert client_for(admin).get("/api/v1/classroom/students/").data["count"] == 2
