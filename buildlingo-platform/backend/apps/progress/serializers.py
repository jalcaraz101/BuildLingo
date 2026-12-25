from rest_framework import serializers

from apps.content.models import Lesson, Term, Trade
from apps.core.serializers import LANGUAGES

from .models import LessonProgress, QuizAttempt

PRACTICE_LANGUAGES = LANGUAGES[1:]


class AnswerSerializer(serializers.Serializer):
    term_id = serializers.PrimaryKeyRelatedField(queryset=Term.objects.select_related("trade"), source="term")
    language = serializers.ChoiceField(choices=PRACTICE_LANGUAGES)
    answer = serializers.CharField(max_length=250)
    attempt_id = serializers.IntegerField(required=False, allow_null=True, min_value=1)


class AttemptSerializer(serializers.ModelSerializer):
    answered_ids = serializers.SerializerMethodField()

    class Meta:
        model = QuizAttempt
        fields = [
            "id", "source", "title", "language", "lesson", "question_ids", "answered_ids",
            "answered", "score", "total", "started_at", "completed_at",
        ]  # fmt: skip

    def get_answered_ids(self, attempt) -> list[int]:
        return [answer.term_id for answer in attempt.answers.all()]


class HistorySerializer(serializers.ModelSerializer):
    class Meta:
        model = QuizAttempt
        fields = [
            "id", "source", "title", "language", "answered", "score", "total", "started_at",
            "completed_at",
        ]  # fmt: skip


class StartAttemptSerializer(serializers.Serializer):
    language = serializers.ChoiceField(choices=PRACTICE_LANGUAGES)
    lesson = serializers.PrimaryKeyRelatedField(queryset=Lesson.objects.all(), required=False)
    trade = serializers.SlugRelatedField(slug_field="slug", queryset=Trade.objects.all(), required=False)
    count = serializers.IntegerField(min_value=1, max_value=30, default=5)

    def validate(self, attrs):
        if ("lesson" in attrs) == ("trade" in attrs):
            raise serializers.ValidationError("Choose either a lesson or a trade.")
        return attrs


class LessonProgressSerializer(serializers.ModelSerializer):
    attempt = AttemptSerializer(read_only=True)

    class Meta:
        model = LessonProgress
        fields = ["lesson", "language", "card", "attempt", "last_score", "last_total", "completed_at"]


class SaveCardSerializer(serializers.Serializer):
    card = serializers.PrimaryKeyRelatedField(queryset=Term.objects.all())


class ResumeSerializer(serializers.Serializer):
    view = serializers.ChoiceField(choices=["apprentice", "missed"])
    language = serializers.ChoiceField(choices=PRACTICE_LANGUAGES)
    lesson = serializers.SlugField(required=False)
    term_id = serializers.IntegerField(required=False, min_value=0)


class ImportSerializer(serializers.Serializer):
    saved = serializers.ListField(child=serializers.IntegerField(min_value=0), max_length=5000, default=list)
    missed = serializers.DictField(
        child=serializers.ListField(child=serializers.IntegerField(min_value=0), max_length=5000),
        default=dict,
    )
    mission_review = serializers.ListField(
        child=serializers.IntegerField(min_value=0), max_length=5000, default=list
    )

    def validate_missed(self, value):
        if set(value) - set(PRACTICE_LANGUAGES):
            raise serializers.ValidationError("Unsupported language.")
        return value


class ReviewSerializer(serializers.Serializer):
    term_ids = serializers.ListField(child=serializers.IntegerField(min_value=0), max_length=50)
