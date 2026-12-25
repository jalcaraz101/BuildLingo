import os

from django.contrib.auth.hashers import make_password
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from apps.accounts.models import User
from apps.classroom.models import RosterEntry

DOMAIN = "load.example.com"


class Command(BaseCommand):
    help = "Create accounts for load tests. Requires ALLOW_LOAD_TEST_DATA=yes, so production stays safe."

    def add_arguments(self, parser):
        parser.add_argument("--students", type=int, default=1000)
        parser.add_argument("--password", default="load-test-only-2026")

    @transaction.atomic
    def handle(self, *args, students, password, **options):
        if os.environ.get("ALLOW_LOAD_TEST_DATA") != "yes":
            raise CommandError("Set ALLOW_LOAD_TEST_DATA=yes on a disposable database first.")
        # One shared hash: hashing each password separately would take hours for large runs.
        shared = {"password": make_password(password), "last_name": "Load"}
        User.objects.bulk_create(
            (
                User(email=f"load-{index}@{DOMAIN}", first_name=f"Student {index}", **shared)
                for index in range(students)
            ),
            batch_size=2000,
            ignore_conflicts=True,
        )
        instructor, _ = User.objects.get_or_create(
            email=f"load-instructor@{DOMAIN}",
            defaults={"first_name": "Instructor", "role": "instructor", **shared},
        )
        roster = User.objects.filter(email__endswith=f"@{DOMAIN}", role="student")[:200]
        RosterEntry.objects.bulk_create(
            (RosterEntry(instructor=instructor, student=student) for student in roster), ignore_conflicts=True
        )
        self.stdout.write(self.style.SUCCESS(f"Ready: {students} students and one instructor."))
