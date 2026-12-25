"""Load tests for the BuildLingo API.

Each simulated person signs in, then behaves like a learner: mostly answering quiz questions, with
searches, progress checks, and a few instructors reading reports. Static files are excluded, because
in production a CDN serves them.

    locust -f load-testing/locustfile.py --headless --host http://localhost:8021 --load-profile 100

Prepare accounts first with `manage.py seed_load_test`, and raise THROTTLE_* on the target: every
simulated person shares this machine's address. Never point this at a system you don't own.
"""

import os
import random

import requests
from locust import FastHttpUser, LoadTestShape, between, events, task

PASSWORD = os.environ.get("LOAD_TEST_PASSWORD", "load-test-only-2026")
ACCOUNTS = int(os.environ.get("LOAD_TEST_ACCOUNTS", "1000"))
LANGUAGES = ["es", "es", "es", "pt", "zh", "vi", "pl", "ht"]
SEARCHES = ["stud", "martillo", "concrete", "ladder", "safety", "tape", "viga", "drywall", "saw", "level"]

# Name: (stages of (seconds from start, users, users started per second)). Each profile ramps through
# the ones before it, so a failure shows where the limit is.
PROFILES = {
    "smoke": [(30, 10, 10)],
    "100": [(60, 100, 10)],
    "1000": [(60, 100, 10), (300, 1_000, 5), (540, 1_000, 5)],
    "10000": [(120, 1_000, 50), (420, 10_000, 100), (1_020, 10_000, 100)],
    "50000": [(300, 10_000, 100), (900, 50_000, 200), (1_800, 50_000, 200)],
    "100000": [(300, 10_000, 200), (900, 50_000, 300), (1_500, 100_000, 300), (2_400, 100_000, 300)],
    "500000": [
        (600, 50_000, 300), (1_200, 100_000, 300), (2_400, 250_000, 500),
        (3_600, 500_000, 500), (5_400, 500_000, 500),
    ],
}  # fmt: skip


@events.init_command_line_parser.add_listener
def add_profile(parser):
    parser.add_argument("--load-profile", choices=list(PROFILES), default="smoke")


TERM_IDS = []


@events.test_start.add_listener
def load_term_ids(environment, **_):
    response = requests.get(f"{environment.host}/api/v1/content/vocabulary/?lang=es", timeout=30)
    TERM_IDS[:] = [term["id"] for term in response.json()]


class Profile(LoadTestShape):
    def tick(self):
        for end, users, rate in PROFILES[self.runner.environment.parsed_options.load_profile]:
            if self.get_run_time() < end:
                return users, rate
        return None


class Person(FastHttpUser):
    abstract = True
    # Time spent reading, listening, and thinking between requests.
    wait_time = between(5, 15)
    email = ""

    def on_start(self):
        self.client.get("/api/v1/auth/me/", name="auth/me")
        self.send("POST", "auth/login/", {"email": self.email, "password": PASSWORD})

    def send(self, method, path, body, name=None):
        token = next((cookie.value for cookie in self.client.cookiejar if cookie.name == "csrftoken"), "")
        headers = {"X-CSRFToken": token, "Referer": self.host}
        return self.client.request(
            method, f"/api/v1/{path}", json=body, headers=headers, name=name or path.rstrip("/")
        )


class Student(Person):
    weight = 97

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.email = f"load-{random.randrange(ACCOUNTS)}@load.example.com"
        self.language = random.choice(LANGUAGES)

    @task(10)
    def answer(self):
        body = {"term_id": random.choice(TERM_IDS), "language": self.language, "answer": "guess"}
        self.send("POST", "progress/answers/", body)

    @task(3)
    def search(self):
        self.client.get(
            f"/api/v1/content/terms/?q={random.choice(SEARCHES)}&lang={self.language}", name="content/terms?q"
        )

    @task(2)
    def browse(self):
        self.client.get(f"/api/v1/content/terms/?page={random.randint(1, 50)}", name="content/terms?page")

    @task(1)
    def progress(self):
        self.client.get("/api/v1/progress/summary/", name="progress/summary")

    @task(1)
    def quiz(self):
        body = {"language": self.language, "trade": "framing", "count": 10}
        self.send("POST", "progress/attempts/", body)

    @task(1)
    def favorite(self):
        self.send("PUT", f"progress/favorites/{random.choice(TERM_IDS)}/", {}, name="progress/favorites/[id]")


class Instructor(Person):
    weight = 3
    email = "load-instructor@load.example.com"

    @task(3)
    def students(self):
        page = random.randint(1, 5)
        self.client.get(f"/api/v1/classroom/students/?page={page}", name="classroom/students")

    @task(1)
    def analytics(self):
        self.client.get("/api/v1/classroom/analytics/", name="classroom/analytics")
