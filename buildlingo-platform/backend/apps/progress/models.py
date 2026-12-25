from django.conf import settings
from django.db import models

USER = settings.AUTH_USER_MODEL


class Favorite(models.Model):
    user = models.ForeignKey(USER, on_delete=models.CASCADE, related_name="favorites")
    term = models.ForeignKey("content.Term", on_delete=models.CASCADE, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["user", "term"], name="unique_favorite")]


class ReviewTerm(models.Model):
    """A term to revisit. Quiz misses are kept per language; mission misses are a separate list."""

    class List(models.TextChoices):
        QUIZ = "quiz"
        MISSION = "mission"

    user = models.ForeignKey(USER, on_delete=models.CASCADE, related_name="review_terms")
    term = models.ForeignKey("content.Term", on_delete=models.CASCADE, related_name="+")
    language = models.CharField(max_length=2)
    list = models.CharField(max_length=8, choices=List.choices, default=List.QUIZ)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["id"]
        constraints = [
            models.UniqueConstraint(fields=["user", "list", "language", "term"], name="unique_review_term")
        ]


class QuizAttempt(models.Model):
    """A fixed set of questions. The endless practice quiz records answers without an attempt."""

    class Source(models.TextChoices):
        LESSON = "lesson"
        TRADE = "trade"
        ASSIGNMENT = "assignment"

    user = models.ForeignKey(USER, on_delete=models.CASCADE, related_name="attempts")
    source = models.CharField(max_length=16, choices=Source.choices)
    title = models.CharField(max_length=200)
    language = models.CharField(max_length=2)
    lesson = models.ForeignKey("content.Lesson", null=True, on_delete=models.SET_NULL, related_name="+")
    question_ids = models.JSONField()
    answered = models.PositiveSmallIntegerField(default=0)
    score = models.PositiveSmallIntegerField(default=0)
    total = models.PositiveSmallIntegerField()
    started_at = models.DateTimeField(auto_now_add=True)
    completed_at = models.DateTimeField(null=True)

    class Meta:
        ordering = ["-started_at", "-id"]
        indexes = [models.Index(fields=["user", "-started_at", "-id"])]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(score__lte=models.F("answered"), answered__lte=models.F("total")),
                name="attempt_score_in_range",
            )
        ]


class Answer(models.Model):
    """One graded answer. Append-only; the largest table in the system."""

    user = models.ForeignKey(USER, on_delete=models.CASCADE, related_name="answers", db_index=False)
    term = models.ForeignKey("content.Term", on_delete=models.CASCADE, related_name="+")
    attempt = models.ForeignKey(
        QuizAttempt, null=True, on_delete=models.CASCADE, related_name="answers", db_index=False
    )
    language = models.CharField(max_length=2)
    correct = models.BooleanField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["attempt", "term"],
                condition=models.Q(attempt__isnull=False),
                name="one_answer_per_question",
            )
        ]
        indexes = [models.Index(fields=["user", "-created_at"])]


class LessonProgress(models.Model):
    user = models.ForeignKey(USER, on_delete=models.CASCADE, related_name="lesson_progress")
    lesson = models.ForeignKey("content.Lesson", on_delete=models.CASCADE, related_name="+")
    language = models.CharField(max_length=2)
    card = models.ForeignKey("content.Term", null=True, on_delete=models.SET_NULL, related_name="+")
    attempt = models.ForeignKey(QuizAttempt, null=True, on_delete=models.SET_NULL, related_name="+")
    last_score = models.PositiveSmallIntegerField(null=True)
    last_total = models.PositiveSmallIntegerField(null=True)
    completed_at = models.DateTimeField(null=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["user", "lesson", "language"], name="unique_lesson_progress")
        ]


class MissionCompletion(models.Model):
    user = models.ForeignKey(USER, on_delete=models.CASCADE, related_name="mission_completions")
    mission = models.ForeignKey("content.Mission", on_delete=models.CASCADE, related_name="+")
    completed_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["user", "mission"], name="unique_mission_completion")]


# Rollups. Dashboards read these small tables instead of aggregating Answer.


class LearnerStats(models.Model):
    user = models.OneToOneField(USER, on_delete=models.CASCADE, primary_key=True, related_name="stats")
    answers = models.PositiveIntegerField(default=0)
    correct = models.PositiveIntegerField(default=0)
    last_activity_at = models.DateTimeField(null=True, db_index=True)
    # Where "Continue learning" returns to: {view, language, lesson?, term_id?}
    resume = models.JSONField(null=True)


class DailyActivity(models.Model):
    user = models.ForeignKey(USER, on_delete=models.CASCADE, related_name="daily", db_index=False)
    day = models.DateField()
    answers = models.PositiveIntegerField(default=0)
    correct = models.PositiveIntegerField(default=0)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["user", "day"], name="unique_daily_activity")]
        indexes = [models.Index(fields=["day"])]


class TradeStats(models.Model):
    user = models.ForeignKey(USER, on_delete=models.CASCADE, related_name="trade_stats", db_index=False)
    trade = models.ForeignKey("content.Trade", on_delete=models.CASCADE, related_name="+")
    answers = models.PositiveIntegerField(default=0)
    correct = models.PositiveIntegerField(default=0)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["user", "trade"], name="unique_trade_stats")]
