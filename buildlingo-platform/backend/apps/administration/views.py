import csv
import hashlib
import io
import secrets
from datetime import timedelta

from django.conf import settings
from django.db import transaction
from django.db.models import Count, Max, OuterRef, Q, Subquery
from django.http import HttpResponse
from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import exceptions, mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.generics import GenericAPIView, ListAPIView
from rest_framework.parsers import MultiPartParser
from rest_framework.response import Response

from apps.accounts.models import User
from apps.accounts.services import send_invitation
from apps.classroom.models import Assignment, RosterEntry
from apps.classroom.services import safe_cell
from apps.content.models import Language, Term, TermTranslation
from apps.content.services import reset_term, update_term
from apps.content.text import normalize
from apps.core import audit
from apps.core.models import AuditLog, PageBlock, SiteConfiguration
from apps.core.permissions import IsAdmin
from apps.core.serializers import AuditLogSerializer, PageBlockSerializer, SiteConfigurationSerializer
from apps.progress.models import DailyActivity, LearnerStats, QuizAttempt
from apps.progress.services import daily_totals

from . import serializers


class OverviewView(GenericAPIView):
    permission_classes = [IsAdmin]

    @extend_schema(responses=OpenApiTypes.OBJECT)
    def get(self, request):
        now = timezone.now()
        roles = User.objects.filter(is_active=True).values("role").annotate(n=Count("id"))
        activity = LearnerStats.objects.aggregate(
            day=Count("pk", filter=Q(last_activity_at__gte=now - timedelta(days=1))),
            week=Count("pk", filter=Q(last_activity_at__gte=now - timedelta(days=7))),
            month=Count("pk", filter=Q(last_activity_at__gte=now - timedelta(days=30))),
        )
        students = User.objects.filter(role="student", is_active=True)
        return Response(
            {
                "users": {"student": 0, "instructor": 0, "admin": 0}
                | {row["role"]: row["n"] for row in roles.order_by()},
                "active": activity,
                "unassigned_students": students.filter(instructor_links=None).count(),
                "assignments": Assignment.objects.count(),
                "quizzes_completed": QuizAttempt.objects.exclude(completed_at=None).count(),
                "terms": Term.objects.count(),
                "daily": daily_totals(DailyActivity.objects.all()),
            }
        )


class UserViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAdmin]
    serializer_class = serializers.ManagedUserSerializer
    http_method_names = ["get", "post", "patch", "delete"]
    queryset = User.objects.none()
    lookup_value_regex = r"\d+"

    def get_queryset(self):
        users = User.objects.order_by("last_name", "first_name", "id")
        params = self.request.query_params
        if params.get("role"):
            users = users.filter(role=params["role"])
        if params.get("active") in {"true", "false"}:
            users = users.filter(is_active=params["active"] == "true")
        for word in params.get("search", "").split()[:5]:
            users = users.filter(
                Q(first_name__icontains=word) | Q(last_name__icontains=word) | Q(email__icontains=word)
            )
        return users

    @extend_schema(
        parameters=[
            OpenApiParameter("role", enum=User.Role.values),
            OpenApiParameter("active", bool),
            OpenApiParameter("search", str),
        ]
    )
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    @transaction.atomic
    def perform_create(self, serializer):
        """The new user picks their own password from an emailed link; admins never see one."""
        user = serializer.save()
        # A random unusable-by-anyone password, because reset tokens require a usable one.
        user.set_password(secrets.token_urlsafe(32))
        user.save(update_fields=["password"])
        audit.record(self.request, "user.created", user, role=user.role)
        transaction.on_commit(lambda: send_invitation(user))

    @transaction.atomic
    def perform_update(self, serializer):
        before = User.objects.select_for_update().get(pk=serializer.instance.pk)
        user = serializer.save()
        changes = {
            field: [getattr(before, field), getattr(user, field)]
            for field in ("role", "is_active")
            if getattr(before, field) != getattr(user, field)
        }
        edited = [f for f in ("email", "first_name", "last_name") if getattr(before, f) != getattr(user, f)]
        if "role" in changes:
            # Old roster links must not carry access into the new role.
            RosterEntry.objects.filter(Q(instructor=user) | Q(student=user)).delete()
            user.is_staff = user.is_superuser = False
            user.save(update_fields=["is_staff", "is_superuser"])
        audit.record(self.request, "user.updated", user, changes=changes, edited=edited)

    @transaction.atomic
    def perform_destroy(self, user):
        """Permanently erase an account and its learning records (for deletion requests)."""
        if user.is_active:
            raise exceptions.ValidationError(["Disable the account before deleting it."])
        audit.record(self.request, "user.deleted", user, role=user.role)
        user.delete()


