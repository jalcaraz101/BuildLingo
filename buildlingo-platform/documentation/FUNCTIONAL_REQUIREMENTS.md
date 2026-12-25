# Functional requirements and traceability

## Roles

| | Guest | Student | Instructor | Admin |
|---|---|---|---|---|
| Dictionary, practice, interpreter, lessons, help | Yes | Yes | Yes | Yes |
| Progress saved to an account | In the browser only | Yes | Yes | Yes |
| Take assignments, read feedback | | Own | | |
| Handouts and answer keys | | | Yes | Yes |
| See student progress and export reports | | Own | Own roster | Everyone |
| Create assignments, write feedback | | | Own roster | |
| Accounts, rosters, cards, site settings, audit log, Resources link | | | | Yes |

The API enforces every rule. Hiding a menu item is only a convenience.

## Traceability matrix

Tests named `test_*` are in `backend/tests`. "e2e" tests are in `tests/e2e`; "UI" tests are in
`frontend/src`. API paths start with `/api/v1/`.

| Existing HTML | React component | Django logic | Database model | API endpoint | Automated test |
|---|---|---|---|---|---|
| Dictionary: search, filters, pages | `DictionaryPage`, `TermCard` | `content.views.TermListView` | `Term`, `TermTranslation`, `RegionalVariant` | `GET content/terms/` | `test_search_matches_any_language_and_ignores_accents`, `test_filters`; e2e "searches, filters" |
| Card artwork and enlarged view | `TermArt` | Static files; `content.images` | `Term.image`, `custom_image` | `/art/…`, `/media/…` | e2e "searches, filters" |
| Speech buttons | `ListenButton`, `lib/speech` | None (browser) | None | None | Not automated: depends on device voices |
| Saved terms, Favorites | `DictionaryPage`, `state/learner` | `FavoriteView` | `Favorite` | `PUT/DELETE progress/favorites/<id>/` | `test_favorites`; UI "browse and save" |
| Display language, swap | `state/language`, `Layout` | `MeView` | `User.display_language` | `PATCH auth/me/` | e2e "switches display language" |
| Conversations | `ConversationPractice` | `PracticeView` | `Scenario` | `GET content/practice/` | `test_practice_bundle_counts` |
| Jobsite missions, terms to review | `MissionPractice` | `MissionReviewView`, `MissionCompleteView` | `Mission`, `ReviewTerm`, `MissionCompletion` | `POST progress/mission-review/`, `POST progress/missions/<id>/complete/` | `test_mission_review_and_completion`; UI "complete a mission" |
| Live Interpreter | `InterpreterPage`, `lib/interpreter`, `lib/glossary` | `GlossaryView` | `Term`, `TermTranslation` | `GET content/glossary/`, `POST content/translate/` | UI "Glossary", "Interpreter"; `test_translation.py`; e2e "interprets". Microphone not automated |
| Trade Learning | `TradePage`, `QuizRunner` | `quizzes.start_attempt` | `QuizAttempt` | `POST progress/attempts/` | `test_attempt_needs_exactly_one_topic` |
| Flashcards | `FlashcardsPage` | `VocabularyView` | `Term` | `GET content/vocabulary/` | e2e accessibility |
| Practice Quizzes | `QuizPage`, `Question` | `services.record_answer` | `Answer`, `LearnerStats`, `TradeStats`, `DailyActivity` | `POST progress/answers/` | `test_server_grades_answers_and_maintains_missed_list`; UI "build a missed list" |
| Practice Missed Terms | `MissedPage` | `services.record_answer` | `ReviewTerm` | `GET progress/state/` | Same as above |
| Apprentice lessons and quick quiz | `ApprenticePage` | `LessonCardView`, `start_attempt` | `Lesson`, `LessonProgress` | `PUT progress/lessons/<lesson>/<language>/` | `test_lesson_position_and_resume`; e2e "studies a lesson" |
| Continue learning | `ContinueLearning` | `ResumeView` | `LearnerStats.resume` | `PUT progress/resume/` | `test_lesson_position_and_resume` |
| Foreman talks, interviews, mock interview | `ConversationPractice`, `InterviewPractice` | `PracticeView` | `Scenario`, `InterviewTopic`, `MockInterviewPrompt` | `GET content/practice/` | `test_practice_bundle_counts` |
| Instructor Mode handouts and keys | `HandoutsPage` | Route guarded by role | `Term` | `GET content/vocabulary/` | e2e "answer key matches"; UI "never prints a distractor" |
| Instructor Print Packs | `PrintPacksPage` | Route guarded by role | `Term`, `Scenario` | `GET content/vocabulary/` | e2e "answer key matches" |
| Languages coverage | `LanguagesPage` | `MetaView` | `Language` | `GET content/meta/` | `test_glossary_and_meta` |
| Help, manual, Resources | `HelpPage`, `ResourcesPage` | None | None | None | e2e accessibility |
| Database counts and CSV exports | `CardsPage`, `OverviewPage` | `VocabularyExportView`, `ArtworkExportView` | `Term` | `GET admin/export/*.csv` | `test_vocabulary_export` |
| Card editor, image, reset | `CardsPage` | `administration` term views | `Term.baseline` | `PATCH admin/terms/<id>/`, `POST …/reset/` | `test_edit_and_reset_card`, `test_image_upload_is_validated_and_reencoded`; e2e "edits a card" |
| Layout, menu text, hidden items | `SitePage` | `SiteSettingsView` | `SiteConfiguration` | `PATCH admin/site/` | `test_site_settings` |
| Page sections (nine types) | `SitePage`, `PageBlocks` | Block views | `PageBlock` | `admin/blocks/` | `test_block_validation`; e2e "page section" |
| Open admin with five clicks on the logo | `Wordmark` in `Layout`, `LoginPage` | Role permissions | `User.role` | `POST auth/login/` | UI and e2e "five clicks"; `test_only_admins_reach_admin_endpoints` |

