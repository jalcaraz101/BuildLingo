from datetime import timedelta

from django.db import transaction
from django.db.models import Count, F, Q, Sum
from django.http import StreamingHttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import exceptions, status, viewsets
from rest_framework.decorators import action
from rest_framework.generics import GenericAPIView, ListAPIView
from rest_framework.response import Response

from apps.accounts.models import User
from apps.core import audit
from apps.core.permissions import IsAdmin, IsInstructor, IsStudent
from apps.progress.models import DailyActivity, LearnerStats, ReviewTerm, TradeStats
from apps.progress.serializers import AttemptSerializer, HistorySerializer
from apps.progress.services import accuracy, daily_totals, summary

from . import serializers, services
from .access import visible_students
from .models import Assignment, AssignmentRecipient, Feedback

ACTIVE_DAYS = 7


class StudentViewSet(viewsets.ReadOnlyModelViewSet):
    """Students visible to the caller: an instructor's own roster, or everyone for administrators."""

    permission_classes = [IsInstructor | IsAdmin]
    serializer_class = serializers.StudentSerializer
    queryset = User.objects.none()
    lookup_value_regex = r"\d+"

    ORDERINGS = {
        "name": ["last_name", "first_name", "id"],
        "activity": [F("stats__last_activity_at").desc(nulls_last=True), "id"],
        "answers": [F("stats__answers").desc(nulls_last=True), "id"],
    }

    def get_queryset(self):
        students = visible_students(self.request.user)
        params = self.request.query_params
        for word in params.get("search", "").split()[:5]:
            students = students.filter(
                Q(first_name__icontains=word) | Q(last_name__icontains=word) | Q(email__icontains=word)
            )
        cutoff = timezone.now() - timedelta(days=ACTIVE_DAYS)
        if params.get("activity") == "active":
            students = students.filter(stats__last_activity_at__gte=cutoff)
        elif params.get("activity") == "inactive":
            students = students.exclude(stats__last_activity_at__gte=cutoff)
        ordering = self.ORDERINGS.get(params.get("ordering"), self.ORDERINGS["name"])
        return services.with_progress(students).order_by(*ordering)

    @extend_schema(
        parameters=[
            OpenApiParameter("search", str),
            OpenApiParameter("activity", enum=["active", "inactive"]),
            OpenApiParameter("ordering", enum=list(ORDERINGS)),
        ]
    )
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    @extend_schema(responses=OpenApiTypes.OBJECT)
    def retrieve(self, request, *args, **kwargs):
        student = self.get_object()
        received = student.received_assignments.select_related("assignment__instructor", "attempt")
        if request.user.role == User.Role.INSTRUCTOR:
            received = received.filter(assignment__instructor=request.user)
        return Response(
            {
                "student": self.get_serializer(student).data,
                "progress": summary(student),
                "assignments": serializers.MyAssignmentSerializer(
                    received.order_by("-id")[:50], many=True
                ).data,
            }
        )

    @extend_schema(responses=HistorySerializer(many=True))
    @action(detail=True)
    def history(self, request, pk=None):
        page = self.paginate_queryset(self.get_object().attempts.all())
        return self.get_paginated_response(HistorySerializer(page, many=True).data)

    @extend_schema(
        request=serializers.FeedbackCreateSerializer,
        responses=serializers.FeedbackSerializer(many=True),
    )
    @action(detail=True, methods=["get", "post"])
    def feedback(self, request, pk=None):
        student = self.get_object()
        if request.method == "POST":
            if request.user.role != User.Role.INSTRUCTOR:
                raise exceptions.PermissionDenied("Only instructors can leave feedback.")
            serializer = serializers.FeedbackCreateSerializer(data=request.data)
            serializer.is_valid(raise_exception=True)
            assignment = None
            if serializer.validated_data.get("assignment"):
                assignment = get_object_or_404(
                    Assignment,
                    pk=serializer.validated_data["assignment"],
                    instructor=request.user,
                    recipients__student=student,
                )
            feedback = Feedback.objects.create(
                instructor=request.user,
                student=student,
                assignment=assignment,
                body=serializer.validated_data["body"],
            )
            return Response(serializers.FeedbackSerializer(feedback).data, status=201)
        page = self.paginate_queryset(student.feedback.select_related("instructor", "assignment"))
        return self.get_paginated_response(serializers.FeedbackSerializer(page, many=True).data)


