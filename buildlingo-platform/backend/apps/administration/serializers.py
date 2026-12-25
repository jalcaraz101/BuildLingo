from django.db.models import Q
from rest_framework import serializers

from apps.accounts.models import User
from apps.classroom.models import RosterEntry
from apps.classroom.serializers import PersonSerializer
from apps.content.images import clean_image
from apps.content.models import Term, Trade
from apps.core.serializers import LANGUAGES


class ManagedUserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = [
            "id", "email", "name", "first_name", "last_name", "role", "is_active", "date_joined",
            "last_login",
        ]  # fmt: skip
        read_only_fields = ["date_joined", "last_login"]
        extra_kwargs = {"first_name": {"required": True}, "last_name": {"required": True}}

    def validate_email(self, value):
        value = value.lower()
        if User.objects.filter(email=value).exclude(pk=getattr(self.instance, "pk", None)).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return value

    def validate(self, attrs):
        user = self.instance
        if user is None:
            return attrs
        demoted = attrs.get("role", user.role) != user.role
        disabled = not attrs.get("is_active", user.is_active)
        if user == self.context["request"].user and (demoted or disabled):
            raise serializers.ValidationError("You cannot change your own role or disable yourself.")
        return attrs


class RosterSerializer(serializers.ModelSerializer):
    instructor = PersonSerializer()
    student = PersonSerializer()

    class Meta:
        model = RosterEntry
        fields = ["id", "instructor", "student", "created_at"]


class AssignStudentsSerializer(serializers.Serializer):
    instructor = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.filter(role=User.Role.INSTRUCTOR, is_active=True)
    )
    students = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.filter(Q(role=User.Role.STUDENT)), many=True, allow_empty=False
    )


class TermListSerializer(serializers.ModelSerializer):
    es = serializers.CharField(source="spanish", default="")

    class Meta:
        model = Term
        fields = ["id", "en", "es"]


def language_map(max_length):
    return serializers.DictField(
        child=serializers.CharField(max_length=max_length, allow_blank=True), required=False
    )


class TermEditSerializer(serializers.ModelSerializer):
    trade = serializers.SlugRelatedField(slug_field="slug", queryset=Trade.objects.all())
    words = language_map(250)
    definitions = language_map(3500)

    class Meta:
        model = Term
        fields = ["id", "en", "alt", "definition", "trade", "words", "definitions", "image_url"]
        read_only_fields = ["id", "image_url"]

    def to_representation(self, term):
        data = super().to_representation(term)
        rows = list(term.translations.all())
        data["words"] = {row.language: row.word for row in rows}
        data["definitions"] = {row.language: row.definition for row in rows}
        data["has_custom_image"] = bool(term.custom_image)
        return data

    def _languages(self, value):
        if set(value) - set(LANGUAGES[1:]):
            raise serializers.ValidationError("Unsupported language.")
        return value

    def validate_words(self, value):
        if "es" in value and not value["es"].strip():
            raise serializers.ValidationError("A Spanish term is required.")
        return self._languages(value)

    validate_definitions = _languages


# Term.words and Term.definitions are not model attributes; to_representation supplies them.
for _name in ("words", "definitions"):
    TermEditSerializer._declared_fields[_name].write_only = True


class TermImageSerializer(serializers.Serializer):
    image = serializers.FileField()

    def validate_image(self, value):
        return clean_image(value)
