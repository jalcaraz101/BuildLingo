from django.core.cache import cache
from django.db.models import Count, Prefetch, Q
from django.utils.cache import patch_cache_control
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import exceptions
from rest_framework.generics import GenericAPIView, ListAPIView
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.serializers import LANGUAGES
from apps.core.throttling import TranslateThrottle

from . import serializers, translation
from .models import (
    REGIONS,
    ContentVersion,
    InterviewTopic,
    Language,
    Lesson,
    Mission,
    MockInterviewPrompt,
    Scenario,
    Term,
    TermTranslation,
    Trade,
)  # fmt: skip
from .text import normalize

LANGUAGE_PARAM = OpenApiParameter("lang", enum=LANGUAGES, default="en")


def requested_language(request):
    language = request.query_params.get("lang", "en")
    if language not in LANGUAGES:
        raise exceptions.ValidationError({"lang": ["Unsupported language."]})
    return language


class PublicContentView(APIView):
    """Content is identical for everyone, so skip sessions and let CDNs and browsers cache it."""

    authentication_classes = []
    permission_classes = [AllowAny]


class BundleView(PublicContentView):
    """Serves a whole versioned document from cache with an ETag."""

    name = ""

    def build(self, language):
        raise NotImplementedError

    @extend_schema(parameters=[LANGUAGE_PARAM], responses=OpenApiTypes.OBJECT)
    def get(self, request):
        language = requested_language(request)
        version = ContentVersion.current()
        etag = f'"{self.name}-{language}-{version}"'
        if request.headers.get("If-None-Match", "").removeprefix("W/") == etag:
            response = Response(status=304)
        else:
            key = f"content:{self.name}:{language}:{version}"
            data = cache.get(key)
            if data is None:
                data = self.build(language)
                cache.set(key, data, 60 * 60 * 24)
            response = Response(data)
        response["ETag"] = etag
        patch_cache_control(response, public=True, max_age=60, stale_while_revalidate=600)
        return response


class MetaView(BundleView):
    """Languages, trades, regions, and coverage counts."""

    name = "meta"

    def build(self, language):
        coverage = TermTranslation.objects.values("language").annotate(
            words=Count("id", filter=~Q(word="")), definitions=Count("id", filter=~Q(definition=""))
        )
        total = Term.objects.count()
        return {
            "term_count": total,
            "usage_note_count": Term.objects.filter(is_usage_note=True).count(),
            "languages": serializers.LanguageSerializer(Language.objects.all(), many=True).data,
            "trades": serializers.TradeSerializer(Trade.objects.all(), many=True).data,
            "regions": [{"id": key, "name": name} for key, name in REGIONS.items()],
            "coverage": {
                "en": {"words": total, "definitions": total},
                **{
                    row["language"]: {"words": row["words"], "definitions": row["definitions"]}
                    for row in coverage
                },
            },
        }


class VocabularyView(BundleView):
    """Every card in one practice language, for flashcards, quizzes, lessons, and handouts."""

    name = "vocabulary"

    def build(self, language):
        words = {}
        definitions = {}
        for term_id, code, word, definition in TermTranslation.objects.filter(
            language__in={"es", language}
        ).values_list("term_id", "language", "word", "definition"):
            words[term_id, code] = word
            definitions[term_id, code] = definition
        result = []
        for term in Term.objects.prefetch_related("trades", "notes"):
            english = language == "en"
            result.append(
                {
                    "id": term.id,
                    "en": term.en,
                    "es": words.get((term.id, "es"), ""),
                    "alt": term.alt,
                    "word": term.en if english else words.get((term.id, language), ""),
                    "definition": term.definition,
                    "local_definition": term.definition
                    if english
                    else definitions.get((term.id, language), ""),
                    "trades": [trade.slug for trade in term.trades.all()],
                    "image_url": term.image_url,
                    "art_kind": term.art_kind,
                    "notes": serializers.NoteSerializer(term.notes.all(), many=True).data,
                }
            )
        return result


class GlossaryView(BundleView):
    """Every label in every language, used by the interpreter for exact offline matches."""

    name = "glossary"

    def build(self, language):
        entries = {term.id: {"en": [term.en]} for term in Term.objects.only("id", "en").order_by("position")}
        for term_id, code, word in TermTranslation.objects.exclude(word="").values_list(
            "term_id", "language", "word"
        ):
            entries[term_id][code] = [word]
        for term in Term.objects.prefetch_related("variants").only("id", "alt"):
            spanish = entries[term.id].setdefault("es", [])
            spanish += [part.strip() for part in term.alt.split(";") if part.strip()]
            spanish += [variant.text for variant in term.variants.all()]
        return list(entries.values())


