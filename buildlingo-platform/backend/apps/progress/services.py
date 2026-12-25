from datetime import timedelta

from django.db import transaction
from django.db.models import Count, F, Sum
from django.utils import timezone
from rest_framework import exceptions

from apps.content.models import Term, TermRedirect, TermTranslation

from .models import (
    Answer,
    DailyActivity,
    Favorite,
    LearnerStats,
    LessonProgress,
    QuizAttempt,
    ReviewTerm,
    TradeStats,
)  # fmt: skip


def _increment(model, keys, correct):
    model.objects.get_or_create(**keys)
    model.objects.filter(**keys).update(answers=F("answers") + 1, correct=F("correct") + int(correct))


def touch(user, **changes):
    LearnerStats.objects.get_or_create(user=user)
    LearnerStats.objects.filter(user=user).update(last_activity_at=timezone.now(), **changes)


@transaction.atomic
def record_answer(user, term, language, answer, attempt_id=None):
    """Grade an answer on the server and update every total that depends on it."""
    expected = (
        TermTranslation.objects.filter(term=term, language=language).values_list("word", flat=True).first()
    )
    if not expected:
        raise exceptions.ValidationError(["This term has no translation in that language."])
    correct = answer.strip() == expected.strip()
    attempt = None
    if attempt_id is not None:
        # Row lock: a double-tap must not count twice.
        attempt = QuizAttempt.objects.select_for_update().filter(pk=attempt_id, user=user).first()
        if attempt is None:
            raise exceptions.NotFound("Quiz not found.")
        if term.id not in attempt.question_ids or attempt.language != language:
            raise exceptions.ValidationError(["That question is not part of this quiz."])
        previous = attempt.answers.filter(term=term).first()
        if previous:
            return {"correct": previous.correct, "correct_answer": expected, "attempt": attempt}
    Answer.objects.create(user=user, term=term, attempt=attempt, language=language, correct=correct)
    review = {"user": user, "term": term, "language": language, "list": ReviewTerm.List.QUIZ}
    if correct:
        ReviewTerm.objects.filter(**review).delete()
    else:
        ReviewTerm.objects.get_or_create(**review)
    touch(user)
    _increment(LearnerStats, {"user": user}, correct)
    _increment(DailyActivity, {"user": user, "day": timezone.now().date()}, correct)
    _increment(TradeStats, {"user": user, "trade": term.trade}, correct)
    if attempt:
        attempt.answered += 1
        attempt.score += int(correct)
        if attempt.answered == attempt.total:
            attempt.completed_at = timezone.now()
        attempt.save(update_fields=["answered", "score", "completed_at"])
        if attempt.completed_at and attempt.lesson_id:
            LessonProgress.objects.update_or_create(
                user=user,
                lesson_id=attempt.lesson_id,
                language=language,
                defaults={
                    "attempt": attempt,
                    "last_score": attempt.score,
                    "last_total": attempt.total,
                    "completed_at": attempt.completed_at,
                },
            )
    return {"correct": correct, "correct_answer": expected, "attempt": attempt}


def resolve_ids(ids):
    """Map card IDs saved by old versions of the app to cards that exist now."""
    ids = {i for i in ids if 0 <= i < 2**31}
    redirects = dict(TermRedirect.objects.filter(old_id__in=ids).values_list("old_id", "term_id"))
    candidates = {redirects.get(i, i) for i in ids}
    return set(Term.objects.filter(pk__in=candidates).values_list("pk", flat=True))


@transaction.atomic
def import_guest_progress(user, saved, missed, mission_review):
    """Merge progress a guest built up in the browser. Only ever adds; never removes."""
    Favorite.objects.bulk_create(
        [Favorite(user=user, term_id=i) for i in resolve_ids(saved)], ignore_conflicts=True
    )
    rows = [("quiz", language, ids) for language, ids in missed.items()]
    rows.append(("mission", "es", mission_review))
    ReviewTerm.objects.bulk_create(
        [
            ReviewTerm(user=user, term_id=i, language=language, list=kind)
            for kind, language, ids in rows
            for i in resolve_ids(ids)
        ],
        ignore_conflicts=True,
    )


def accuracy(correct, answers):
    return round(100 * correct / answers) if answers else None


def summary(user):
    stats = LearnerStats.objects.filter(user=user).first() or LearnerStats(user=user)
    since = timezone.now().date() - timedelta(days=29)
    return {
        "answers": stats.answers,
        "correct": stats.correct,
        "accuracy": accuracy(stats.correct, stats.answers),
        "last_activity_at": stats.last_activity_at,
        "favorites": user.favorites.count(),
        "missions_completed": user.mission_completions.count(),
        "to_review": list(
            user.review_terms.filter(list="quiz")
            .values("language")
            .annotate(count=Count("id"))
            .order_by("-count")
        ),
        "lessons": [
            {
                "lesson": row.lesson_id,
                "title": row.lesson.title,
                "language": row.language,
                "last_score": row.last_score,
                "last_total": row.last_total,
                "completed_at": row.completed_at,
                "updated_at": row.updated_at,
            }
            for row in user.lesson_progress.select_related("lesson").order_by("-updated_at")
        ],
        "trades": [
            {
                "trade": row.trade.name,
                "answers": row.answers,
                "accuracy": accuracy(row.correct, row.answers),
            }
            for row in user.trade_stats.select_related("trade").order_by("-answers")
        ],
        "daily": list(user.daily.filter(day__gte=since).order_by("day").values("day", "answers", "correct")),
    }


def daily_totals(queryset):
    since = timezone.now().date() - timedelta(days=29)
    return list(
        queryset.filter(day__gte=since)
        .values("day")
        .annotate(answers=Sum("answers"), correct=Sum("correct"), learners=Count("user"))
        .order_by("day")
    )
