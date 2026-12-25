from django.conf import settings
from django.contrib.auth.tokens import default_token_generator
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode

from apps.core.tasks import send_email


def password_link(user):
    uid = urlsafe_base64_encode(force_bytes(user.pk))
    return f"{settings.FRONTEND_URL}/reset-password/{uid}/{default_token_generator.make_token(user)}"


def send_password_reset(user):
    send_email.delay(
        "Reset your BuildLingo password",
        f"Hello {user.first_name or 'there'},\n\nUse this link within two hours to choose a new "
        f"password:\n\n{password_link(user)}\n\nIf you did not ask for this, ignore this email.",
        user.email,
    )


def send_invitation(user):
    send_email.delay(
        "Your BuildLingo account",
        f"Hello {user.first_name or 'there'},\n\nAn administrator created a BuildLingo account for "
        f"you. Use this link within two hours to choose a password:\n\n{password_link(user)}\n\n"
        f"If it expires, use Forgot password at {settings.FRONTEND_URL}/login.",
        user.email,
    )
