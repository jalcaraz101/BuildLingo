import json
from pathlib import Path

from django.core.management.base import BaseCommand
from django.db import transaction

from apps.content import models
from apps.content.services import build_search_text, snapshot
from apps.content.text import normalize

SEED = Path(__file__).resolve().parents[2] / "seed" / "legacy_content.json"
FEATURED = [
    "hammer", "scaffold", "total station", "safety harness", "formwork", "rebar", "circular saw",
    "pillow block bearing",
]  # fmt: skip


class Command(BaseCommand):
    help = "Load the vocabulary and practice content extracted from the legacy index.html."

    def add_arguments(self, parser):
        parser.add_argument("--if-empty", action="store_true", help="Do nothing if content exists.")

    @transaction.atomic
    def handle(self, *args, if_empty=False, **options):
        if models.Term.objects.exists():
            if if_empty:
                self.stdout.write("Content already loaded; nothing to do.")
                return
            # Re-importing would discard administrator edits, so only ever fill an empty database.
            self.stderr.write("Content already exists. The import only runs on an empty database.")
            return
        data = json.loads(SEED.read_text())
        models.Language.objects.bulk_create(
            models.Language(
                code=row["code"], name=row["name"], native_name=row["native"],
                speech_locale=row["locale"], position=index,
            )
            for index, row in enumerate(data["languages"])
        )  # fmt: skip
        models.Trade.objects.bulk_create(
            models.Trade(name=t["name"], slug=t["slug"], labels=t["labels"], position=t["order"])
            for t in data["trades"]
        )
        self._terms(data)
        self._practice(data)
        models.ContentVersion.bump()
        self.stdout.write(self.style.SUCCESS(f"Imported {len(data['terms'])} terms."))

    def _terms(self, data):
        trades = {trade.name: trade for trade in models.Trade.objects.all()}
        rows = data["terms"]
        models.Term.objects.bulk_create(
            models.Term(
                id=row["id"], en=row["en"], alt=row["alt"], definition=row["definition"],
                is_usage_note=row["usage_note"], trade=trades[row["trade"]], image=row["image"],
                art_kind=row["art_kind"], position=index, search_text="",
                featured_rank=FEATURED.index(name) if (name := normalize(row["en"]).strip()) in FEATURED
                else 100,
            )
            for index, row in enumerate(rows)
        )  # fmt: skip
        membership = models.Term.trades.through
        membership.objects.bulk_create(
            membership(term_id=row["id"], trade_id=trades[name].id) for row in rows for name in row["trades"]
        )
        models.TermTranslation.objects.bulk_create(
            (
                models.TermTranslation(term_id=row["id"], language=code, word=word, definition=text)
                for row in rows
                for code, (word, text) in row["tr"].items()
            ),
            batch_size=2000,
        )
        models.JobsiteNote.objects.bulk_create(
            models.JobsiteNote(
                term_id=row["id"], alias=note["alias"], usage=note["usage"], en=note["en"],
                es=note["es"], source_url=note.get("url", ""),
            )
            for row in rows
            for note in row["notes"]
        )  # fmt: skip
        models.RegionalVariant.objects.bulk_create(
            models.RegionalVariant(term_id=row["id"], **variant)
            for row in rows
            for variant in row["variants"]
        )
        ids = {row["id"] for row in rows}
        models.TermRedirect.objects.bulk_create(
            models.TermRedirect(old_id=int(old), term_id=new)
            for old, new in data["redirects"].items()
            if new in ids and int(old) not in ids
        )
        terms = list(
            models.Term.objects.select_related("trade").prefetch_related("translations", "notes", "variants")
        )
        for term in terms:
            term.search_text = build_search_text(term)
            term.baseline = snapshot(term)
        models.Term.objects.bulk_update(terms, ["search_text", "baseline"], batch_size=200)

    def _practice(self, data):
        models.Scenario.objects.bulk_create(
            models.Scenario(**row, position=index) for index, row in enumerate(data["scenarios"])
        )
        for index, row in enumerate(data["missions"]):
            items = [
                {"term_id": term_id, "description": text, "target": term_id in row["targets"]}
                for term_id, text in zip(row["ids"], row["descriptions"], strict=True)
            ]
            models.Mission.objects.create(
                title=row["title"], speaker=row["speaker"], items=items, line=row["line"],
                explanation=row["explanation"], replies=row["replies"], position=index,
            )  # fmt: skip
        for index, row in enumerate(data["lessons"]):
            lesson = models.Lesson.objects.create(
                slug=row["id"], title=row["title"], kind=row["kind"],
                description=row["description"], position=index,
            )  # fmt: skip
            models.LessonTerm.objects.bulk_create(
                models.LessonTerm(lesson=lesson, term_id=term_id, position=n)
                for n, term_id in enumerate(row["ids"])
            )
        models.InterviewTopic.objects.bulk_create(
            models.InterviewTopic(**row, position=index) for index, row in enumerate(data["interview_topics"])
        )
        models.MockInterviewPrompt.objects.bulk_create(
            models.MockInterviewPrompt(question=question, sample=sample, position=index)
            for index, (question, sample) in enumerate(data["mock_prompts"])
        )
