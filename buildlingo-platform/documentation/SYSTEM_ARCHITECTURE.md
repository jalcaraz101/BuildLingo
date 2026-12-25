# System architecture

## Overview

One Django application serves a JSON API and the built React app. PostgreSQL is the source of truth.
Redis holds only data that can be lost: cached content, session copies, rate limits, and queued jobs.

```mermaid
flowchart LR
  B[Browser: React app] -->|HTTPS, same origin| C[CDN]
  C -->|artwork and scripts: cached| B
  C -->|/api/*| W[Django and Gunicorn]
  W --> P[(PostgreSQL)]
  W --> R[(Redis or Valkey)]
  W --> S[(S3: uploaded images)]
  W -->|enqueue| R
  R --> K[Celery worker]
  K --> M[Email provider]
  K --> P
```

## Main decisions

| Decision | Reason | Alternative considered |
|---|---|---|
| One deployable app, split into Django modules | One small team; modules can be separated later if load demands it | Microservices add operations work without a present need |
| Same origin for app and API, with session cookies | HttpOnly cookies can't be stolen by scripts; disabling an account takes effect on the next request | JWTs in browser storage are readable by scripts and hard to revoke |
| Learning content is public and cached; personal data never is | Content is nearly all of the bytes and is identical for everyone | |
| Guests keep every learning tool | The original required no account | |
| The server grades signed-in answers | Instructors need scores they can trust | |
| Running totals are updated with each answer | Dashboards read a few rows instead of scanning every answer | Nightly reports would be stale |
| No WebSockets | Nothing needs live updates; the interpreter runs in the browser | |

## Backend modules

| Module | Responsibility |
|---|---|
| `core` | Site settings, page sections, audit log, errors, health checks, logging, caching |
| `accounts` | Users, roles, sign-in, passwords |
| `content` | Vocabulary, translations, lessons, conversations, import |
| `progress` | Favorites, answers, quizzes, lesson position, running totals |
| `classroom` | Rosters, assignments, feedback, analytics, reports |
| `administration` | Admin API over the other modules |

`classroom.services.visible_students()` is the only place that decides which students a person may see.

## What happens when a student answers

```mermaid
sequenceDiagram
  participant S as Student
  participant A as API
  participant D as PostgreSQL
  S->>A: POST answers (term, language, answer, attempt)
  A->>D: Begin; lock the attempt
  A->>A: Compare with the stored translation
  A->>D: Insert answer; update attempt, missed list, and running totals
  A->>D: Commit
  A-->>S: Correct or not, right answer, updated attempt
```

## Frontend component hierarchy

```mermaid
flowchart TD
  main --> ErrorBoundary --> QueryClientProvider --> Router --> ToastProvider --> SessionProvider --> LanguageProvider --> LearnerProvider --> App
  App --> Layout
  Layout --> Navigation
  Layout --> GuestImportBanner
  Layout --> Pages
  Pages --> Learn[Learning pages]
  Pages --> Account[Account pages]
  App --> Guard[RequireRole]
  Guard --> Student[Student portal]
  Guard --> Instructor[Instructor portal]
  Guard --> Admin[Admin portal]
  Learn --> TermCard --> TermArt
  TermCard --> ListenButton
  Learn --> QuizRunner --> Question
  Learn --> PageBlocks
  Student --> ProgressPanels --> Charts
  Student --> QuizRunner
  Instructor --> ProgressPanels
  Instructor --> Handout[PrintArea]
```

- `state/learner.tsx` gives pages one interface to progress. Guests use the original app's browser
  storage keys; signed-in people use the API.
- Pages load on demand. The first script is about 98 KB compressed.

## Caching

| Data | Where | Lifetime |
|---|---|---|
| Scripts and styles (names contain a hash) | Browser and CDN | Permanent |
| Artwork | Browser and CDN | One day or more |
| Vocabulary, lessons, coverage | Browser, CDN, Redis | 60 seconds, then rechecked with an ETag. Admin edits change the version |
| Personal data | Not cached | |

## When something fails

| Failure | Effect |
|---|---|
| Redis | Sessions and content come from PostgreSQL, so pages are slower. Rate limiting pauses. New emails can't be queued |
| PostgreSQL | API returns errors; pages already open keep working for guests. Readiness check fails and alarms |
| Worker | Emails wait in the queue; learning is unaffected |
| S3 | Replacement images fail to load; original artwork is unaffected |
| Email provider | The worker retries five times with increasing delays |
| One web instance | The load balancer stops using it |

If PostgreSQL is unavailable, web instances are deliberately not restarted, because restarting them
would slow recovery.
