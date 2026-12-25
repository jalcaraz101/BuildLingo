from rest_framework import serializers

from apps.accounts.models import User
from apps.content.models import Lesson, Trade
from apps.progress.serializers import PRACTICE_LANGUAGES
from apps.progress.services import accuracy

from .access import visible_students
from .models import Assignment, AssignmentRecipient, Feedback


class PersonSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ["id", "name", "email"]


class StudentSerializer(serializers.ModelSerializer):
    answers = serializers.SerializerMethodField()
    accuracy = serializers.SerializerMethodField()
    last_activity_at = serializers.DateTimeField(source="stats.last_activity_at", default=None)
    lessons_completed = serializers.IntegerField()
    assignments_completed = serializers.IntegerField()
    assignments_total = serializers.IntegerField()

    class Meta:
        model = User
        fields = [
            "id", "name", "email", "practice_language", "answers", "accuracy", "last_activity_at",
            "lessons_completed", "assignments_completed", "assignments_total",
        ]  # fmt: skip

    def get_answers(self, user) -> int:
        stats = getattr(user, "stats", None)
        return stats.answers if stats else 0

    def get_accuracy(self, user) -> int | None:
        stats = getattr(user, "stats", None)
        return accuracy(stats.correct, stats.answers) if stats else None


class AssignmentSerializer(serializers.ModelSerializer):
    lesson = serializers.PrimaryKeyRelatedField(
        queryset=Lesson.objects.all(), required=False, allow_null=True
    )
    trade = serializers.SlugRelatedField(
        slug_field="slug", queryset=Trade.objects.all(), required=False, allow_null=True
    )
    topic = serializers.SerializerMethodField()
    language = serializers.ChoiceField(choices=PRACTICE_LANGUAGES)
    question_count = serializers.IntegerField(min_value=1, max_value=30, default=10)
    student_ids = serializers.ListField(
        child=serializers.IntegerField(), write_only=True, allow_empty=False, max_length=1000
    )
    recipient_count = serializers.IntegerField(read_only=True, default=0)
    completed_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Assignment
        fields = [
            "id", "title", "instructions", "lesson", "trade", "topic", "language", "question_count",
            "due_at", "created_at", "student_ids", "recipient_count", "completed_count",
        ]  # fmt: skip

    def get_topic(self, assignment) -> str:
        return assignment.lesson.title if assignment.lesson else assignment.trade.name

    def validate_student_ids(self, value):
        allowed = visible_students(self.context["request"].user).filter(pk__in=value)
        ids = set(allowed.values_list("pk", flat=True))
        if set(value) - ids:
            raise serializers.ValidationError("Choose only students assigned to you.")
        return sorted(ids)

    def validate(self, attrs):
        if self.instance is None and bool(attrs.get("lesson")) == bool(attrs.get("trade")):
            raise serializers.ValidationError("Choose either a lesson or a trade.")
        return attrs


class AssignmentEditSerializer(AssignmentSerializer):
    """After assigning, only the wording and due date can change; questions stay comparable."""

    class Meta(AssignmentSerializer.Meta):
        fields = [name for name in AssignmentSerializer.Meta.fields if name != "student_ids"]
        read_only_fields = ["lesson", "trade", "language", "question_count"]

    lesson = serializers.PrimaryKeyRelatedField(read_only=True)
    trade = serializers.SlugRelatedField(slug_field="slug", read_only=True)
    language = serializers.CharField(read_only=True)
    question_count = serializers.IntegerField(read_only=True)
    student_ids = None


class RecipientSerializer(serializers.ModelSerializer):
    student = PersonSerializer()
    status = serializers.CharField()
    score = serializers.IntegerField(source="attempt.score", default=None)
    total = serializers.IntegerField(source="attempt.total", default=None)
    completed_at = serializers.DateTimeField(source="attempt.completed_at", default=None)

    class Meta:
        model = AssignmentRecipient
        fields = ["id", "student", "status", "score", "total", "completed_at"]


class MyAssignmentSerializer(serializers.ModelSerializer):
    title = serializers.CharField(source="assignment.title")
    instructions = serializers.CharField(source="assignment.instructions")
    language = serializers.CharField(source="assignment.language")
    question_count = serializers.IntegerField(source="assignment.question_count")
    due_at = serializers.DateTimeField(source="assignment.due_at")
    instructor = serializers.CharField(source="assignment.instructor.name")
    status = serializers.CharField()
    score = serializers.IntegerField(source="attempt.score", default=None)
    total = serializers.IntegerField(source="attempt.total", default=None)
    completed_at = serializers.DateTimeField(source="attempt.completed_at", default=None)

    class Meta:
        model = AssignmentRecipient
        fields = [
            "id", "title", "instructions", "language", "question_count", "due_at", "instructor",
            "status", "score", "total", "completed_at",
        ]  # fmt: skip


class FeedbackSerializer(serializers.ModelSerializer):
    instructor = serializers.CharField(source="instructor.name", default="Former instructor")
    assignment_title = serializers.CharField(source="assignment.title", default=None)

    class Meta:
        model = Feedback
        fields = ["id", "instructor", "assignment_title", "body", "created_at", "read_at"]


class FeedbackCreateSerializer(serializers.Serializer):
    body = serializers.CharField(max_length=4000)
    assignment = serializers.IntegerField(required=False, allow_null=True)
