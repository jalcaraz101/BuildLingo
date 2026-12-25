from django.db import transaction

from .models import REGIONS, ContentVersion, TermTranslation, Trade
from .text import normalize


def build_search_text(term):
    """Everything the legacy search box matched: all languages, trade, definition, and slang."""
    parts = [term.en, term.alt, term.trade.name, term.definition]
    parts += [row.word for row in sorted(term.translations.all(), key=lambda row: row.language)]
    for note in term.notes.all():
        parts += [note.alias, note.en, note.es]
    for variant in term.variants.all():
        parts += [REGIONS[variant.region], variant.locality, variant.text]
    return "\n".join(normalize(part) for part in parts if part)


def snapshot(term):
    return {
        "en": term.en,
        "alt": term.alt,
        "definition": term.definition,
        "is_usage_note": term.is_usage_note,
        "trade": term.trade.slug,
        "trades": sorted(term.trades.values_list("slug", flat=True)),
        "words": {row.language: row.word for row in term.translations.all()},
        "definitions": {row.language: row.definition for row in term.translations.all()},
    }


@transaction.atomic
def update_term(term, data):
    """Apply a card edit. Follows the legacy rule that changing the primary trade replaces it."""
    if "trade" in data and data["trade"] != term.trade:
        term.trades.remove(term.trade)
        term.trade = data["trade"]
        term.trades.add(term.trade)
    if "definition" in data and data["definition"] != term.definition:
        term.is_usage_note = False
    for field in ("en", "alt", "definition"):
        if field in data:
            setattr(term, field, data[field])
    languages = set(data.get("words", {})) | set(data.get("definitions", {}))
    for language in languages:
        defaults = {}
        if language in data.get("words", {}):
            defaults["word"] = data["words"][language]
        if language in data.get("definitions", {}):
            defaults["definition"] = data["definitions"][language]
        TermTranslation.objects.update_or_create(term=term, language=language, defaults=defaults)
    if data.get("custom_image"):
        term.custom_image = data["custom_image"]
    elif data.get("remove_custom_image"):
        term.custom_image = ""
    return _finish(term)


@transaction.atomic
def reset_term(term):
    base = term.baseline
    term.trade = Trade.objects.get(slug=base["trade"])
    term.trades.set(Trade.objects.filter(slug__in=base["trades"]))
    for field in ("en", "alt", "definition", "is_usage_note"):
        setattr(term, field, base[field])
    term.custom_image = ""
    for language, word in base["words"].items():
        TermTranslation.objects.update_or_create(
            term=term,
            language=language,
            defaults={"word": word, "definition": base["definitions"][language]},
        )
    return _finish(term)


def _finish(term):
    # Related rows may have been prefetched before the edit; read them again.
    term._prefetched_objects_cache = {}
    term.search_text = build_search_text(term)
    term.save()
    ContentVersion.bump()
    return term
