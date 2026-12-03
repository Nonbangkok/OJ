# Lessons (Learn) MVP — design

Status: draft for owner review (2026-11-20). Figma: `https://www.figma.com/design/ey0aqI2WZDWPuOODm2k6at/Grader-Design`, page "Lessons MVP · Review" — local Color variables (Light/Dark from `index.css`), components (Icon/*, StatusMark, StripSegment, Button, NavItem, LessonRow, Sidebar Student/Staff), screens (Learn home, Track, Lesson, Lesson mobile, Manage › Lessons) and spec frames (Architecture & flows, Database, API, Files & tests).

## 1. Intent

A USACO-Guide-style learning section inside the grader: ordered tracks → modules → lessons, each lesson a written explanation (Thai, math, C++/Python code) that ends in practice problems judged by our own grader. A student always sees where they are and what is left.

## 2. Goals, non-goals

Goals (MVP)
- Read lessons on `/learn` in PUBLIC mode as a guest, like problem statements.
- Each lesson links to problems in our grader with the user's live status (solved / attempted / not tried) and best testcase strip.
- "Mark as complete" per lesson; per-track and per-module progress.
- Content is authored as Markdown in git, reviewed by PR, imported as one ZIP bundle by staff.

Non-goals (later)
- Run code with custom input, quizzes, interactive visualizations, in-browser lesson editor, prerequisite locking, comments, external-judge problems.
- ~~Lesson search in ⌘K~~ — shipped with the Spotlight palette (#61, `backend/services/searchIndexService.ts`): lessons are searchable by title, with completion; section titles are not indexed yet.

Anti-goals
- No XP for reading (XP stays "solve problems" only; reading is trivially farmable).
- No copying or translating USACO Guide text; content is our own.

## 3. Decisions

| # | Decision | Why |
|---|---|---|
| D1 | Content lives in the public `Nonbangkok/CP-Author` repo under `lessons/`, built into `lessons-bundle.zip` | Same model as `header-problems/`: versioned, PR review, CI can check links. No authoring UI to build. |
| D2 | Import is all-or-nothing in one transaction, upsert by **slug** | Slugs are the stable identity, so progress survives re-imports. |
| D3 | Markdown → HTML at **import** time with `@oj/statement-renderer` (compile + sanitize + math), HTML stored | Reuses the sanitizer the statements already trust; reads are a single row fetch. |
| D4 | Lesson directives are preprocessed into whitelisted `data-*` markup before compile | Keeps the sanitizer the boundary; no inline script (CSP). |
| D5 | Problem status is **derived** (rewards + submissions), only lesson completion is stored | Single source of truth, like XP. |
| D6 | Lesson problems that are hidden or sit in a running contest render as "unavailable" | `GET /problems/:id` 404s those for non-staff; a lesson must not leak or break. |
| D7 | Code highlight uses the existing `highlight.js` + `styles/codeHighlight.css` | Already themed for light/dark. |
| D8 | UI in English, lesson content in casual Thai | Owner decision 2026-11-20 (§10). |

## 4. Content format (CP-Author `lessons/`, bundle format 1)

Lesson metadata lives in JSON next to the Markdown (no YAML front matter, so the backend needs no YAML parser and every field is validated by one Zod schema). Array order is display order.

```
manifest.json                       { "format": 1, "sourceCommit": "a1b2c3d", "tracks": ["foundations", ...] }
foundations/track.json              { "slug": "foundations", "title": "Foundations", "description": "...", "modules": ["01-complexity", ...] }
foundations/01-complexity/module.json
  { "slug": "complexity", "title": "Complexity", "summary": "...",
    "lessons": [ { "slug": "prefix-sums", "title": "Prefix Sums", "summary": "...", "minutes": 12,
                   "file": "prefix-sums.md",
                   "problems": [ { "id": "P0142", "role": "example" }, { "id": "P0150", "role": "practice" } ],
                   "assets": ["figure-1.png"] } ] }
foundations/01-complexity/prefix-sums.md
foundations/01-complexity/assets/figure-1.png
```

Rules (enforced by `services/lessonBundleReader.ts`): a track folder equals its slug; slugs are lowercase kebab-case ≤ 64; lesson slugs are unique across the whole bundle; strict JSON (unknown keys are errors); assets are .png/.jpg/.jpeg/.webp/.gif checked by magic bytes; every file in the ZIP must be referenced (macOS junk ignored); limits in `constants/lessons.ts` (25 MiB upload, 64 MiB inflated, 200 KB per lesson, 2 MiB per asset, 500 lessons). All content problems are collected with their path so a dry run lists them together.

Markdown body: GFM + `$…$` / `$$…$$` math (KaTeX at import), images as `![alt](assets/figure-1.png)` (must be listed in `assets`). Directives start at column 0, nest up to 3 deep, and are ignored inside fenced code:

| Source | Stored HTML |
|---|---|
| `:::hint [title]` … `:::` | `<details data-lesson="hint"><summary>Hint</summary><div data-lesson="body">` |
| `:::solution [problemId]` … `:::` | `<details data-lesson="solution" data-problem="…"><summary>Solution</summary>…` (collapsed, no gate) |
| `:::note [title]` / `:::warning [title]` … `:::` | `<aside data-lesson="callout" data-tone="note|warning">` |
| `:::tabs` with fenced `cpp` / `python` blocks … `:::` | `<div data-lesson="code-tabs">` |
| `:::problem P0150` (one line) | `<div data-lesson="problem" data-problem="P0150"></div>` — hydrated into a problem card |

Directive lines become placeholder paragraphs before the statement compiler/sanitizer runs and are swapped for the fixed markup above afterwards, so author text never reaches an attribute except a pattern-checked problem id or an escaped title. `h2`/`h3` get an id derived from the heading text: `sec-` then lowercase letters (Thai kept), digits and single dashes, at most 80 characters after the prefix, `-2`/`-3` for repeats. The prefix keeps a heading such as "Root" from taking an id the page itself uses (`root`, `learn-tracks`). The headings form the stored TOC; a TOC entry's text reads a formula from its TeX source (`$O(N^2)$` → `O(N^2)`, `\frac{\sqrt{n}}{2}` → `√n/2`), never from KaTeX's glyph tree. Ids are built from that text, so changing `texToPlainText` changes the ids of headings with math. The content hash includes `LESSON_RENDERER_VERSION` (`constants/lessons.ts`, bumped whenever the stored HTML/TOC of an unchanged source would differ), so a renderer change shows the lessons as changed in the dry run. Images keep the `{{ASSET_BASE}}` placeholder; the client replaces it with `/api/learn/lessons/<slug>/assets`. Every problem id named by a directive must also be listed in the lesson's `problems` (so the page can build its card from the problem list), and every listed id must exist in the target grader (checked at import).

## 5. Database (migration `0030LessonsSchema.ts`)

```sql
CREATE TABLE lesson_tracks (
  id SERIAL PRIMARY KEY,
  slug VARCHAR(64) NOT NULL UNIQUE,
  title VARCHAR(200) NOT NULL,
  description TEXT,
  position INT NOT NULL,
  is_visible BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE lesson_modules (
  id SERIAL PRIMARY KEY,
  track_id INT NOT NULL REFERENCES lesson_tracks(id) ON DELETE CASCADE,
  slug VARCHAR(64) NOT NULL,
  title VARCHAR(200) NOT NULL,
  summary TEXT,
  position INT NOT NULL,
  UNIQUE (track_id, slug)
);

CREATE TABLE lessons (
  id SERIAL PRIMARY KEY,
  module_id INT NOT NULL REFERENCES lesson_modules(id) ON DELETE CASCADE,
  slug VARCHAR(64) NOT NULL UNIQUE,
  title VARCHAR(200) NOT NULL,
  summary TEXT,
  position INT NOT NULL,
  reading_minutes INT NOT NULL DEFAULT 5 CHECK (reading_minutes > 0),
  source_md TEXT NOT NULL,
  content_html TEXT NOT NULL,
  toc JSONB NOT NULL DEFAULT '[]',     -- [{ id, text, level }]
  content_hash CHAR(64) NOT NULL,       -- sha256 of source + assets, drives "changed" in dry run
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_lessons_module ON lessons(module_id, position);

CREATE TABLE lesson_assets (
  lesson_id INT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  name VARCHAR(128) NOT NULL,
  mime_type VARCHAR(64) NOT NULL,
  data BYTEA NOT NULL,
  PRIMARY KEY (lesson_id, name)
);

CREATE TABLE lesson_problems (
  lesson_id INT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  problem_id VARCHAR(50) NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
  position INT NOT NULL,
  role VARCHAR(16) NOT NULL CHECK (role IN ('example', 'practice', 'challenge')),
  PRIMARY KEY (lesson_id, problem_id)
);
CREATE INDEX idx_lesson_problems_problem ON lesson_problems(problem_id);

CREATE TABLE lesson_progress (
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lesson_id INT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, lesson_id)
);

CREATE TABLE lesson_imports (
  id SERIAL PRIMARY KEY,
  imported_by INT REFERENCES users(id) ON DELETE SET NULL,
  bundle_sha256 CHAR(64) NOT NULL,
  source_commit VARCHAR(64),            -- from the bundle manifest
  added INT NOT NULL, changed INT NOT NULL, removed INT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

Notes
- Removing a lesson from the bundle deletes it (and its progress, by cascade). The dry run lists removals with the number of users whose progress goes with them; the import needs `confirmRemovals=true` when that number is > 0.
- `problems(id)` FK: an import that references a missing problem fails validation (400) before any write.
- Derived per-user problem status: solved = row in `user_problem_rewards`; attempted = any row in `submissions`; best strip = existing best-submission query used by the Problems list.

## 6. Backend

Files
- `migrations/0030LessonsSchema.ts` (+ `migrations/index.ts`)
- `constants/lessons.ts` — `LESSON_LIMITS` (bundle 25 MiB, ≤ 500 lessons, ≤ 200 KB markdown per lesson, ≤ 2 MiB per asset, slug regex), `LESSON_PROBLEM_ROLES`
- `schemas/requestSchemas.ts` — `lessonSlugParams`, `trackSlugParams`, `lessonProgressBody`, `lessonImportQuery`
- `services/lessonMarkdown.ts` — directive preprocessing, `compileStatementSource` + `renderStatementMath`, TOC extraction (pure, unit-tested)
- `services/lessonBundleReader.ts` — ZIP read via `utils/zipEntryReader.ts` (real inflated bytes), manifest/track/module JSON (Zod), asset sniffing, rendering, content hash
- `services/lessonImportService.ts` — validate → diff (dry run) → `db.withTransaction` upsert by slug, delete missing, write `lesson_imports`
- `services/lessonQueryService.ts` — tracks overview (+ next lesson to continue), track detail, lesson detail with problem statuses, assets, and mark / unmark complete (idempotent)
- `controllers/lessonController.ts`, `controllers/adminLessonController.ts`, registered in `app.ts`

API (behind nginx `/api`)

| Method | Route | Auth | Returns |
|---|---|---|---|
| GET | `/learn/tracks` | `requirePublicAccess` | tracks with modules count, lessons count, user's completed count |
| GET | `/learn/tracks/:trackSlug` | `requirePublicAccess` | track + modules + lessons (title, minutes, completed, problems solved/total) |
| GET | `/learn/lessons/:lessonSlug` | `requirePublicAccess` | lesson html, toc, breadcrumb, prev/next, problems `[{ id, title, difficulty, role, status, bestStrip, available }]`, completed |
| GET | `/learn/lessons/:lessonSlug/assets/:name` | `requirePublicAccess` | asset bytes (`Cache-Control`, `X-Content-Type-Options: nosniff`) |
| PUT | `/learn/lessons/:lessonSlug/progress` | `requireAuth` | `{ completed: boolean }` → `{ completed, completedAt }` |
| GET | `/learn/problems/:problemId/lessons` | `requirePublicAccess` | `{ lessons: [{ trackSlug, trackTitle, lessonSlug, lessonTitle, role }] }` in curriculum order (the problem page's "Learn:" link); non-staff: visible tracks only, empty for a hidden / contest problem |
| GET | `/admin/lessons` | `requireStaffOrAdmin` | tracks/lessons table + last 20 imports |
| POST | `/admin/lessons/import?dryRun=1` | `requireStaffOrAdmin` | multipart `bundle` (memory, 25 MiB) → diff `{ added[], changed[], removed[{slug, usersWithProgress}], errors[] }` |
| POST | `/admin/lessons/import` | `requireStaffOrAdmin` | same body (+ `confirmRemovals`, `hideNewTracks` — default on: tracks the bundle adds are created hidden; existing tracks keep their visibility) → applies, returns import id + counts |
| PATCH | `/admin/lessons/tracks/:id` | `requireStaffOrAdmin` | `{ isVisible }` |

Rules
- Hidden tracks 404 for non-staff on every `/learn` route (like hidden contests).
- `available=false` for a problem that is hidden or attached to a running/scheduled contest; the row shows no title for non-staff (no leak of contest problem names).
- Import refused (409) while maintenance mode or a database import runs.
- Guests get `status: null` and `completed: null`.

## 7. Frontend

Routes (`App.tsx`, AppShell)
- `/learn` → `pages/learn/LearnHome.tsx`
- `/learn/:trackSlug` → `pages/learn/TrackPage.tsx`
- `/learn/:trackSlug/:lessonSlug` → `pages/learn/LessonPage.tsx`
- `/admin/lessons` → `features/admin/lessons/LessonsAdminPage.tsx`

Sidebar: "Learn" item in Practice (between Home and Problems); Manage → "Lessons" for staff. Mobile tab bar: Learn replaces nothing — it goes under More in MVP.

Components (`features/learn/`)
- `TrackCard` (title, description, ProgressBar, `8 / 14 lessons`, Continue link)
- `ContinueLesson` (first incomplete lesson of the most recently touched track; once that track is done, of the next track in order, then of any visible track; guests see "Start here" with the first track)
- `ModuleSection` → `LessonRow` (StatusMark done / not started, title, minutes, `2/4 solved`)
- `LessonContent` — renders server HTML; a small effect hydrates `data-lesson` nodes: code tabs (highlight.js), problem cards, spoiler `details` analytics-free
- `LessonToc` (on this page, sticky right rail above 1100px; at ≤ 1100px a collapsed `<details>` "On this page · N" above the text, with the module's progress kept on one line under it — **done** 2026-12; choosing a section writes `#id` to the URL with `history.replaceState`, and a link with a hash opens at that section)
- `LessonProblemTable` (StatusMark, id mono, title, role chip, difficulty, TestcaseStrip; unavailable rows greyed)
- `LessonFooter` (Mark as complete toggle, prev / next)
- `services/learnService.ts` (typed client, covered by the 85/90 coverage gate), `hooks/useLesson.ts`
- Admin: `LessonImportPanel` (FileDrop → dry-run diff table → Confirm import), `LessonImportHistory`

Reused: PageHeader, ProgressBar, StatusMark, TestcaseStrip, DataTable, FileDrop, ConfirmDialog, EmptyState, InlineError, tokens in `index.css`.

## 8. Tests

- Backend: `lessonMarkdown` unit tests (directives, sanitizer keeps only whitelisted `data-*`, TOC), bundle reader limits (zip bomb, path traversal, oversize), import integration (dry run diff, transaction rollback on missing problem, removal confirmation, progress survives re-import), query visibility (hidden track 404, contest problem unavailable, guest nulls), progress idempotency.
- Frontend: learnService tests (coverage gate), LessonPage render (hydrated tabs, spoiler closed by default, unavailable row), visual baselines for `/learn` and a lesson (desktop/mobile).

## 9. Phases

1. Schema + import + read API + seed bundle with 3 lessons. **Status (2026-11-20): built on `feat/lessons-phase1`** — migration 0030, bundle reader, import (dry run / confirm removals), `/learn/*` and `/admin/lessons*` routes; the 3-lesson bundle exists as the test fixture `backend/tests/fixtures/lessonBundle.ts` (the real content and its build script belong to CP-Author, phase 3).
2. `/learn` pages + sidebar entry + admin import panel. **Status (2026-11-20): built on `feat/lessons-phase2`** (stacked on phase 1) — `pages/learn/{LearnHome,TrackPage,LessonPage}.tsx`, `features/learn/` (`lessonHtml.ts` turns the stored HTML into tabs / highlighted code / problem cards with DOM APIs, `LessonContent` handles clicks by delegation — no effects or portals, so the React Compiler rules hold), `features/admin/lessons/LessonsAdminPage.tsx` (drop → dry run → confirm → import), `services/learnService.ts`, `services/admin/lessonsAdminService.ts`; KaTeX CSS loaded with the lesson page (`katex` 0.16.21 now a direct frontend dependency). Checked in a local stack (Postgres 18 + backend + Vite) on desktop and phone widths.
3. First real track in CP-Author (5–8 lessons on existing problems), then owner review. **Status (2026-11-20): built on CP-Author branch `add-lessons-data-structures`** — `lessons/` with `build.py` / `run.sh {check|build}` (stdlib Python, mirrors the backend rules; replaces the `run.sh build-lessons` name used above) and the 7-lesson track *Data Structures (CP::)* over the 50 header problems; the bundle passes the backend reader and imports cleanly on a local stack. Next tracks (29 lessons over the owner's 25-topic list, new problems for each) are planned in CP-Author `lessons/CURRICULUM.md`.

4. Full curriculum (CP-Author `lessons/CURRICULUM.md`). **Status (2026-11-20): written** — Foundations (11 lessons), Intermediate (13), Advanced (5) next to Data Structures (7): 36 lessons, 82 new `lp_*` problems in `standard-problems/` (Nonbangkok's red-gate-v1 statements; every problem verified: reference AC, Python AC at x4, `slow.cpp` TLE at the promised subtask). CP-Author PRs #2 → #3 → #4.
5. Review and end-to-end check. **Status (2026-11-20): done.** Code review of both OJ PRs fixed: problem links lost by FK cascade are restored on re-import; non-staff lesson HTML no longer carries the ids of hidden / contest problems; staff see the real card of an unavailable problem with the reason; lesson code renders without font ligatures; the bundle cap moved to `config/upload.ts`. E2E on a throwaway Postgres 18 + backend + Vite: 82-problem ZIP via the batch importer, 36-lesson bundle through Manage › Lessons (dry run, then import), bulk publish, then every lesson checked in the browser (KaTeX without errors, code tabs, problem cards, practice tables, no horizontal overflow at 375 px), plus the guest / learner / staff views of hidden, contest-attached and hidden-track states.

### Shipping (owner)

1. Merge OJ #58, then #59 (retarget it to `main` once #58 is in), and approve the `production` deploy; migration 0030 runs on start.
2. Merge CP-Author #2 → #3 → #4. In a CP-Author checkout of `main`: `cd standard-problems && ./run.sh build --all` (then `./run.sh verify --all` if you want the proof again) and `cd ../lessons && ./run.sh build`.
3. Production, Manage › Problems → Import ZIP: `standard-problems/dist/standard-problems.zip` (~124 MiB, goes chunked). The 82 `lp_*` problems arrive **hidden** in the collections "Learn — Foundations / Intermediate / Advanced"; spot-check a few (PDF, 10 testcases).
4. Publish them: Hidden tab → select all → Show, repeated until the tab reads 0 (the page shows 25 rows at a time).
5. Manage › Lessons → drop `lessons/dist/lessons-bundle.zip`. The dry run must say **+36 added, 0 issues, new tracks: foundations, intermediate, advanced, data-structures**; then Import. New tracks arrive hidden ("Import new tracks as hidden", checked by default since 2026-12); read them as staff, then Show them on the same page — or untick the box to publish at once.
6. Check `/learn` as a guest or student: 4 tracks, 36 lessons, problem cards resolve.

6. Learn audit follow-ups (`fix/learn-audit-2026-12`, audit of 2026-12-03 section B). **Status (2026-12-03): built** — TOC text of headings with math and stable text-derived section ids (renderer version 2, so the next dry run lists every lesson as changed: re-import the bundle once); mobile ToC disclosure; problem cards state status in text and shape; code-tab toolbar (Copy outside the tablist, Home/End, "Copied" announced); Continue falls back to the next track; a "mark this lesson complete?" banner once every example and practice problem is solved (never automatic); role chip and short solved count on phones; track counts only problems a learner can open; problem page links back to its lessons; new tracks import hidden; visual baselines for `/learn`, a track and a lesson (desktop / phone). Lessons stay C++-first (owner decision), so code-tab language memory is not built.

## 10. Owner decisions (2026-11-20)

- **Track names:** our own (Foundations / Data Structures / Graphs …), not the XP tier names.
- **Solutions:** no gate — anyone may open a solution at any time (collapsed by default).
- **Contests:** lesson problems may be added to contests; while attached to a scheduled/running contest the lesson shows the row as "Problem unavailable" (no title for non-staff).
- **Mobile:** Learn sits under More in the tab bar.
- **Language:** every piece of UI chrome (navigation, headings, buttons, labels, statuses, admin import messages, API error messages) is **English**. Only lesson content (the Markdown body, titles and summaries authored in CP-Author) is **Thai**, written in a friendly, casual register (ภาษาเป็นกันเอง) so learners feel at ease. The Figma review page still shows Thai UI labels and needs one pass to switch them to English before Phase 2.
