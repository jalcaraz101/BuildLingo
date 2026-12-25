import pytest

from apps.content.models import Term, TermRedirect, TermTranslation
from apps.progress.models import Answer, DailyActivity, Favorite, LearnerStats, TradeStats

ANSWERS = "/api/v1/progress/answers/"


def word(term_id, language="es"):
    return TermTranslation.objects.get(term_id=term_id, language=language).word


def answer(client, term_id, text, **extra):
    body = {"term_id": term_id, "language": "es", "answer": text, **extra}
    return client.post(ANSWERS, body, format="json")


@pytest.mark.parametrize("path", ["state", "summary", "attempts"])
def test_progress_requires_sign_in(guest, path):
    assert guest.get(f"/api/v1/progress/{path}/").status_code == 401


def test_favorites(as_student, student):
    for _ in range(2):
        assert as_student.put("/api/v1/progress/favorites/1/").status_code == 204
    assert as_student.get("/api/v1/progress/state/").data["saved"] == [1]
    as_student.delete("/api/v1/progress/favorites/1/")
    assert not Favorite.objects.filter(user=student).exists()
    assert as_student.put("/api/v1/progress/favorites/999999/").status_code == 404


def test_server_grades_answers_and_maintains_missed_list(as_student, student):
    wrong = answer(as_student, 1, "Martillo", correct=True)
    assert wrong.data["correct"] is False
    assert wrong.data["correct_answer"] == word(1)
    assert as_student.get("/api/v1/progress/state/").data["missed"] == {"es": [1]}
    assert answer(as_student, 1, word(1)).data["correct"] is True
    assert as_student.get("/api/v1/progress/state/").data["missed"] == {}


def test_rollups_match_raw_answers(as_student, student):
    for term_id, text in [(1, "x"), (1, word(1)), (2, word(2))]:
        answer(as_student, term_id, text)
    raw = Answer.objects.filter(user=student)
    expected = (raw.count(), raw.filter(correct=True).count())
    assert expected == (3, 2)
    stats = LearnerStats.objects.get(user=student)
    daily = DailyActivity.objects.get(user=student)
    trade = TradeStats.objects.get(user=student)
    assert {(row.answers, row.correct) for row in (stats, daily, trade)} == {expected}


def test_lesson_quiz_scores_each_question_once(as_student):
    start = {"lesson": "tools", "language": "es", "count": 2}
    attempt = as_student.post("/api/v1/progress/attempts/", start, format="json").data
    first, second = attempt["question_ids"]
    answer(as_student, first, word(first), attempt_id=attempt["id"])
    # A repeated submission keeps the first result.
    repeat = answer(as_student, first, "wrong", attempt_id=attempt["id"])
    assert (repeat.data["correct"], repeat.data["attempt"]["answered"]) == (True, 1)
    done = answer(as_student, second, "wrong", attempt_id=attempt["id"]).data["attempt"]
    assert (done["score"], done["total"]) == (1, 2)
    assert done["completed_at"]
    lesson = as_student.get("/api/v1/progress/state/").data["lessons"][0]
    assert (lesson["last_score"], lesson["last_total"]) == (1, 2)
    assert as_student.get("/api/v1/progress/attempts/").data["count"] == 1


def test_cannot_answer_in_someone_elses_attempt(as_student, other_student):
    from .conftest import client_for

    start = {"lesson": "tools", "language": "es", "count": 2}
    attempt = as_student.post("/api/v1/progress/attempts/", start, format="json").data
    thief = client_for(other_student)
    term_id = attempt["question_ids"][0]
    assert answer(thief, term_id, word(term_id), attempt_id=attempt["id"]).status_code == 404
    assert thief.get(f"/api/v1/progress/attempts/{attempt['id']}/").status_code == 404


def test_question_must_belong_to_the_attempt(as_student):
    start = {"lesson": "tools", "language": "es", "count": 2}
    attempt = as_student.post("/api/v1/progress/attempts/", start, format="json").data
    assert answer(as_student, 400, "x", attempt_id=attempt["id"]).status_code == 400


def test_attempt_needs_exactly_one_topic(as_student):
    url = "/api/v1/progress/attempts/"
    both = {"lesson": "tools", "trade": "framing", "language": "es"}
    assert as_student.post(url, both, format="json").status_code == 400
    assert as_student.post(url, {"language": "es"}, format="json").status_code == 400


def test_guest_import_merges_and_follows_redirects(as_student, student):
    redirect = TermRedirect.objects.first()
    Favorite.objects.create(user=student, term_id=5)
    body = {
        "saved": [5, redirect.old_id, 999999],
        "missed": {"ht": [1, 2]},
        "mission_review": [84],
    }
    for _ in range(2):
        assert as_student.post("/api/v1/progress/import/", body, format="json").status_code == 204
    state = as_student.get("/api/v1/progress/state/").data
    assert set(state["saved"]) == {5, redirect.term_id}
    assert sorted(state["missed"]["ht"]) == [1, 2]
    assert state["mission_review"] == [84]


def test_mission_review_and_completion(as_student):
    review = "/api/v1/progress/mission-review/"
    as_student.post(review, {"term_ids": [1, 2]}, format="json")
    as_student.delete(f"{review}1/")
    assert as_student.get("/api/v1/progress/state/").data["mission_review"] == [2]
    mission = as_student.get("/api/v1/content/practice/").json()["missions"][0]["id"]
    as_student.post(f"/api/v1/progress/missions/{mission}/complete/")
    assert as_student.get("/api/v1/progress/summary/").data["missions_completed"] == 1


def test_lesson_position_and_resume(as_student):
    assert (
        as_student.put("/api/v1/progress/lessons/tools/es/", {"card": 84}, format="json").status_code == 204
    )
    resume = {"view": "apprentice", "language": "es", "lesson": "tools"}
    as_student.put("/api/v1/progress/resume/", resume, format="json")
    state = as_student.get("/api/v1/progress/state/").data
    assert state["lessons"][0]["card"] == 84
    assert state["resume"] == resume


def test_untranslated_term_cannot_be_quizzed(as_student):
    TermTranslation.objects.filter(term_id=1, language="es").update(word="")
    assert answer(as_student, 1, "x").status_code == 400
    assert Term.objects.filter(pk=1).exists()
