import random

from rest_framework import exceptions

from apps.content.models import Term, TermTranslation

from .models import QuizAttempt


def question_pool(language, lesson=None, trade=None):
    translated = TermTranslation.objects.filter(language=language).exclude(word="").values("term_id")
    terms = Term.objects.filter(pk__in=translated)
    terms = terms.filter(lessonterm__lesson=lesson) if lesson else terms.filter(trades=trade)
    return list(terms.order_by().values_list("pk", flat=True).distinct())


def start_attempt(user, source, title, language, count, lesson=None, trade=None):
    pool = question_pool(language, lesson, trade)
    if not pool:
        raise exceptions.ValidationError(["No terms are available in that language."])
    questions = random.sample(pool, min(count, len(pool)))
    return QuizAttempt.objects.create(
        user=user,
        source=source,
        title=title,
        language=language,
        lesson=lesson,
        question_ids=questions,
        total=len(questions),
    )
