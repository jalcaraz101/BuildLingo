from django.conf import settings
from django.contrib.auth import authenticate, login, logout, update_session_auth_hash
from django.contrib.auth.tokens import default_token_generator
from django.db import transaction
from django.utils.decorators import method_decorator
from django.utils.http import urlsafe_base64_decode
from django.views.decorators.csrf import csrf_protect, ensure_csrf_cookie
from drf_spectacular.utils import extend_schema
from rest_framework import exceptions, status
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from apps.core import audit
from apps.core.models import SiteConfiguration
from apps.core.throttling import AuthThrottle, LoginAccountThrottle

from . import serializers
from .models import User
from .services import send_password_reset


class PublicAuthView(GenericAPIView):
    """DRF only enforces CSRF for signed-in sessions, so anonymous auth posts opt in here."""

    permission_classes = [AllowAny]
    throttle_classes = [AuthThrottle]

    @classmethod
    def as_view(cls, **initkwargs):
        view = csrf_protect(super().as_view(**initkwargs))
        view.csrf_exempt = False
        return view


class MeView(GenericAPIView):
    serializer_class = serializers.ProfileSerializer

    def get_permissions(self):
        return [AllowAny()] if self.request.method == "GET" else super().get_permissions()

    @method_decorator(ensure_csrf_cookie)
    def get(self, request):
        """Return the signed-in user, or null for guests. Also issues the CSRF cookie."""
        user = self.get_serializer(request.user).data if request.user.is_authenticated else None
        return Response({"user": user})

    def patch(self, request):
        serializer = self.get_serializer(request.user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response({"user": serializer.data})


class RegisterView(PublicAuthView):
    serializer_class = serializers.RegisterSerializer

    @transaction.atomic
    def post(self, request):
        """Create a student account. Other roles can only be granted by an administrator."""
        if not SiteConfiguration.load().registration_open:
            raise exceptions.PermissionDenied("Registration is closed. Ask your administrator.")
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = User.objects.create_user(**serializer.validated_data)
        login(request, user)
        audit.record(request, "account.registered", user)
        data = {"user": serializers.ProfileSerializer(user).data}
        return Response(data, status=status.HTTP_201_CREATED)


class LoginView(PublicAuthView):
    serializer_class = serializers.LoginSerializer
    throttle_classes = [AuthThrottle, LoginAccountThrottle]

    def post(self, request):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = authenticate(request, **serializer.validated_data)
        if user is None:
            raise exceptions.ValidationError(["The email or password is incorrect."])
        login(request, user)
        if user.role != User.Role.STUDENT:
            audit.record(request, "account.signed_in", user)
        return Response({"user": serializers.ProfileSerializer(user).data})


class FiveClickAdminView(PublicAuthView):
    """Opens the admin account without a password, only where FIVE_CLICK_ADMIN_EMAIL allows it."""

    @extend_schema(request=None, responses=serializers.ProfileSerializer)
    def post(self, request):
        email = settings.FIVE_CLICK_ADMIN_EMAIL
        user = User.objects.filter(email__iexact=email, role=User.Role.ADMIN, is_active=True).first()
        if not email or user is None:
            raise exceptions.NotFound
        login(request, user, backend=settings.AUTHENTICATION_BACKENDS[0])
        audit.record(request, "account.opened_with_five_clicks", user)
        return Response({"user": serializers.ProfileSerializer(user).data})


class LogoutView(GenericAPIView):
    permission_classes = [AllowAny]

    @extend_schema(request=None, responses={204: None})
    def post(self, request):
        logout(request)
        return Response(status=status.HTTP_204_NO_CONTENT)


class PasswordChangeView(GenericAPIView):
    serializer_class = serializers.PasswordChangeSerializer
    throttle_classes = [AuthThrottle]

    @extend_schema(responses={204: None})
    def post(self, request):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        if not request.user.check_password(serializer.validated_data["current_password"]):
            raise exceptions.ValidationError({"current_password": ["This password is incorrect."]})
        new_password = serializer.validated_data["new_password"]
        serializers.check_password(new_password, request.user, "new_password")
        request.user.set_password(new_password)
        request.user.save(update_fields=["password"])
        # Keeps this session; every other session for the account is invalidated.
        update_session_auth_hash(request, request.user)
        audit.record(request, "account.password_changed", request.user)
        return Response(status=status.HTTP_204_NO_CONTENT)


class PasswordResetRequestView(PublicAuthView):
    serializer_class = serializers.PasswordResetRequestSerializer

    @extend_schema(responses={204: None})
    def post(self, request):
        """Always succeeds so the response never reveals whether an account exists."""
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data["email"].lower()
        user = User.objects.filter(email=email, is_active=True).first()
        if user:
            send_password_reset(user)
        return Response(status=status.HTTP_204_NO_CONTENT)


class PasswordResetConfirmView(PublicAuthView):
    serializer_class = serializers.PasswordResetConfirmSerializer

    @extend_schema(responses={204: None})
    def post(self, request):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        try:
            user = User.objects.get(pk=urlsafe_base64_decode(data["uid"]).decode(), is_active=True)
        except (User.DoesNotExist, ValueError, OverflowError):
            user = None
        if user is None or not default_token_generator.check_token(user, data["token"]):
            raise exceptions.ValidationError(["This link is invalid or has expired. Request a new one."])
        serializers.check_password(data["new_password"], user, "new_password")
        user.set_password(data["new_password"])
        user.save(update_fields=["password"])
        audit.record(request, "account.password_reset", user)
        return Response(status=status.HTTP_204_NO_CONTENT)
