# BuildLingo Platform

A rebuild of the single-file BuildLingo app as a React and Django application, with student,
instructor, and admin portals. The original app, one folder up, is unchanged.

Nothing in this folder has been deployed, and no cloud resources exist.

## Run it locally

You need Python 3.12, Node 22 or newer, PostgreSQL 14 or newer, and Redis or Valkey.

```bash
createdb buildlingo
export DATABASE_URL=postgres://localhost:5432/buildlingo
export REDIS_URL=redis://localhost:6379/0

cd backend
python3.12 -m venv .venv
.venv/bin/pip install -r requirements.txt -r requirements-dev.txt
.venv/bin/python manage.py migrate
.venv/bin/python manage.py import_legacy_content --if-empty   # 1,422 cards, about 10 seconds
.venv/bin/python manage.py seed_demo                          # fictional accounts, development only
.venv/bin/python manage.py runserver 8020
```

In a second terminal:

```bash
cd frontend
npm ci
npm run dev
```

Open <http://localhost:5180>. Demo accounts all use the password `jobsite-demo-2026`:

| Role | Email |
|---|---|
| Admin | `admin@example.com` |
| Instructor | `instructor@example.com` |
| Student | `ana@example.com`, `luis@example.com`, `mai@example.com`, `piotr@example.com` |

Every learning tool also works without an account. Emails print to the Django terminal.

## Run the tests

```bash
cd backend && .venv/bin/pytest -n auto && .venv/bin/ruff check .
cd frontend && npm run lint && npm test && npm run build
cd tests/e2e && npm ci && npm test        # needs both servers running and demo data
```

## Folders

| Folder | Contents |
|---|---|
| `backend/` | Django REST API, Celery tasks, content import |
| `frontend/` | React, TypeScript, and Vite; artwork extracted from the original app |
| `tests/e2e/` | Browser tests, including accessibility checks |
| `load-testing/` | Locust profiles from 100 to 500,000 users |
| `infrastructure/` | Terraform for AWS and notes for Heroku; never applied |
| `documentation/` | Everything listed below |

## Documentation

- [What the original app does](documentation/LEGACY_APPLICATION_AUDIT.md)
- [Requirements, traceability, and behavior changes](documentation/FUNCTIONAL_REQUIREMENTS.md)
- [System architecture](documentation/SYSTEM_ARCHITECTURE.md)
- [Database design](documentation/DATABASE_DESIGN.md)
- [Capacity planning](documentation/CAPACITY_PLANNING.md)
- [AWS and Heroku compared](documentation/CLOUD_PLATFORM_COMPARISON.md)
- [Deployment guide](documentation/DEPLOYMENT_GUIDE.md)
- [Testing strategy and results](documentation/TESTING_STRATEGY.md)
- [Security review](documentation/SECURITY_REVIEW.md)
- [Implementation checklist](documentation/IMPLEMENTATION_CHECKLIST.md)

## Sentence translation

The Live Interpreter translates full sentences with free [Argos](https://www.argosopentech.com/) models
that run on this server. Download the languages you need, each to and from English:

```bash
cd backend && .venv/bin/python manage.py download_translation_models es
```

Models are not in Git. They need about 400 MB of disk for Spanish and roughly the same memory while in
use, in each web worker. Haitian Creole and Punjabi have no free model. Set `TRANSLATION_MODELS_DIR` to keep them
elsewhere. Capacity and hosting costs in the documentation were calculated before this feature.
