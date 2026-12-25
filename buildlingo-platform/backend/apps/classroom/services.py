import csv

from django.db import transaction
from django.db.models import Count, IntegerField, OuterRef, Q, Subquery
from django.db.models.functions import Coalesce
from rest_framework import exceptions

from apps.progress.models import LessonProgress, QuizAttempt
from apps.progress.quizzes import start_attempt
from apps.progress.services import accuracy

from .models import AssignmentRecipient


def _count(queryset, group):
    counted = queryset.order_by().values(group).annotate(n=Count("pk")).values("n")
    return Coalesce(Subquery(counted, output_field=IntegerField()), 0)


def with_progress(students):
    """Attach dashboard columns using subqueries, so the page costs a fixed number of queries."""
    received = AssignmentRecipient.objects.filter(student=OuterRef("pk"))
    lessons = LessonProgress.objects.filter(user=OuterRef("pk"), completed_at__isnull=False)
    return students.select_related("stats").annotate(
        lessons_completed=_count(lessons, "user"),
        assignments_total=_count(received, "student"),
        assignments_completed=_count(received.filter(attempt__completed_at__isnull=False), "student"),
    )


@transaction.atomic
def begin_assignment(user, recipient_id):
    """Start or resume. The lock stops two tabs from creating two attempts."""
    recipient = (
        AssignmentRecipient.objects.select_for_update(of=("self",))
        .select_related("assignment__lesson", "assignment__trade")
        .filter(pk=recipient_id, student=user)
        .first()
    )
    if recipient is None:
        raise exceptions.NotFound("Assignment not found.")
    if recipient.attempt_id is None:
        assignment = recipient.assignment
        recipient.attempt = start_attempt(
            user,
            QuizAttempt.Source.ASSIGNMENT,
            assignment.title,
            assignment.language,
            assignment.question_count,
            lesson=assignment.lesson,
            trade=assignment.trade,
        )
        recipient.save(update_fields=["attempt"])
    return recipient.attempt


def safe_cell(value):
    """Stop spreadsheet apps from running user-entered text as a formula."""
    text = "" if value is None else str(value)
    return f"'{text}" if text.startswith(("=", "+", "-", "@", "\t", "\r")) else text


class _Echo:
    def write(self, value):
        return value


def csv_lines(rows):
    writer = csv.writer(_Echo())
    yield "\ufeff"
    for row in rows:
        yield writer.writerow([safe_cell(cell) for cell in row])


def progress_report(students):
    yield [
        "Name", "Email", "Practice language", "Questions answered", "Accuracy %",
        "Lessons completed", "Assignments completed", "Assignments given", "Last activity (UTC)",
    ]  # fmt: skip
    for student in with_progress(students).iterator(chunk_size=500):
        stats = getattr(student, "stats", None)
        last = stats.last_activity_at if stats else None
        yield [
            student.name,
            student.email,
            student.practice_language,
            stats.answers if stats else 0,
            accuracy(stats.correct, stats.answers) if stats else None,
            student.lessons_completed,
            student.assignments_completed,
            student.assignments_total,
            last.strftime("%Y-%m-%d %H:%M") if last else "",
        ]


COMPLETED = Q(recipients__attempt__completed_at__isnull=False)
