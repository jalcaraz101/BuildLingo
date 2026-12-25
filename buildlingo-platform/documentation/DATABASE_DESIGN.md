# Database design

PostgreSQL 14 or newer. Search uses the built-in `pg_trgm` extension.

## Entity relationships

```mermaid
erDiagram
  USER ||--o{ ROSTER_ENTRY : "instructor or student"
  USER ||--o{ ASSIGNMENT : creates
  ASSIGNMENT ||--o{ ASSIGNMENT_RECIPIENT : has
  USER ||--o{ ASSIGNMENT_RECIPIENT : receives
  ASSIGNMENT_RECIPIENT |o--o| QUIZ_ATTEMPT : "completed by"
  USER ||--o{ FEEDBACK : "writes or receives"
  USER ||--o{ QUIZ_ATTEMPT : takes
  QUIZ_ATTEMPT |o--o{ ANSWER : contains
  USER ||--o{ ANSWER : gives
  USER ||--o{ FAVORITE : saves
  USER ||--o{ REVIEW_TERM : "should review"
  USER ||--o{ LESSON_PROGRESS : has
  USER ||--o{ MISSION_COMPLETION : has
  USER ||--o| LEARNER_STATS : totals
  USER ||--o{ DAILY_ACTIVITY : "totals by day"
  USER ||--o{ TRADE_STATS : "totals by trade"
  USER |o--o{ AUDIT_LOG : acts
  TERM ||--o{ TERM_TRANSLATION : has
  TERM ||--o{ JOBSITE_NOTE : has
  TERM ||--o{ REGIONAL_VARIANT : has
  TERM ||--o{ TERM_REDIRECT : "old IDs"
  TRADE ||--o{ TERM : "primary trade"
  TRADE }o--o{ TERM : "also used in"
  LESSON ||--o{ LESSON_TERM : orders
  TERM ||--o{ LESSON_TERM : "appears in"
  TERM ||--o{ ANSWER : about
  LESSON ||--o{ LESSON_PROGRESS : tracks
  MISSION ||--o{ MISSION_COMPLETION : tracks
```

## Tables

Field-by-field definitions are in each module's `models.py`. The rules that matter most:

| Table | Purpose | Rules the database enforces |
|---|---|---|
| `user` | Everyone who signs in | Email unique regardless of case; valid role |
| `term` | One card. Keeps its original ID and `baseline`, the original values used by reset | |
| `term_translation` | Word and description per language | One per card and language |
| `term_redirect` | Old card IDs, so old saved lists still work | |
| `favorite`, `review_term` | Saved and missed cards | No duplicates |
| `quiz_attempt` | The chosen questions, score, and completion | Score can't exceed the number answered |
| `answer` | Every graded answer, never edited | One per question in an attempt |
| `learner_stats`, `daily_activity`, `trade_stats` | Running totals for dashboards | One row per person, day, or trade |
| `roster_entry` | Which instructor teaches which student | No duplicates; not yourself |
| `assignment`, `assignment_recipient` | Assigned quizzes | One topic each; one entry per student |
| `feedback` | Instructor notes | Kept without a name if the instructor is deleted |
| `site_configuration`, `page_block` | Site settings and added sections | Exactly one configuration |
| `audit_log` | Staff actions | |

## Indexes with a specific job

| Index | Serves |
|---|---|
| Trigram index on `term.search_text` | Search in any language |
| `answer (user, created_at)` | A student's recent answers |
| `quiz_attempt (user, started_at, id)` | Quiz history pages |
| `learner_stats (last_activity_at)` | "Active in 7 days" filters |
| `daily_activity (day)` | Platform activity chart |

## Migration from the original app

| Step | Command | Safety |
|---|---|---|
| Create tables | `manage.py migrate` | |
| Import all content | `manage.py import_legacy_content --if-empty` | Never overwrites a card that already exists |
| Import edits from "Download edited app" | `manage.py import_legacy_edits <file> --dry-run`, then without `--dry-run` | Shows changes first |
| Learner progress | Each person accepts an offer after signing in | Adds to the account; never removes |

The original `index.html` is only read. `test_every_legacy_card_and_translation_was_migrated` checks
all cards and translations.

## Backup, recovery, and retention

- AWS configuration: automatic backups for 14 days in production, with recovery to any point in that
  time. Heroku Standard and Premium plans provide continuous protection and rollback; the window
  depends on the plan.
- Test a restore before launch and every quarter. A backup that has never been restored is unproven.
- Deleting an account erases its learning records. An account must be disabled first.
- Expired sessions are removed daily. Nothing else is deleted automatically. **The owner needs to set
  a retention period** for student records and the audit log.

## Growth

`answer` is the only table that grows quickly. It measured 154 bytes a row including indexes after the
1,000-user load test. A steady 1,000 active users for four hours each weekday adds roughly 4 GB a
month; 50,000 adds roughly 200 GB.

| When | Then |
|---|---|
| Dashboards slow the main database | Send reports to a read replica |
| `answer` passes roughly 500 million rows | Partition it by month and archive old months. Dashboards use the running totals, so they keep working |
| Connections run short | Add a transaction pooler and set `DB_TRANSACTION_POOLING=true` |

None of these is worth doing for the first launch. At 50,000 concurrent users, partitioning is needed
within weeks, not years.