class AnalyticsView(GenericAPIView):
    """Class-level totals, computed from rollup tables."""

    permission_classes = [IsInstructor | IsAdmin]

    @extend_schema(responses=OpenApiTypes.OBJECT)
    def get(self, request):
        students = visible_students(request.user)
        ids = students.values("pk")
        cutoff = timezone.now() - timedelta(days=ACTIVE_DAYS)
        totals = LearnerStats.objects.filter(user__in=ids).aggregate(
            answers=Sum("answers", default=0),
            correct=Sum("correct", default=0),
            active=Count("pk", filter=Q(last_activity_at__gte=cutoff)),
        )
        trades = (
            TradeStats.objects.filter(user__in=ids)
            .values("trade__name")
            .annotate(total=Sum("answers"), right=Sum("correct"))
            .order_by("-total")[:12]
        )
        missed = (
            ReviewTerm.objects.filter(user__in=ids, list=ReviewTerm.List.QUIZ)
            .values("term_id", "term__en")
            .annotate(students=Count("user", distinct=True))
            .order_by("-students", "term__en")[:10]
        )
        return Response(
            {
                "students": students.count(),
                "active_students": totals["active"],
                "answers": totals["answers"],
                "accuracy": accuracy(totals["correct"], totals["answers"]),
                "trades": [
                    {
                        "trade": row["trade__name"],
                        "answers": row["total"],
                        "accuracy": accuracy(row["right"], row["total"]),
                    }
                    for row in trades
                ],
                "most_missed": [
                    {"term_id": row["term_id"], "term": row["term__en"], "students": row["students"]}
                    for row in missed
                ],
                "daily": daily_totals(DailyActivity.objects.filter(user__in=ids)),
            }
        )


class ReportView(GenericAPIView):
    permission_classes = [IsInstructor | IsAdmin]

    @extend_schema(responses={(200, "text/csv"): OpenApiTypes.STR})
    def get(self, request):
        audit.record(request, "report.exported")
        rows = services.progress_report(visible_students(request.user))
        response = StreamingHttpResponse(services.csv_lines(rows), content_type="text/csv; charset=utf-8")
        response["Content-Disposition"] = 'attachment; filename="BuildLingo_Progress_Report.csv"'
        response["Cache-Control"] = "no-store"
        return response


class AssignmentViewSet(viewsets.ModelViewSet):
    permission_classes = [IsInstructor]
    http_method_names = ["get", "post", "patch", "delete"]
    queryset = Assignment.objects.none()
    lookup_value_regex = r"\d+"

    def get_serializer_class(self):
        if self.action == "partial_update":
            return serializers.AssignmentEditSerializer
        return serializers.AssignmentSerializer

    def get_queryset(self):
        return (
            self.request.user.assignments.select_related("lesson", "trade")
            .annotate(
                recipient_count=Count("recipients"),
                completed_count=Count("recipients", filter=services.COMPLETED),
            )
            .order_by("-created_at", "-id")
        )

    @transaction.atomic
    def perform_create(self, serializer):
        student_ids = serializer.validated_data.pop("student_ids")
        assignment = serializer.save(instructor=self.request.user)
        AssignmentRecipient.objects.bulk_create(
            AssignmentRecipient(assignment=assignment, student_id=pk) for pk in student_ids
        )

    @extend_schema(responses=serializers.RecipientSerializer(many=True))
    @action(detail=True)
    def results(self, request, pk=None):
        recipients = (
            self.get_object()
            .recipients.filter(student__in=visible_students(request.user))
            .select_related("student", "attempt")
            .order_by("student__last_name", "student__first_name", "id")
        )
        page = self.paginate_queryset(recipients)
        return self.get_paginated_response(serializers.RecipientSerializer(page, many=True).data)


class MyAssignmentsView(ListAPIView):
    queryset = AssignmentRecipient.objects.none()
    permission_classes = [IsStudent]
    serializer_class = serializers.MyAssignmentSerializer

    def get_queryset(self):
        return self.request.user.received_assignments.select_related(
            "assignment__instructor", "attempt"
        ).order_by(F("attempt__completed_at").desc(nulls_first=True), "assignment__due_at", "-id")


class StartAssignmentView(GenericAPIView):
    permission_classes = [IsStudent]

    @extend_schema(request=None, responses=AttemptSerializer)
    def post(self, request, pk):
        return Response(AttemptSerializer(services.begin_assignment(request.user, pk)).data)


class MyFeedbackView(ListAPIView):
    queryset = Feedback.objects.none()
    permission_classes = [IsStudent]
    serializer_class = serializers.FeedbackSerializer

    def get_queryset(self):
        return self.request.user.feedback.select_related("instructor", "assignment")

    @extend_schema(request=None, responses={204: None})
    def post(self, request):
        """Mark all feedback as read."""
        request.user.feedback.filter(read_at=None).update(read_at=timezone.now())
        return Response(status=status.HTTP_204_NO_CONTENT)


class MyInstructorsView(GenericAPIView):
    queryset = User.objects.none()
    permission_classes = [IsStudent]
    serializer_class = serializers.PersonSerializer
    pagination_class = None

    @extend_schema(responses=serializers.PersonSerializer(many=True))
    def get(self, request):
        instructors = User.objects.filter(is_active=True, roster__student=request.user)
        return Response(self.get_serializer(instructors, many=True).data)
