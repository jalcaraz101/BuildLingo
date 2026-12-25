import pytest
from django.core.cache import cache
from django.core.management import call_command
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.classroom.models import RosterEntry


@pytest.fixture(scope="session")
def django_db_setup(django_db_setup, django_db_blocker):
    """Load the real migrated content once; each test runs in its own rolled-back transaction."""
    with django_db_blocker.unblock():
        call_command("import_legacy_content", "--if-empty", verbosity=0)


@pytest.fixture(autouse=True)
def _clear_cache():
    cache.clear()


def make_user(email, role="student", **extra):
    extra = {"first_name": email.split("@")[0].title(), "last_name": "Test", **extra}
    return User.objects.create_user(email, "correct-horse-battery", role=role, **extra)


def client_for(user=None):
    client = APIClient()
    if user:
        client.force_login(user)
    return client


@pytest.fixture
def student(db):
    return make_user("student@example.com")


@pytest.fixture
def other_student(db):
    return make_user("other@example.com")


@pytest.fixture
def instructor(db, student):
    user = make_user("teacher@example.com", "instructor")
    RosterEntry.objects.create(instructor=user, student=student)
    return user


@pytest.fixture
def admin(db):
    return make_user("boss@example.com", "admin")


@pytest.fixture
def guest(db):
    return client_for()


@pytest.fixture
def as_student(student):
    return client_for(student)


@pytest.fixture
def as_instructor(instructor):
    return client_for(instructor)


@pytest.fixture
def as_admin(admin):
    return client_for(admin)
