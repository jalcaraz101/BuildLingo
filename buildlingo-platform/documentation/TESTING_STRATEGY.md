# Testing strategy

## Results on 2026-12-24

| Suite | Tool | Result |
|---|---|---|
| Backend: unit, API, permissions, migrations, security, regression | pytest, real PostgreSQL | 119 passed |
| Frontend components and logic | Vitest, Testing Library | 39 passed |
| Browser journeys and accessibility | Playwright with Chrome | 28 passed |
| Load, 100 users | Locust | 0 failures in 799 requests |
| Load, 1,000 users | Locust | 3 failures in 42,771 requests; p95 150 ms once steady |
| Lint, formatting, types, build | Ruff, Oxlint, TypeScript, Vite | Passed |
| Terraform syntax and types | `terraform validate` | Passed |
| Dependency audit | npm audit, pip-audit | One Pillow issue that this app can't reach; see SECURITY_REVIEW.md |

## Not tested

- Docker image, Compose, CI, Heroku, and AWS: written but never run
- Load above 1,000 users
- Speech, microphone, and Chrome's built-in translator on real devices
- Safari, Firefox, and Edge
- Screen readers. Automated checks find only some accessibility problems
- Accuracy of translations
- Backup and restore

## What each layer covers

| Kind | Where | Examples |
|---|---|---|
| Unit | `backend/tests`, `frontend/src/lib` | Search normalization, quiz choices, glossary |
| Integration and API | `backend/tests` | Assignment from creation to score |
| Database | `backend/tests` | Constraints; fixed number of queries on lists; running totals equal raw answers |
| Migration | `test_content.py`, `test_platform.py` | Every legacy card and translation arrives; models match migrations |
| Sign-in and permissions | `test_auth.py`, `test_administration.py`, `test_classroom.py` | Each role against each protected area |
| Security | Throughout | CSRF, account discovery, uploads, spreadsheet formulas |
| Components | `frontend/src/App.test.tsx` | Missed terms, failed saves, form errors |
| Regression against the original | `lib.test.ts`, `guest.spec.ts` | Original browser data still loads |
| End to end | `tests/e2e` | All roles, printing, phone width, WCAG A and AA rules on every page |
| Performance | `load-testing` | 100 to 500,000 user profiles |

## Problems testing found

These were fixed, and most now have a test:

- Health checks would have failed behind any load balancer, taking every server out of service.
- Celery's Redis client silently skipped certificate checks.
- Sign-ins at 10 per second slowed every other request by seconds.
- API responses weren't compressed: 543 KB is now 90 KB for one vocabulary download.
- Students with no activity showed a blank instead of 0.
- Two pages scrolled sideways on phones.
- Resetting a card changed its search text.
- Artwork captions were missing from their buttons' accessible names. Only some random cards showed it,
  so the pages with random cards were then checked 12 times each.

## Before each release

1. All CI checks pass.
2. Browser tests pass against staging.
3. If the database or a busy endpoint changed, repeat the 1,000-user load test on staging and compare.
