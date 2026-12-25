import random

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from apps.accounts.models import User
from apps.classroom.models import Assignment, AssignmentRecipient, Feedback, RosterEntry
from apps.content.models import Lesson, Term, Trade
from apps.progress.models import QuizAttempt
from apps.progress.quizzes import start_attempt
from apps.progress.services import record_answer

PASSWORD = "jobsite-demo-2026"
STUDENTS = [("Ana", "Torres"), ("Luis", "Mendez"), ("Mai", "Nguyen"), ("Piotr", "Kowalski")]


class Command(BaseCommand):
    help = "Create fictional demo accounts and activity. Refuses to run unless DEBUG is on."

    @transaction.atomic
    def handle(self, *args, **options):
        if not settings.DEBUG:
            raise CommandError("Demo accounts have a published password; DEBUG must be on.")
        if User.objects.filter(email="admin@example.com").exists():
            self.stdout.write("Demo accounts already exist.")
            return
        rng = random.Random(7)
        User.objects.create_user(
            "admin@example.com", PASSWORD, first_name="Demo", last_name="Admin", role="admin"
        )
        instructor = User.objects.create_user(
            "instructor@example.com", PASSWORD, first_name="Demo", last_name="Instructor", role="instructor"
        )
        students = [
            User.objects.create_user(
                f"{first.lower()}@example.com", PASSWORD, first_name=first, last_name=last
            )
            for first, last in STUDENTS
        ]
        RosterEntry.objects.bulk_create(
            RosterEntry(instructor=instructor, student=student) for student in students[:3]
        )
        assignment = Assignment.objects.create(
            instructor=instructor, title="Framing vocabulary check", language="es",
            trade=Trade.objects.get(slug="framing"), question_count=10,
        )  # fmt: skip
        for student in students[:3]:
            AssignmentRecipient.objects.create(assignment=assignment, student=student)
        lesson = Lesson.objects.first()
        for student in students[:2]:
            attempt = start_attempt(student, QuizAttempt.Source.LESSON, lesson.title, "es", 5, lesson=lesson)
            for term_id in attempt.question_ids:
                term = Term.objects.select_related("trade").get(pk=term_id)
                word = term.translations.get(language="es").word
                record_answer(student, term, "es", word if rng.random() < 0.7 else "?", attempt.pk)
        Feedback.objects.create(
            instructor=instructor, student=students[0], body="Good start. Practice asking for help next."
        )
        self.stdout.write(self.style.SUCCESS(f"Demo accounts created. Password: {PASSWORD}"))
