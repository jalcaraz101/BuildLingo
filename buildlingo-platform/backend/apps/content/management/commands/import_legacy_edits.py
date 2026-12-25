import base64
import json
import re
from pathlib import Path

from django.core.files.base import ContentFile
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from apps.content.images import clean_image
from apps.content.models import Term, Trade
from apps.content.services import update_term


class Command(BaseCommand):
    help = (
        "Apply card edits from a legacy 'Download edited app' HTML file. Edits made in the old "
        "admin screen live only in that browser until they are downloaded this way."
    )

    def add_arguments(self, parser):
        parser.add_argument("html_file", type=Path)
        parser.add_argument("--dry-run", action="store_true")

    @transaction.atomic
    def handle(self, *args, html_file, dry_run=False, **options):
        source = html_file.read_text(encoding="utf-8")
        match = re.search(
            r'<script type="application/json" id="embeddedCardEdits">(.*?)</script>', source, re.S
        )
        if not match:
            raise CommandError("This file has no embedded card edits.")
        edits = json.loads(match.group(1))
        applied = 0
        for term_id, edit in edits:
            term = Term.objects.select_related("trade").filter(pk=term_id).first()
            trade = Trade.objects.filter(name=edit.get("category")).first()
            if term is None or trade is None:
                self.stderr.write(f"Skipped card {term_id}: unknown card or trade.")
                continue
            self.stdout.write(f"{term_id}: {term.en} -> {edit['en']}")
            if dry_run:
                continue
            data = {
                "en": edit["en"],
                "alt": edit["alt"],
                "definition": edit["definition"],
                "trade": trade,
                "words": {"es": edit["es"], **edit.get("words", {})},
                "definitions": edit.get("definitions", {}),
            }
            image = re.fullmatch(r"data:image/\w+;base64,(.+)", edit.get("image") or "")
            if image:
                upload = ContentFile(base64.b64decode(image.group(1)), name="legacy")
                data["custom_image"] = clean_image(upload)
            update_term(term, data)
            applied += 1
        self.stdout.write(self.style.SUCCESS(f"Applied {applied} of {len(edits)} edits."))
