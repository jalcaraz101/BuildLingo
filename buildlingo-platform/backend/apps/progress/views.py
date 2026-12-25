from django.shortcuts import get_object_or_404
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework import exceptions, status
from rest_framework.generics import GenericAPIView, ListAPIView, RetrieveAPIView
from rest_framework.response import Response

from apps.content.models import Lesson, Mission, Term

from . import serializers, services
from .models import Favorite, LearnerStats, LessonProgress, MissionCompletion, QuizAttempt, ReviewTerm
from .quizzes import start_attempt

NO_CONTENT = {204: None}


class StateView(GenericAPIView):
    """Everything the learning screens need at sign-in: saved cards, misses, and lesson position."""

    @extend_schema(responses=OpenApiTypes.OBJECT)
    def get(self, request):
        user = request.user
        missed = {}
        mission_review = []
        for language, kind, term_id in user.review_terms.values_list("language", "list", "term_id"):
            if kind == ReviewTerm.List.MISSION:
                mission_review.append(term_id)
            else:
                missed.setdefault(language, []).append(term_id)
        lessons = user.lesson_progress.select_related("attempt").prefetch_related("attempt__answers")
        stats = LearnerStats.objects.filter(user=user).first()
        return Response(
            {
                "saved": list(user.favorites.order_by("id").values_list("term_id", flat=True)),
                "missed": missed,
                "mission_review": mission_review,
                "lessons": serializers.LessonProgressSerializer(lessons, many=True).data,
                "resume": stats.resume if stats else None,
            }
        )


class FavoriteView(GenericAPIView):
    @extend_schema(request=None, responses=NO_CONTENT)
    def put(self, request, term_id):
        term = get_object_or_404(Term, pk=term_id)
        Favorite.objects.get_or_create(user=request.user, term=term)
        return Response(status=status.HTTP_204_NO_CONTENT)

    @extend_schema(responses=NO_CONTENT)
    def delete(self, request, term_id):
        Favorite.objects.filter(user=request.user, term_id=term_id).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class AnswerView(GenericAPIView):
    serializer_class = serializers.AnswerSerializer

    @extend_schema(responses=OpenApiTypes.OBJECT)
    def post(self, request):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        result = services.record_answer(request.user, **serializer.validated_data)
        if result["attempt"]:
            result["attempt"] = serializers.AttemptSerializer(result["attempt"]).data
        return Response(result)


class AttemptListView(ListAPIView):
    """GET is the learner's history. POST starts a lesson or trade quiz."""

    serializer_class = serializers.HistorySerializer
    queryset = QuizAttempt.objects.none()

    def get_queryset(self):
        return self.request.user.attempts.all()

    @extend_schema(request=serializers.StartAttemptSerializer, responses={201: serializers.AttemptSerializer})
    def post(self, request):
        serializer = serializers.StartAttemptSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        lesson, trade = data.get("lesson"), data.get("trade")
        attempt = start_attempt(
            request.user,
            QuizAttempt.Source.LESSON if lesson else QuizAttempt.Source.TRADE,
            lesson.title if lesson else trade.name,
            data["language"],
            data["count"],
            lesson=lesson,
            trade=trade,
        )
        if lesson:
            LessonProgress.objects.update_or_create(
                user=request.user,
                lesson=lesson,
                language=data["language"],
                defaults={"attempt": attempt},
            )
        return Response(serializers.AttemptSerializer(attempt).data, status=status.HTTP_201_CREATED)


class AttemptDetailView(RetrieveAPIView):
    queryset = QuizAttempt.objects.none()
    serializer_class = serializers.AttemptSerializer

    def get_queryset(self):
        return self.request.user.attempts.prefetch_related("answers")


class LessonCardView(GenericAPIView):
    serializer_class = serializers.SaveCardSerializer

    @extend_schema(responses=NO_CONTENT)
    def put(self, request, lesson, language):
        """Save the learner's place in a lesson's cards, leaving any quiz behind."""
        lesson = get_object_or_404(Lesson, pk=lesson)
        if language not in serializers.PRACTICE_LANGUAGES:
            raise exceptions.NotFound()
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        LessonProgress.objects.update_or_create(
            user=request.user,
            lesson=lesson,
            language=language,
            defaults={"card": serializer.validated_data["card"], "attempt": None},
        )
        services.touch(request.user)
        return Response(status=status.HTTP_204_NO_CONTENT)


class ResumeView(GenericAPIView):
    serializer_class = serializers.ResumeSerializer

    @extend_schema(responses=NO_CONTENT)
    def put(self, request):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        services.touch(request.user, resume=serializer.validated_data)
        return Response(status=status.HTTP_204_NO_CONTENT)


class MissionReviewView(GenericAPIView):
    serializer_class = serializers.ReviewSerializer

    @extend_schema(responses=NO_CONTENT)
    def post(self, request):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        ids = services.resolve_ids(serializer.validated_data["term_ids"])
        ReviewTerm.objects.bulk_create(
            [ReviewTerm(user=request.user, term_id=i, language="es", list="mission") for i in ids],
            ignore_conflicts=True,
        )
        services.touch(request.user)
        return Response(status=status.HTTP_204_NO_CONTENT)


class MissionReviewItemView(GenericAPIView):
    @extend_schema(responses=NO_CONTENT)
    def delete(self, request, term_id):
        request.user.review_terms.filter(list="mission", term_id=term_id).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class MissionCompleteView(GenericAPIView):
    @extend_schema(request=None, responses=NO_CONTENT)
    def post(self, request, pk):
        mission = get_object_or_404(Mission, pk=pk)
        MissionCompletion.objects.get_or_create(user=request.user, mission=mission)
        services.touch(request.user)
        return Response(status=status.HTTP_204_NO_CONTENT)


class ImportView(GenericAPIView):
    serializer_class = serializers.ImportSerializer

    @extend_schema(responses=NO_CONTENT)
    def post(self, request):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        services.import_guest_progress(request.user, **serializer.validated_data)
        return Response(status=status.HTTP_204_NO_CONTENT)


class SummaryView(GenericAPIView):
    @extend_schema(responses=OpenApiTypes.OBJECT)
    def get(self, request):
        return Response(services.summary(request.user))
