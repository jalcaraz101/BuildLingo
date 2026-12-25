import pytest

from apps.content import translation
from apps.core.models import AuditLog

URL = "/api/v1/content/translate/"


@pytest.fixture
def engine(monkeypatch):
    """Tests don't need the large downloaded models."""
    installed = {("en", "es"), ("es", "en"), ("en", "pt")}

    class Fake:
        def __init__(self, *pair):
            self.pair = pair

        def translate(self, text):
            return f"{text} [{'-'.join(self.pair)}]"

    def model(*pair):
        if pair not in installed:
            raise translation.Unavailable
        return Fake(*pair)

    monkeypatch.setattr(translation, "_model", model)


def test_guest_translates_a_sentence_with_detection(guest, engine):
    response = guest.post(URL, {"text": "Can you help me carry this ladder?", "target": "es"}, format="json")
    assert response.status_code == 200
    assert response.data == {"text": "Can you help me carry this ladder? [en-es]", "source": "en"}


def test_other_pairs_go_through_english(guest, engine):
    response = guest.post(URL, {"text": "hola", "source": "es", "target": "pt"}, format="json")
    assert response.data["text"] == "hola [es-en] [en-pt]"


def test_unclear_language_uses_the_hint_or_asks(guest, engine):
    body = {"text": "xq", "target": "en"}
    assert guest.post(URL, body, format="json").status_code == 400
    assert guest.post(URL, {**body, "hint": "es"}, format="json").data["source"] == "es"


def test_missing_model_and_long_text_are_refused(guest, engine):
    missing = guest.post(URL, {"text": "hello", "source": "en", "target": "ht"}, format="json")
    assert missing.status_code == 404
    long = guest.post(URL, {"text": "a" * 1001, "source": "en", "target": "es"}, format="json")
    assert long.status_code == 400


def test_five_clicks_are_off_unless_enabled(guest, admin, settings):
    settings.FIVE_CLICK_ADMIN_EMAIL = ""
    assert guest.post("/api/v1/auth/five-clicks/").status_code == 404
    assert guest.get("/api/v1/admin/overview/").status_code == 401


def test_five_clicks_open_only_an_active_admin(guest, admin, instructor, settings):
    settings.FIVE_CLICK_ADMIN_EMAIL = instructor.email
    assert guest.post("/api/v1/auth/five-clicks/").status_code == 404
    settings.FIVE_CLICK_ADMIN_EMAIL = admin.email
    assert guest.post("/api/v1/auth/five-clicks/").data["user"]["role"] == "admin"
    assert guest.get("/api/v1/admin/overview/").status_code == 200
    assert AuditLog.objects.filter(action="account.opened_with_five_clicks", actor=admin).exists()
