import pytest

from apps.classroom.models import Assignment, AssignmentRecipient, RosterEntry

from .conftest import client_for, make_user
from .test_progress import answer, word

BASE = "/api/v1/classroom"


def assign(client, student_ids, **extra):
    body = {
        "title": "Framing check", "trade": "framing", "language": "es", "question_count": 2,
        "student_ids": student_ids, **extra,
    }  # fmt: skip
    return client.post(f"{BASE}/assignments/", body, format="json")


@pytest.mark.parametrize(
    "path",
    ["students/", "analytics/", "report.csv", "assignments/", "students/{id}/", "students/{id}/history/"],
)
def test_students_cannot_reach_instructor_endpoints(as_student, other_student, path):
    assert as_student.get(f"{BASE}/{path.format(id=other_student.pk)}").status_code == 403


def test_instructor_only_sees_their_roster(as_instructor, student, other_student):
    listed = as_instructor.get(f"{BASE}/students/").data
    assert [row["id"] for row in listed["results"]] == [student.pk]
    assert listed["results"][0]["answers"] == 0  # no activity yet, but still a number
    for path in ["", "history/", "feedback/"]:
        assert as_instructor.get(f"{BASE}/students/{student.pk}/{path}").status_code == 200
        assert as_instructor.get(f"{BASE}/students/{other_student.pk}/{path}").status_code == 404
    report = b"".join(as_instructor.get(f"{BASE}/report.csv").streaming_content).decode()
    assert student.email in report
    assert other_student.email not in report


def test_access_ends_when_removed_from_roster(as_instructor, instructor, student):
    assert assign(as_instructor, [student.pk]).status_code == 201
    RosterEntry.objects.filter(instructor=instructor, student=student).delete()
    assert as_instructor.get(f"{BASE}/students/{student.pk}/").status_code == 404
    pk = Assignment.objects.get().pk
    assert as_instructor.get(f"{BASE}/assignments/{pk}/results/").data["count"] == 0


def test_analytics_excludes_other_students(as_instructor, student, other_student):
    answer(client_for(student), 1, "wrong")
    answer(client_for(other_student), 2, "wrong")
    data = as_instructor.get(f"{BASE}/analytics/").data
    assert (data["students"], data["answers"], data["active_students"]) == (1, 1, 1)
    assert [row["term_id"] for row in data["most_missed"]] == [1]


def test_search_and_activity_filters(as_instructor, instructor, student):
    quiet = make_user("quiet@example.com", first_name="Quiet")
    RosterEntry.objects.create(instructor=instructor, student=quiet)
    answer(client_for(student), 1, word(1))

    def listed(**params):
        return [row["id"] for row in as_instructor.get(f"{BASE}/students/", params).data["results"]]

    assert listed(search="quiet") == [quiet.pk]
    assert listed(activity="active") == [student.pk]
    assert listed(activity="inactive") == [quiet.pk]
    assert listed(ordering="answers") == [student.pk, quiet.pk]


def test_student_list_query_count_is_constant(as_instructor, instructor, django_assert_max_num_queries):
    for n in range(30):
        RosterEntry.objects.create(instructor=instructor, student=make_user(f"s{n}@example.com"))
    with django_assert_max_num_queries(5):
        assert as_instructor.get(f"{BASE}/students/").data["count"] == 31


def test_assignment_lifecycle(as_instructor, as_student, student):
    created = assign(as_instructor, [student.pk])
    assert created.status_code == 201
    mine = as_student.get(f"{BASE}/my/assignments/").data["results"][0]
    assert mine["status"] == "assigned"
    start = f"{BASE}/my/assignments/{mine['id']}/start/"
    attempt = as_student.post(start).data
    assert as_student.post(start).data["id"] == attempt["id"]
    for term_id in attempt["question_ids"]:
        answer(as_student, term_id, word(term_id), attempt_id=attempt["id"])
    result = as_instructor.get(f"{BASE}/assignments/{created.data['id']}/results/").data["results"][0]
    assert (result["status"], result["score"], result["total"]) == ("completed", 2, 2)
    listed = as_instructor.get(f"{BASE}/assignments/").data["results"][0]
    assert (listed["recipient_count"], listed["completed_count"]) == (1, 1)


def test_cannot_assign_to_students_outside_roster(as_instructor, student, other_student):
    response = assign(as_instructor, [student.pk, other_student.pk])
    assert "student_ids" in response.data["fields"]
    assert not Assignment.objects.exists()


def test_cannot_start_someone_elses_assignment(as_instructor, student, other_student):
    assign(as_instructor, [student.pk])
    pk = AssignmentRecipient.objects.get().pk
    assert client_for(other_student).post(f"{BASE}/my/assignments/{pk}/start/").status_code == 404


def test_instructors_cannot_touch_each_others_assignments(as_instructor, student):
    pk = assign(as_instructor, [student.pk]).data["id"]
    rival = client_for(make_user("rival@example.com", "instructor"))
    url = f"{BASE}/assignments/{pk}/"
    assert rival.get(url).status_code == 404
    assert rival.patch(url, {"title": "x"}, format="json").status_code == 404
    assert rival.delete(url).status_code == 404


def test_assignment_edit_cannot_change_questions(as_instructor, student):
    pk = assign(as_instructor, [student.pk]).data["id"]
    body = {"title": "Renamed", "language": "ko", "question_count": 30}
    assert as_instructor.patch(f"{BASE}/assignments/{pk}/", body, format="json").status_code == 200
    saved = Assignment.objects.get(pk=pk)
    assert (saved.title, saved.language, saved.question_count) == ("Renamed", "es", 2)


def test_feedback(as_instructor, as_student, student, other_student, as_admin):
    url = f"{BASE}/students/{student.pk}/feedback/"
    assert as_instructor.post(url, {"body": "Good work"}, format="json").status_code == 201
    denied = f"{BASE}/students/{other_student.pk}/feedback/"
    assert as_instructor.post(denied, {"body": "x"}, format="json").status_code == 404
    assert as_admin.post(url, {"body": "x"}, format="json").status_code == 403
    mine = as_student.get(f"{BASE}/my/feedback/").data["results"]
    assert (mine[0]["body"], mine[0]["read_at"]) == ("Good work", None)
    as_student.post(f"{BASE}/my/feedback/")
    assert as_student.get(f"{BASE}/my/feedback/").data["results"][0]["read_at"]


def test_student_sees_assigned_instructors(as_student, instructor):
    assert [row["id"] for row in as_student.get(f"{BASE}/my/instructors/").data] == [instructor.pk]


def test_report_neutralizes_spreadsheet_formulas(as_instructor, student):
    student.first_name = "=HYPERLINK(1)"
    student.save()
    report = b"".join(as_instructor.get(f"{BASE}/report.csv").streaming_content).decode()
    assert "'=HYPERLINK" in report
