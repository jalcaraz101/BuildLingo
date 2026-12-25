import re
from urllib.parse import parse_qs, urlparse

from rest_framework import serializers

from .models import AuditLog, PageBlock, SiteConfiguration

PAGES = [
    "dictionary", "studio", "interpreter", "trade", "flash", "quiz", "missed", "instructor",
    "favorites", "apprentice", "languages", "help", "resources",
]  # fmt: skip
LANGUAGES = ["en", "es", "pt", "fr", "zh", "uk", "vi", "pl", "de", "tl", "ht", "pa", "ar", "hi", "ko"]
YOUTUBE_HOSTS = {
    "www.youtube.com", "youtube.com", "m.youtube.com", "youtu.be", "www.youtube-nocookie.com",
}  # fmt: skip


def check_url(value, schemes=("http", "https")):
    value = str(value or "").strip()
    local = value.startswith("/") and not value.startswith("//") and "\\" not in value
    try:
        parsed = urlparse(value)
    except ValueError:
        parsed = None
    remote = parsed and parsed.scheme in schemes and (parsed.netloc or parsed.scheme in {"mailto", "tel"})
    if not (local or remote) or len(value) > 2000:
        raise serializers.ValidationError({"content": "Enter a valid web address."})
    return value


def youtube_id(url):
    parsed = urlparse(url)
    if parsed.hostname not in YOUTUBE_HOSTS:
        return None
    video = parse_qs(parsed.query).get("v", [parsed.path.rstrip("/").split("/")[-1]])[0]
    if not re.fullmatch(r"[\w-]{11}", video):
        raise serializers.ValidationError({"content": "Enter a YouTube video URL."})
    return video


class SiteConfigurationSerializer(serializers.ModelSerializer):
    hidden_pages = serializers.ListField(child=serializers.ChoiceField(choices=PAGES), required=False)

    class Meta:
        model = SiteConfiguration
        fields = ["registration_open", "layout", "hidden_pages", "text_overrides"]

    def validate_layout(self, value):
        if not isinstance(value, dict):
            raise serializers.ValidationError("Expected an object.")
        for key, option in value.items():
            if not isinstance(option, str) or option not in SiteConfiguration.LAYOUT_CHOICES.get(key, ()):
                raise serializers.ValidationError(f"Unsupported value for {key}.")
        return value

    def validate_hidden_pages(self, value):
        if "dictionary" in value:
            raise serializers.ValidationError("The dictionary is the home page and cannot be hidden.")
        return value

    def validate_text_overrides(self, value):
        if not isinstance(value, dict) or set(value) - set(LANGUAGES):
            raise serializers.ValidationError("Expected text grouped by language code.")
        for entries in value.values():
            if not isinstance(entries, dict) or not all(
                isinstance(v, str) and 0 < len(v) <= 4000 and len(k) <= 4000 for k, v in entries.items()
            ):
                raise serializers.ValidationError("Each replacement must be 1-4000 characters.")
        return value


class PageBlockSerializer(serializers.ModelSerializer):
    page = serializers.ChoiceField(choices=PAGES)
    background = serializers.RegexField(r"^#[0-9a-fA-F]{6}$", required=False, allow_blank=True)

    class Meta:
        model = PageBlock
        fields = ["id", "page", "type", "content", "background", "position"]

    def validate(self, attrs):
        kind = attrs.get("type", getattr(self.instance, "type", None))
        if self.instance is None or "content" in attrs or "type" in attrs:
            raw = attrs.get("content", getattr(self.instance, "content", {}))
            attrs["content"] = self._clean_content(kind, raw)
        return attrs

    def _clean_content(self, kind, raw):
        if not isinstance(raw, dict):
            raise serializers.ValidationError({"content": "Expected an object."})

        def text(key, limit=5000):
            value = str(raw.get(key) or "").strip()
            if not value:
                raise serializers.ValidationError({"content": f"{key.capitalize()} is required."})
            return value[:limit]

        if kind in {"text", "heading"}:
            return {"text": text("text")}
        if kind == "image":
            return {"url": check_url(raw.get("url")), "alt": str(raw.get("alt") or "")[:300]}
        if kind == "gallery":
            urls = raw.get("urls")
            if not isinstance(urls, list) or not 1 <= len(urls) <= 40:
                raise serializers.ValidationError({"content": "Add between 1 and 40 image URLs."})
            return {"urls": [check_url(url) for url in urls]}
        if kind == "video":
            url = check_url(raw.get("url"))
            return {"url": url, "youtube_id": youtube_id(url)}
        if kind == "button":
            schemes = ("http", "https", "mailto", "tel")
            return {"label": text("label", 200), "url": check_url(raw.get("url"), schemes)}
        if kind == "contact":
            try:
                return {"email": serializers.EmailField().run_validation(raw.get("email"))}
            except serializers.ValidationError as error:
                raise serializers.ValidationError({"content": error.detail}) from error
        if kind == "columns":
            return {"left": text("left"), "right": text("right")}
        return {}


class SiteSerializer(SiteConfigurationSerializer):
    blocks = serializers.SerializerMethodField()

    class Meta(SiteConfigurationSerializer.Meta):
        fields = [*SiteConfigurationSerializer.Meta.fields, "blocks"]

    def get_blocks(self, config) -> list[dict]:
        return PageBlockSerializer(PageBlock.objects.all(), many=True).data


class AuditLogSerializer(serializers.ModelSerializer):
    actor_email = serializers.EmailField(source="actor.email", default=None)

    class Meta:
        model = AuditLog
        fields = ["id", "actor_email", "action", "target_type", "target_id", "metadata", "created_at"]