### New features

| Feature | React component | API endpoint | Automated test |
|---|---|---|---|
| Registration, sign-in, password reset | `AccountPages` | `auth/*` | `test_auth.py`; e2e "a new student registers" |
| Move browser progress into an account | `GuestImportBanner` | `POST progress/import/` | `test_guest_import_merges_and_follows_redirects` |
| Student dashboard | `ProgressPage` | `GET progress/summary/` | `test_rollups_match_raw_answers` |
| Assignments | `AssignmentsPage` (both portals) | `classroom/assignments/`, `classroom/my/assignments/` | `test_assignment_lifecycle`; e2e "assigns a quiz" |
| Feedback | `StudentPage`, `ProgressPage` | `classroom/students/<id>/feedback/` | `test_feedback` |
| Class analytics and report | `StudentsPage` | `classroom/analytics/`, `classroom/report.csv` | `test_analytics_excludes_other_students` |
| Accounts, rosters, audit log | `UsersPage`, `RosterPage`, `AuditPage` | `admin/users/`, `admin/roster/`, `admin/audit/` | `test_administration.py` |

## Changes from the original

Please review these. Each is deliberate, and none removes learning content.

| Original | Now | Why |
|---|---|---|
| Anyone can open Instructor Mode and answer keys | Instructors and admins only | Answer keys shouldn't be public to students taking the assessment |
| Phones send every interpreter message to Google Translate | Translated in the app by BuildLingo's own server and read aloud; Google is the fallback | Phone browsers have no built-in translator |
| Five clicks on the logo open admin | Same five clicks. `FIVE_CLICK_ADMIN_EMAIL` decides whether they open admin directly (the local default) or ask for a password (the production default) | Edits now change the app for everyone and admins can read student records. See SECURITY_REVIEW.md before enabling it on a public address |
| Admin edits stay in one browser | Saved for everyone, recorded, and reversible | |
| Raw source editor and "Download edited app" | Removed | Editing live source would let one mistake or stolen account break the site. Code changes go through review |
| Click directly on the page to edit it, with undo and redo | Forms for text, layout, menu, and sections; undo for a deleted section, reset for a card | Direct page editing depended on the single-file design |
| Any text on a page could be restyled or replaced | Menu labels, page titles, and filter labels can be replaced per language | Same reason |
| Changing display language and practice language were linked both ways | Choosing a display language also sets practice; changing practice leaves the display alone | Lets a learner practice one language while reading menus in another |
| Lesson scores | Scores earned before signing in stay in that browser | They were graded in the browser and can't be verified |

New screens (accounts, dashboards, assignments, admin) are in English only. The original translated
menu and filter text is still used everywhere it existed.

## Limits

- "Class" means an instructor's roster. There are no separate named classes or terms.
- Daily totals use UTC days.
- Assignments are vocabulary quizzes. Students can't upload documents.