class PracticeView(BundleView):
    """Conversations, missions, lessons, and interview practice."""

    name = "practice"

    def build(self, language):
        lessons = Lesson.objects.prefetch_related("lessonterm_set")
        return {
            "scenarios": serializers.ScenarioSerializer(Scenario.objects.all(), many=True).data,
            "missions": serializers.MissionSerializer(Mission.objects.all(), many=True).data,
            "lessons": serializers.LessonSerializer(lessons, many=True).data,
            "interview_topics": serializers.InterviewTopicSerializer(
                InterviewTopic.objects.all(), many=True
            ).data,
            "mock_prompts": serializers.MockPromptSerializer(
                MockInterviewPrompt.objects.all(), many=True
            ).data,
        }


def filter_terms(params):
    """Dictionary filters: q, trade, type, and ids (a saved-terms list)."""
    queryset = Term.objects.all()
    query = normalize(params.get("q", "")).strip()[:200]
    if query:
        queryset = queryset.filter(search_text__contains=query)
    if params.get("trade"):
        queryset = queryset.filter(trades__slug=params["trade"])
    kind = params.get("type", "all")
    if kind == "alt":
        queryset = queryset.exclude(alt="")
    elif kind == "jobsite":
        queryset = queryset.filter(notes__isnull=False).distinct()
    elif kind == "phrase":
        queryset = queryset.filter(trade__name__iregex="expression|slang")
    elif kind == "safety":
        queryset = queryset.filter(trade__name__iregex="safety|fall protection|osha")
    elif kind == "regional":
        queryset = queryset.filter(variants__isnull=False).distinct()
    elif kind.startswith("regional-"):
        region = kind.removeprefix("regional-")
        queryset = queryset.filter(variants__region=region).distinct()
    elif kind != "all":
        raise exceptions.ValidationError({"type": ["Unsupported vocabulary type."]})
    if "ids" in params:
        ids = [int(part) for part in params["ids"].split(",")[:2000] if part.isascii() and part.isdigit()]
        queryset = queryset.filter(id__in=[i for i in ids if i < 2**31])
    if query:
        return queryset.order_by("position")
    return queryset.order_by("featured_rank", "position")


class TermListView(PublicContentView, ListAPIView):
    serializer_class = serializers.TermSerializer

    def get_serializer_context(self):
        return {**super().get_serializer_context(), "language": requested_language(self.request)}

    def get_queryset(self):
        languages = {"es", requested_language(self.request)}
        translations = TermTranslation.objects.filter(language__in=languages)
        return (
            filter_terms(self.request.query_params)
            .select_related("trade")
            .prefetch_related(Prefetch("translations", translations), "notes", "variants")
        )

    @extend_schema(
        parameters=[
            LANGUAGE_PARAM,
            OpenApiParameter("q", str, description="Matches any language, trade, or jobsite term."),
            OpenApiParameter("trade", str, description="Trade slug."),
            OpenApiParameter(
                "type", str, description="all, alt, jobsite, phrase, safety, regional, regional-<region>"
            ),
            OpenApiParameter("ids", str, description="Comma-separated card IDs."),
        ]
    )
    def get(self, request, *args, **kwargs):
        response = super().get(request, *args, **kwargs)
        patch_cache_control(response, public=True, max_age=30)
        return response


class TranslateView(GenericAPIView):
    """Translates a sentence on this server. The text is never stored, logged, or sent elsewhere."""

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [TranslateThrottle]
    serializer_class = serializers.TranslationRequestSerializer

    @extend_schema(responses=serializers.TranslationSerializer)
    def post(self, request):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        text, target = serializer.validated_data["text"], serializer.validated_data["target"]
        source = serializer.validated_data["source"]
        if source == "auto":
            source = translation.detect(text, LANGUAGES) or serializer.validated_data.get("hint", "")
            if not source:
                raise exceptions.ValidationError({"source": ["Language unclear."]})
        try:
            result = text if source == target else translation.translate(text, source, target)
        except translation.Unavailable as error:
            raise exceptions.NotFound("Sentences can’t be translated between these languages yet.") from error
        return Response({"text": result, "source": source})
