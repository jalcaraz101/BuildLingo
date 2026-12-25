from rest_framework import serializers

from apps.core.serializers import LANGUAGES

from .models import (
    InterviewTopic,
    JobsiteNote,
    Language,
    Lesson,
    Mission,
    MockInterviewPrompt,
    RegionalVariant,
    Scenario,
    Term,
    Trade,
)  # fmt: skip


class LanguageSerializer(serializers.ModelSerializer):
    class Meta:
        model = Language
        fields = ["code", "name", "native_name", "speech_locale"]


class TradeSerializer(serializers.ModelSerializer):
    class Meta:
        model = Trade
        fields = ["slug", "name", "labels"]


class NoteSerializer(serializers.ModelSerializer):
    class Meta:
        model = JobsiteNote
        fields = ["alias", "usage", "en", "es", "source_url"]


class VariantSerializer(serializers.ModelSerializer):
    class Meta:
        model = RegionalVariant
        fields = ["region", "locality", "text", "source_url"]


class TermSerializer(serializers.ModelSerializer):
    """A dictionary card. Expects translations for es and the requested language prefetched."""

    es = serializers.SerializerMethodField()
    word = serializers.SerializerMethodField()
    local_definition = serializers.SerializerMethodField()
    trade = serializers.SlugRelatedField(slug_field="slug", read_only=True)
    notes = NoteSerializer(many=True)
    variants = VariantSerializer(many=True)

    class Meta:
        model = Term
        fields = [
            "id", "en", "es", "alt", "word", "definition", "local_definition", "is_usage_note",
            "trade", "image_url", "art_kind", "notes", "variants",
        ]  # fmt: skip

    def _row(self, term, language):
        return next((row for row in term.translations.all() if row.language == language), None)

    def get_es(self, term) -> str:
        row = self._row(term, "es")
        return row.word if row else ""

    def get_word(self, term) -> str:
        language = self.context["language"]
        if language == "en":
            return term.en
        row = self._row(term, language)
        return row.word if row else ""

    def get_local_definition(self, term) -> str:
        language = self.context["language"]
        if language == "en":
            return term.definition
        row = self._row(term, language)
        return row.definition if row else ""


class ScenarioSerializer(serializers.ModelSerializer):
    class Meta:
        model = Scenario
        fields = ["id", "kind", "title", "turns"]


class MissionSerializer(serializers.ModelSerializer):
    class Meta:
        model = Mission
        fields = ["id", "title", "speaker", "items", "line", "explanation", "replies"]


class LessonSerializer(serializers.ModelSerializer):
    term_ids = serializers.SerializerMethodField()

    class Meta:
        model = Lesson
        fields = ["slug", "title", "kind", "description", "term_ids"]

    def get_term_ids(self, lesson) -> list[int]:
        return [row.term_id for row in lesson.lessonterm_set.all()]


class InterviewTopicSerializer(serializers.ModelSerializer):
    class Meta:
        model = InterviewTopic
        fields = ["title", "questions"]


class MockPromptSerializer(serializers.ModelSerializer):
    class Meta:
        model = MockInterviewPrompt
        fields = ["question", "sample"]


TRANSLATION_SOURCES = ["auto", *LANGUAGES]


class TranslationRequestSerializer(serializers.Serializer):
    text = serializers.CharField(max_length=1000)
    source = serializers.ChoiceField(TRANSLATION_SOURCES, default="auto")
    target = serializers.ChoiceField(LANGUAGES)
    hint = serializers.ChoiceField(
        LANGUAGES, required=False, help_text="Likely language, used when detection is unsure."
    )


class TranslationSerializer(serializers.Serializer):
    text = serializers.CharField()
    source = serializers.CharField()