class RosterViewSet(mixins.ListModelMixin, mixins.DestroyModelMixin, viewsets.GenericViewSet):
    permission_classes = [IsAdmin]
    serializer_class = serializers.RosterSerializer
    filterset_fields = ["instructor", "student"]
    queryset = RosterEntry.objects.select_related("instructor", "student").order_by(
        "instructor__last_name", "student__last_name", "id"
    )
    lookup_value_regex = r"\d+"

    @extend_schema(request=serializers.AssignStudentsSerializer, responses={204: None})
    @transaction.atomic
    def create(self, request):
        serializer = serializers.AssignStudentsSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        instructor = serializer.validated_data["instructor"]
        students = serializer.validated_data["students"]
        RosterEntry.objects.bulk_create(
            [
                RosterEntry(instructor=instructor, student=student, assigned_by=request.user)
                for student in students
            ],
            ignore_conflicts=True,
        )
        audit.record(request, "roster.assigned", instructor, students=[s.pk for s in students])
        return Response(status=status.HTTP_204_NO_CONTENT)

    def perform_destroy(self, entry):
        audit.record(self.request, "roster.removed", entry.instructor, students=[entry.student_id])
        entry.delete()


class TermViewSet(viewsets.ReadOnlyModelViewSet):
    permission_classes = [IsAdmin]
    serializer_class = serializers.TermEditSerializer
    queryset = Term.objects.none()
    lookup_value_regex = r"\d+"

    def get_serializer_class(self):
        return serializers.TermListSerializer if self.action == "list" else self.serializer_class

    def get_queryset(self):
        terms = Term.objects.select_related("trade")
        if self.action != "list":
            return terms.prefetch_related("translations")
        spanish = TermTranslation.objects.filter(term=OuterRef("pk"), language="es").values("word")
        terms = terms.annotate(spanish=Subquery(spanish))
        query = self.request.query_params.get("q", "").strip()
        if query.isascii() and query.isdigit() and int(query) < 2**31:
            return terms.filter(pk=int(query))
        return terms.filter(search_text__contains=normalize(query)) if query else terms

    @extend_schema(parameters=[OpenApiParameter("q", str, description="Text or card ID.")])
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    def partial_update(self, request, pk=None):
        term = self.get_object()
        serializer = self.get_serializer(term, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        update_term(term, serializer.validated_data)
        audit.record(request, "term.updated", term, fields=sorted(serializer.validated_data))
        return Response(self.get_serializer(self.get_object()).data)

    @extend_schema(request=None)
    @action(detail=True, methods=["post"])
    def reset(self, request, pk=None):
        term = reset_term(self.get_object())
        audit.record(request, "term.reset", term)
        return Response(self.get_serializer(self.get_object()).data)

    @extend_schema(request={"multipart/form-data": serializers.TermImageSerializer})
    @action(detail=True, methods=["put", "delete"], parser_classes=[MultiPartParser])
    def image(self, request, pk=None):
        term = self.get_object()
        if request.method == "PUT":
            serializer = serializers.TermImageSerializer(data=request.data)
            serializer.is_valid(raise_exception=True)
            update_term(term, {"custom_image": serializer.validated_data["image"]})
        else:
            update_term(term, {"remove_custom_image": True})
        audit.record(request, "term.image_changed", term)
        return Response(self.get_serializer(self.get_object()).data)


def csv_download(rows, filename):
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerows([safe_cell(cell) for cell in row] for row in rows)
    response = HttpResponse("\ufeff" + buffer.getvalue(), content_type="text/csv; charset=utf-8")
    response["Content-Disposition"] = f'attachment; filename="{filename}"'
    return response


class VocabularyExportView(GenericAPIView):
    """The legacy master CSV: every language, regional terms, and review status."""

    permission_classes = [IsAdmin]

    @extend_schema(responses={(200, "text/csv"): OpenApiTypes.STR})
    def get(self, request):
        languages = list(Language.objects.all())
        rows = [
            [
                "Trade", *[lang.name for lang in languages], "Spanish alternatives", "Definition",
                "Jobsite lingo", "Origin", "Review status", "English source description type",
                *[f"{lang.name} description / note" for lang in languages],
                "Regional Spanish (place and term)",
            ]
        ]  # fmt: skip
        terms = Term.objects.select_related("trade").prefetch_related("translations", "notes", "variants")
        for term in terms:
            by_language = {row.language: row for row in term.translations.all()}
            words = [
                term.en if lang.code == "en" else getattr(by_language.get(lang.code), "word", "")
                for lang in languages
            ]
            definitions = [
                term.definition
                if lang.code == "en"
                else getattr(by_language.get(lang.code), "definition", "")
                for lang in languages
            ]
            notes = [
                f"{n.alias} ({n.usage}) — {n.en} / {n.es}" + (f" — {n.source_url}" if n.source_url else "")
                for n in term.notes.all()
            ]
            rows.append(
                [
                    term.trade.name, *words, term.alt, term.definition, " | ".join(notes),
                    "Existing BuildLingo" if term.id < 1408 else "Original draft expansion",
                    "Not independently verified",
                    "General review note" if term.is_usage_note
                    else "Specific description / usage context",
                    *definitions,
                    " | ".join(f"{v.locality}: {v.text}" for v in term.variants.all()),
                ]
            )  # fmt: skip
        audit.record(request, "vocabulary.exported")
        return csv_download(rows, "BuildLingo_Master.csv")


class ArtworkExportView(GenericAPIView):
    permission_classes = [IsAdmin]

    @extend_schema(responses={(200, "text/csv"): OpenApiTypes.STR})
    def get(self, request):
        roots = [settings.FRONTEND_DIST, settings.BASE_DIR.parent / "frontend" / "public"]
        rows = [["Card ID", "Trade", "English", "Spanish", "Artwork", "Type", "SHA256"]]
        spanish = dict(TermTranslation.objects.filter(language="es").values_list("term_id", "word"))
        for term in Term.objects.select_related("trade"):
            path = next((root / term.image for root in roots if (root / term.image).is_file()), None)
            digest = ""
            if path and not term.custom_image:
                digest = hashlib.sha256(path.read_bytes()).hexdigest()
            kind = "Custom illustration" if term.custom_image else term.art_kind or "Realistic illustration"
            rows.append(
                [term.id, term.trade.name, term.en, spanish.get(term.id, ""), term.image_url, kind, digest]
            )
        return csv_download(rows, "BuildLingo_Artwork_Inventory.csv")


class SiteSettingsView(GenericAPIView):
    permission_classes = [IsAdmin]
    serializer_class = SiteConfigurationSerializer

    def get(self, request):
        return Response(self.get_serializer(SiteConfiguration.load()).data)

    def patch(self, request):
        serializer = self.get_serializer(SiteConfiguration.load(), data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        audit.record(request, "site.updated", serializer.instance, fields=sorted(request.data))
        return Response(serializer.data)


class PageBlockViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAdmin]
    serializer_class = PageBlockSerializer
    queryset = PageBlock.objects.all()
    filterset_fields = ["page"]
    pagination_class = None
    http_method_names = ["get", "post", "patch", "delete"]
    lookup_value_regex = r"\d+"

    def perform_create(self, serializer):
        blocks = PageBlock.objects.filter(page=serializer.validated_data["page"])
        last = blocks.aggregate(last=Max("position"))["last"]
        block = serializer.save(position=0 if last is None else last + 1)
        audit.record(self.request, "block.created", block, page=block.page)

    def perform_update(self, serializer):
        block = serializer.save()
        audit.record(self.request, "block.updated", block, page=block.page)

    def perform_destroy(self, block):
        audit.record(self.request, "block.deleted", block, page=block.page, content=block.content)
        block.delete()

    @extend_schema(
        request={"application/json": {"type": "array", "items": {"type": "integer"}}},
        responses={204: None},
    )
    @action(detail=False, methods=["post"])
    @transaction.atomic
    def reorder(self, request):
        """Accepts block IDs in their new order."""
        ids = request.data
        if not isinstance(ids, list) or not all(isinstance(i, int) for i in ids):
            raise exceptions.ValidationError(["Expected a list of block IDs."])
        for position, block_id in enumerate(ids):
            PageBlock.objects.filter(pk=block_id).update(position=position)
        return Response(status=status.HTTP_204_NO_CONTENT)


class AuditLogView(ListAPIView):
    permission_classes = [IsAdmin]
    serializer_class = AuditLogSerializer
    queryset = AuditLog.objects.select_related("actor")
    filterset_fields = ["action", "actor"]
