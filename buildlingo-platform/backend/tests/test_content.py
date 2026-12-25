import json
from io import StringIO

import pytest
from django.core.management import call_command

from apps.content.management.commands.import_legacy_content import SEED
from apps.content.models import Term, TermTranslation
from apps.content.services import reset_term, update_term
from apps.content.text import normalize

TERMS = "/api/v1/content/terms/"


def ids(response):
    return [row["id"] for row in response.data["results"]]


def test_every_legacy_card_and_translation_was_migrated(db):
    seed = json.loads(SEED.read_text())
    assert Term.objects.count() == len(seed["terms"]) == 1422
    assert TermTranslation.objects.exclude(word="").exclude(definition="").count() == 1422 * 14


def test_import_never_overwrites_existing_content(db):
    Term.objects.filter(pk=1).update(en="Edited")
    call_command("import_legacy_content", stdout=StringIO(), stderr=StringIO())
    assert Term.objects.get(pk=1).en == "Edited"


@pytest.mark.parametrize(
    ("raw", "expected"),
    [("  Cinta  MÉTRICA", " cinta metrica"), ("don’t — ok", "don't - ok"), ("Łata đo", "lata do")],
)
def test_normalize(raw, expected):
    assert normalize(raw) == expected


@pytest.mark.parametrize("query", ["metal stud", "MONTANTE METALICO", "barrote", "Metallständer", "金属"])
def test_search_matches_any_language_and_ignores_accents(guest, query):
    assert 1 in ids(guest.get(TERMS, {"q": query, "page_size": 100}))


def test_search_treats_wildcards_literally(guest):
    assert guest.get(TERMS, {"q": "%"}).data["count"] < 1422
    assert guest.get(TERMS, {"q": "zz_%zz"}).data["count"] == 0


def test_featured_terms_come_first_without_a_query(guest):
    first = [row["en"] for row in guest.get(TERMS, {"page_size": 8}).data["results"]]
    assert first[:4] == ["Hammer", "Scaffold", "Total station", "Safety harness"]


def test_filters(guest):
    assert guest.get(TERMS, {"trade": "framing"}).data["count"] > 0
    assert guest.get(TERMS, {"type": "jobsite"}).data["count"] == 13
    assert guest.get(TERMS, {"type": "regional"}).data["count"] == 17
    assert 0 < guest.get(TERMS, {"type": "regional-mx"}).data["count"] < 17
    assert guest.get(TERMS, {"type": "bogus"}).status_code == 400
    assert ids(guest.get(TERMS, {"ids": "1,2,x,99999999999999"})) == [1, 2]
    assert guest.get(TERMS, {"ids": ""}).data["count"] == 0


def test_requested_language_is_returned(guest):
    row = guest.get(TERMS, {"q": "metal stud", "lang": "de"}).data["results"][0]
    assert row["word"] == "Metallständer"
    assert guest.get(TERMS, {"lang": "xx"}).status_code == 400


def test_term_list_query_count_is_constant(guest, django_assert_max_num_queries):
    with django_assert_max_num_queries(8):
        guest.get(TERMS, {"page_size": 100})


def test_content_is_publicly_cacheable_and_revalidates(guest):
    first = guest.get("/api/v1/content/vocabulary/", {"lang": "ko"})
    assert len(first.json()) == 1422
    assert "public" in first["Cache-Control"]
    assert "Cookie" not in first.get("Vary", "")
    again = guest.get("/api/v1/content/vocabulary/", {"lang": "ko"}, HTTP_IF_NONE_MATCH=first["ETag"])
    assert again.status_code == 304
    update_term(Term.objects.get(pk=1), {"en": "Steel stud"})
    changed = guest.get("/api/v1/content/vocabulary/", {"lang": "ko"}, HTTP_IF_NONE_MATCH=first["ETag"])
    assert changed.status_code == 200
    assert changed.json()[1]["en"] == "Steel stud"


def test_practice_bundle_counts(guest):
    data = guest.get("/api/v1/content/practice/").json()
    counts = {key: len(value) for key, value in data.items()}
    assert counts == {
        "scenarios": 30, "missions": 7, "lessons": 4, "interview_topics": 7, "mock_prompts": 8,
    }  # fmt: skip
    assert all(sum(item["target"] for item in mission["items"]) == 2 for mission in data["missions"])


def test_glossary_and_meta(guest):
    glossary = guest.get("/api/v1/content/glossary/").json()
    assert "Barrote" in glossary[1]["es"]
    meta = guest.get("/api/v1/content/meta/").json()
    assert (len(meta["languages"]), len(meta["trades"]), meta["term_count"]) == (15, 29, 1422)


def test_edit_updates_search_and_reset_restores(db, guest):
    term = Term.objects.get(pk=1)
    original = term.search_text
    update_term(term, {"en": "Zebra stud", "words": {"es": "Cebra"}})
    assert ids(guest.get(TERMS, {"q": "cebra"})) == [1]
    reset_term(Term.objects.get(pk=1))
    term.refresh_from_db()
    assert (term.en, term.search_text) == ("Metal stud", original)
