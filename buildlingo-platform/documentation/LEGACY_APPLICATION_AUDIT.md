# Legacy application audit

The original BuildLingo is a static, browser-only app. It has no server, database, accounts, or API.
This audit is based on reading its source and running it in Chrome. No legacy file was changed.

## Files

| File | Purpose |
|---|---|
| `index.html` | The whole app: 40.6 MB, 5,999 lines, with styles, scripts, content, and 1,385 embedded images (about 36 MB) |
| `manifest.webmanifest`, `favicon.ico`, `icons/` | Home-screen icon and app name. There is no service worker, so the app does not work offline unless the browser has it cached |

## Content

| Item | Count |
|---|---|
| Vocabulary cards | 1,422 |
| Trades | 29 |
| Languages, each with a word and description for every card | 15 |
| Cards whose description is only a shared usage note | 908 |
| Cards with jobsite lingo notes / regional Spanish variants | 13 / 17 |
| Old card IDs that redirect to current ones | 191 |
| Conversations (jobsite, foreman, apprenticeship) | 16, 8, 6 |
| Jobsite missions | 7 |
| Apprentice lessons | 4 |
| Interview topics / mock interview prompts | 7 / 8 |

## Screens and behavior

| Screen | What it does |
|---|---|
| Dictionary | Accent-insensitive search across all languages; trade, vocabulary type, and region filters; eight cards per page; speech; saved cards |
| One trade. Many languages. | Bilingual conversations and picture-based missions, with a review list |
| Live Interpreter | Dictation, exact glossary matches, Chrome's built-in translator, Google Translate link, automatic turn-taking |
| Trade Learning, Flashcards | Card decks by trade |
| Practice Quizzes, Practice Missed Terms | Endless multiple choice; wrong answers are kept per language until answered correctly |
| Instructor Mode, Print Packs | Handouts, written and multiple-choice assessments, answer keys, illustrated packs |
| Start Here for Apprentices | Lessons with resume, five-question quizzes, foreman and interview practice |
| Favorites, Languages, Help, Resources | Saved cards, coverage table, guides, outside references |
| Vocabulary Database, Admin Controls | CSV exports, card editor, layout, menu text, page sections, source editor, "Download edited app" |

## Where data lives

Everything a person does stays in one browser.

| Storage | Contents |
|---|---|
| localStorage `buildlingoSaved`, `bl.quiz.missed.<language>`, `buildlingoMissionReview` | Saved, missed, and mission-review cards |
| localStorage `bl.apprentice.*`, `bl.learning.last`, `bl.flashcards.category` | Lesson position, scores, last activity |
| localStorage `bl.ui.*`, `buildlingo.interpreter.preferences` | Language and display choices |
| localStorage `bl.admin.design.v1`, `bl.admin.visual.v1`; IndexedDB `BuildLingoCardEdits`, `BuildLingoVisualEdits` | Admin edits |

External services: Google Translate (only when the person follows the link), YouTube (only for added
videos), and the browser's own speech services.

## Problems the rebuild addresses

| Problem | Effect |
|---|---|
| **The admin area has no security.** Clicking the logo five times unlocks it. | Anyone can open it. Edits only affect their own browser, so the damage is limited, but nothing in it can be treated as private |
| Admin edits are saved in one browser | Clearing browser data loses them; publishing means downloading and re-uploading a 40 MB file |
| Learner progress is saved in one browser | Progress is lost on a new phone, and instructors can't see it |
| Answer keys and grading run in the browser | Anyone can read the answers, and scores can't be trusted |
| Every visit starts with a 40.6 MB page | Slow and costly on mobile data |
| One file holds everything | Changes are hard to review, test, or undo |

## Questions only the owner can answer

These don't block the rebuild. Each has a safe default.

1. **Has anyone made admin edits in their own browser?** If so, use "Download edited app" there before
   retiring the old app, then import the file (see the deployment guide).
2. **Who may use the CITF name and logo** on a public site? The rebuild keeps the existing branding.
3. **Were the translations professionally reviewed?** The app itself warns that they are not certified.
4. **How long should student records be kept?** Nothing is deleted automatically today.
