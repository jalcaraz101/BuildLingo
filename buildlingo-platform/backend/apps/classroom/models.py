from django.conf import settings
from django.db import models

USER = settings.AUTH_USER_MODEL


class RosterEntry(models.Model):
    """Grants one instructor access to one student. No row, no access."""

    instructor = models.ForeignKey(USER, on_delete=models.CASCADE, related_name="roster", db_index=False)
    student = models.ForeignKey(USER, on_delete=models.CASCADE, related_name="instructor_links")
    assigned_by = models.ForeignKey(USER, null=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["instructor", "student"], name="unique_roster_entry"),
            models.CheckConstraint(
                condition=~models.Q(instructor=models.F("student")), name="roster_not_self"
            ),
        ]


class Assignment(models.Model):
    """A vocabulary quiz drawn from either a lesson or a trade."""

    instructor = models.ForeignKey(USER, on_delete=models.CASCADE, related_name="assignments")
    title = models.CharField(max_length=200)
    instructions = models.TextField(blank=True, max_length=4000)
    lesson = models.ForeignKey("content.Lesson", null=True, on_delete=models.PROTECT, related_name="+")
    trade = models.ForeignKey("content.Trade", null=True, on_delete=models.PROTECT, related_name="+")
    language = models.CharField(max_length=2)
    question_count = models.PositiveSmallIntegerField(default=10)
    due_at = models.DateTimeField(null=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(lesson__isnull=True) ^ models.Q(trade__isnull=True),
                name="assignment_has_one_topic",
            )
        ]


class AssignmentRecipient(models.Model):
    assignment = models.ForeignKey(Assignment, on_delete=models.CASCADE, related_name="recipients")
    student = models.ForeignKey(USER, on_delete=models.CASCADE, related_name="received_assignments")
    attempt = models.OneToOneField(
        "progress.QuizAttempt", null=True, on_delete=models.SET_NULL, related_name="recipient"
    )

    class Meta:
        constraints = [models.UniqueConstraint(fields=["assignment", "student"], name="unique_recipient")]

    @property
    def status(self):
        if self.attempt is None:
            return "assigned"
        return "completed" if self.attempt.completed_at else "in_progress"


class Feedback(models.Model):
    instructor = models.ForeignKey(USER, null=True, on_delete=models.SET_NULL, related_name="given_feedback")
    student = models.ForeignKey(USER, on_delete=models.CASCADE, related_name="feedback")
    assignment = models.ForeignKey(Assignment, null=True, on_delete=models.SET_NULL, related_name="feedback")
    body = models.TextField(max_length=4000)
    created_at = models.DateTimeField(auto_now_add=True)
    read_at = models.DateTimeField(null=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        verbose_name_plural = "feedback"
