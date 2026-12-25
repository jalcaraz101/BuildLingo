from django.conf import settings
from django.db import models


class SiteConfiguration(models.Model):
    """Singleton replacing the legacy per-browser "Text and layout" admin settings."""

    LAYOUT_CHOICES = {
        "columns": {"", "2", "3", "4", "5"},
        "spacing": {"", "8", "16", "24"},
        "width": {"", "1100", "1440"},
        "sidebar": {"", "right"},
    }

    registration_open = models.BooleanField(default=True)
    layout = models.JSONField(default=dict, blank=True)
    hidden_pages = models.JSONField(default=list, blank=True)
    # {language: {"source text": "replacement"}}
    text_overrides = models.JSONField(default=dict, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [models.CheckConstraint(condition=models.Q(pk=1), name="single_site_configuration")]

    @classmethod
    def load(cls):
        return cls.objects.get_or_create(pk=1)[0]


class PageBlock(models.Model):
    """Custom content an administrator adds to a page (the legacy visual editor's "Add")."""

    class Type(models.TextChoices):
        TEXT = "text"
        HEADING = "heading"
        IMAGE = "image"
        GALLERY = "gallery"
        VIDEO = "video"
        BUTTON = "button"
        CONTACT = "contact"
        COLUMNS = "columns"
        DIVIDER = "divider"

    page = models.CharField(max_length=32)
    type = models.CharField(max_length=16, choices=Type.choices)
    content = models.JSONField(default=dict, blank=True)
    background = models.CharField(max_length=7, blank=True)
    position = models.PositiveIntegerField(default=0)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["page", "position", "id"]


class AuditLog(models.Model):
    """Append-only record of privileged actions."""

    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+"
    )
    action = models.CharField(max_length=64)
    target_type = models.CharField(max_length=64, blank=True)
    target_id = models.CharField(max_length=64, blank=True)
    metadata = models.JSONField(default=dict, blank=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [
            models.Index(fields=["-created_at"]),
            models.Index(fields=["action", "-created_at"]),
        ]
