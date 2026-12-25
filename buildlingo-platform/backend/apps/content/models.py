from django.contrib.postgres.indexes import GinIndex, OpClass
from django.db import models
from django.db.models import F

REGIONS = {
    "us": "U.S. jobsite Spanish",
    "mx": "Mexico",
    "central": "Central America",
    "south": "South America",
    "caribbean": "Caribbean",
}


class Language(models.Model):
    code = models.CharField(max_length=2, primary_key=True)
    name = models.CharField(max_length=64)
    native_name = models.CharField(max_length=64)
    speech_locale = models.CharField(max_length=16)
    position = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["position"]


class Trade(models.Model):
    name = models.CharField(max_length=100, unique=True)
    slug = models.SlugField(max_length=100, unique=True)
    labels = models.JSONField(default=dict, blank=True)
    position = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["position"]

    def __str__(self):
        return self.name


class Term(models.Model):
    """One vocabulary card. Primary keys are the legacy card IDs, so saved progress still matches."""

    id = models.PositiveIntegerField(primary_key=True)
    en = models.CharField(max_length=250)
    alt = models.CharField("Spanish alternatives", max_length=750, blank=True)
    definition = models.TextField(max_length=3500)
    is_usage_note = models.BooleanField(
        default=False, help_text="The definition is a general review note, not term-specific."
    )
    trade = models.ForeignKey(Trade, on_delete=models.PROTECT, related_name="primary_terms")
    trades = models.ManyToManyField(Trade, related_name="terms")
    image = models.CharField(max_length=200, blank=True)
    art_kind = models.CharField(max_length=50, blank=True)
    custom_image = models.ImageField(upload_to="terms/", blank=True)
    position = models.PositiveIntegerField(default=0)
    featured_rank = models.PositiveSmallIntegerField(default=100)
    search_text = models.TextField(editable=False)
    # Imported values, used by "Reset this card".
    baseline = models.JSONField(default=dict, editable=False)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["position", "id"]
        indexes = [
            GinIndex(OpClass("search_text", name="gin_trgm_ops"), name="term_search_trgm"),
            models.Index(fields=["featured_rank", "position"]),
        ]

    def __str__(self):
        return self.en

    @property
    def image_url(self) -> str:
        if self.custom_image:
            return self.custom_image.url
        return f"/{self.image}" if self.image else ""


class TermTranslation(models.Model):
    term = models.ForeignKey(Term, on_delete=models.CASCADE, related_name="translations")
    language = models.CharField(max_length=2)
    word = models.CharField(max_length=250, blank=True)
    definition = models.TextField(max_length=3500, blank=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["term", "language"], name="unique_term_language")]
        indexes = [models.Index(fields=["language", "term"])]


class JobsiteNote(models.Model):
    term = models.ForeignKey(Term, on_delete=models.CASCADE, related_name="notes")
    alias = models.CharField(max_length=100)
    usage = models.CharField(max_length=200)
    en = models.TextField()
    es = models.TextField()
    source_url = models.URLField(max_length=500, blank=True)

    class Meta:
        ordering = ["id"]


class RegionalVariant(models.Model):
    term = models.ForeignKey(Term, on_delete=models.CASCADE, related_name="variants")
    region = models.CharField(max_length=16, choices=list(REGIONS.items()), db_index=True)
    locality = models.CharField(max_length=200)
    text = models.CharField(max_length=200)
    source_url = models.URLField(max_length=500, blank=True)

    class Meta:
        ordering = ["id"]


class TermRedirect(models.Model):
    """Duplicate legacy card IDs that were merged into another card."""

    old_id = models.PositiveIntegerField(primary_key=True)
    term = models.ForeignKey(Term, on_delete=models.CASCADE, related_name="redirects")


class Scenario(models.Model):
    class Kind(models.TextChoices):
        JOBSITE = "jobsite"
        FOREMAN = "foreman"
        APPRENTICESHIP = "apprenticeship"

    kind = models.CharField(max_length=16, choices=Kind.choices)
    title = models.CharField(max_length=200)
    turns = models.JSONField(help_text="List of [role, English, Spanish].")
    position = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["position"]


class Mission(models.Model):
    title = models.CharField(max_length=200)
    speaker = models.CharField(max_length=100)
    items = models.JSONField(help_text="List of {term_id, description, target}.")
    line = models.JSONField(help_text="[English, Spanish]")
    explanation = models.TextField()
    replies = models.JSONField(help_text="List of [Spanish, English]; the first is correct.")
    position = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["position"]


class Lesson(models.Model):
    slug = models.SlugField(primary_key=True)
    title = models.CharField(max_length=200)
    kind = models.CharField(max_length=16, choices=[("Phrase", "Phrase"), ("Card", "Card")])
    description = models.TextField()
    terms = models.ManyToManyField(Term, through="LessonTerm")
    position = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["position"]


class LessonTerm(models.Model):
    lesson = models.ForeignKey(Lesson, on_delete=models.CASCADE)
    term = models.ForeignKey(Term, on_delete=models.CASCADE)
    position = models.PositiveSmallIntegerField()

    class Meta:
        ordering = ["position"]
        constraints = [models.UniqueConstraint(fields=["lesson", "term"], name="unique_lesson_term")]


class InterviewTopic(models.Model):
    title = models.CharField(max_length=200)
    questions = models.JSONField(help_text="List of [English, Spanish].")
    position = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["position"]


class MockInterviewPrompt(models.Model):
    question = models.JSONField(help_text="[English, Spanish]")
    sample = models.JSONField(help_text="[English, Spanish]")
    position = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["position"]


class ContentVersion(models.Model):
    """Incremented on every content edit; part of every content cache key and ETag."""

    number = models.PositiveIntegerField(default=1)

    @classmethod
    def current(cls):
        return cls.objects.get_or_create(pk=1)[0].number

    @classmethod
    def bump(cls):
        cls.objects.get_or_create(pk=1)
        cls.objects.filter(pk=1).update(number=F("number") + 1)
