# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

Grader System — an online judge for competitive programming. Users submit **C++, Python or Java** solutions and get per-testcase verdicts. Three-tier stack: React 19 frontend, Express 5 (TypeScript) backend, PostgreSQL, all wired together with Docker Compose behind an Nginx reverse proxy.

## Commands

Everything runs through Docker Compose from the repo root. Schema migrations are applied automatically before the backend starts (via the `migrate` service / `npm start` running `dist/scripts/migrate.js`), so a fresh database needs no manual schema step.

```bash
docker-compose up --build -d                          # build & start all services (app at http://localhost, or $HTTP_PORT)
docker-compose exec backend node dist/scripts/create_admin.js # interactive: create an admin account (after the stack is healthy)
cd backend && npm run db:migrate                      # apply pending migrations from the host
```

> Existing local stack with data from before Postgres 18? Run `scripts/pg18-migrate.sh --env-file .env -f docker-compose.yml` (see the runbook) before `docker compose up`, otherwise compose creates an empty 18 database (the old data stays in `<project>_db-data`).
>
> Postgres 16 → 18 upgrade of an existing deployment: `deploy.sh` runs `scripts/pg18-guard.sh` and refuses to start until `scripts/pg18-migrate.sh` has migrated the data — see `docs/runbooks/postgres-18-upgrade.md`.

> Production deploys go through the CD gate, not by hand: a green push to `main` triggers `.github/workflows/deploy.yml`, which waits for human approval on the `production` environment, then SSHes in and runs `scripts/cd-deploy.sh <sha>` (guards for contest / judge queue / disk / dirty tree / SHA on `origin/main`, then backup, `deploy.sh`, verify, automatic rollback). `deploy.sh` is still what runs on the server and what a hand deploy uses; CD wraps it rather than replacing it, so don't deploy around the gate without a reason. Exit codes, run logs and restore steps: `docs/runbooks/continuous-deployment.md`.

> `backend/scripts/init_db.ts` is a **destructive development reset** (drops all tables). Never use it to upgrade an existing database — use migrations. Health checks: `/api/health/live` (process) and `/api/health/ready` (DB + schema readiness). Production refuses to boot without `COOKIE_SECURE=true` (startup-time env check).

### Backend (`backend/`)

```bash
npm run dev        # tsx watch server.ts (hot reload)
npm run build      # tsc -> dist/
npm test           # jest + supertest (NODE_ENV=test via cross-env)
npm test -- path/to/file.test.ts          # single test file
npm test -- -t "test name substring"      # single test by name
```

Always run backend tests via `npm test` (not bare `npx jest`): the script sets `NODE_OPTIONS=--experimental-vm-modules` for ESM-only archiver 8.

### Frontend (`frontend/`)

Vite + Jest. `npm test` runs in **watch mode** — use `npm run test:ci` for a one-shot run with coverage.

```bash
npm start                                  # Vite dev server on :3000, proxies /api to :8080 (reports no lint or type errors; run `npm run lint:check` / `type-check` or `validate` -- CI enforces it)
npm run build                              # tsc --noEmit + vite build + fails if build/index.html has an inline script (CSP) + writes .gz copies (served by gzip_static)
npm run test:ci                            # run once (jest --ci --coverage)
npx jest src/tests/foo.test.tsx          # one file, run once, no coverage gate
npx jest -t "name"                         # a single test by name
npm run validate                           # type-check + lint:check + test:ci (run before pushing)
npm run lint                               # eslint --fix
npm run type-check                         # tsc --noEmit
npm run test:visual                        # Playwright visual regression (admin shell + authoring profiles, desktop/mobile)
npm run test:visual:update                 # regenerate visual baselines after an intentional UI change
```

### Full suite

```bash
./tests/run_tests.sh    # backend then frontend; exit 0 only if both pass. Requires DB running.
```

### Problem content (in the `Nonbangkok/CP-Author` repo)

The source and build harness of the bundled 50 header problems live in the public [`Nonbangkok/CP-Author`](https://github.com/Nonbangkok/CP-Author) repository under `header-problems/`, not in this repo — content, not app code, and public on purpose (students may read the references and graders, owner decision 2026-11-18). Each problem is a directory of eight files (`meta.json`, `statement.md`, the two `main.cpp`, `student_template.h`, `solution.h`, `slow.h`, `gen.py`); everything else is generated.

```bash
cd ../CP-Author/header-problems     # a CP-Author checkout next to this one
./run.sh build  <id|--all>          # <ds>.h, PDF, testcases (outputs come from running the reference), dist/ + the import ZIP
./run.sh verify <id|--all> --measure # the real gate, see below
```

`verify` requires the reference solution to be **Accepted on all 10 cases** and, when `meta.json` says `has_tle_subtask`, the bundled naive `slow.h` to **exceed the time limit** at exactly the promised subtask boundary — so a complexity claim in a statement is proven, not asserted. It also runs the starter against the statement's own sample, checks grader hygiene (≥1 `.cpp`, no `student.h`), and extracts the Thai text and rendered math back out of the finished PDF. Fix the problem, never the check; the harness is not meant to change when adding a problem. The harness mirrors backend values (compile flags, categories, filename rules, output comparison) in `harness.py`; keep it in sync when those change here.

Backend suites that use the content (`tests/integration/headerProblemsImport.test.ts`, the bundled-problem case of `tests/services/headerSourceGuard.test.ts`) read a sibling `../CP-Author/header-problems` checkout by default (override with `HEADER_PROBLEMS_DIST` / `HEADER_PROBLEMS_SRC` / `HEADER_PROBLEMS_CONTENT`) and skip when it is absent. Statements follow the house template documented in that folder's `README.md`; math renders server-side to HTML+CSS with Unicode super/subscripts because KaTeX cannot run in wkhtmltopdf.

## Architecture

### Request routing

Nginx (`nginx-proxy/*.conf`) serves the frontend at `/` and proxies `/api/*` to the backend, **stripping the `/api` prefix** (`rewrite ^/api/(.*)$ /$1`). The proxy gzips JSON/text responses (never `text/event-stream`, so SSE stays unbuffered); the frontend container serves the build's precompressed `.gz` files. Both configs overwrite `X-Real-IP`/`X-Forwarded-For` with `$remote_addr`, so the backend's rate limiters can trust the proxy-vouched client IP. So a frontend call to `/api/submit` hits the backend route `/submit`. All backend routers are mounted at `/` in `app.ts`. The frontend's axios base URL comes from `REACT_APP_API_URL` (= `/api`), baked in at build time.

### Backend layering

`controllers/ → services/ → db.ts`

- **`controllers/*.ts`** — Express routers. Each file defines routes, attaches middleware (auth, validation, upload), and delegates to services. All routers (`auth`, `admin`, `problem`, `submission`, `contest`, `health`, `analytics`, `userProfile`, `authorProfile`, `realtime`, `lesson` + `adminLesson` (Learn, see below), and the authoring family) are registered in `app.ts`.
- **`services/*.ts`** — business logic and **raw parameterized SQL** via `db.query`. No ORM. Query-heavy logic lives in `*QueryService.ts` files. Multi-statement writes use `db.withTransaction` (admin user delete/update, password change, contest migration, authoring publish).
- **`db.ts`** — single `pg.Pool` (`max: 20`, `statement_timeout: 60s`; migrations run on a separate pool without the timeout); exports `query(text, params)`, `pool`, `withTransaction`, `createMigrationsPool`.

Cross-cutting concerns:
- **Auth** is session-based (`express-session` + `connect-pg-simple`, stored in the `user_sessions` table). `middleware/requestContext.ts` runs two middlewares on every request: `revalidateSessionUser` re-syncs the session's username/role/existence from the live `users` row (deleted user → request proceeds unauthenticated; role changes apply immediately), then `attachRequestUser` maps it to typed `req.user`. **Controllers read `req.user` only, never `req.session` directly.** `middleware/auth.ts` exposes `requireAuth`, `requireStaffOrAdmin`, `requireAdmin`. Roles: `admin`, `staff`, `user` (see `constants/index.ts`). The authoring family of routes is `staff|admin`, not admin-only.
- **Site access mode** — `system_settings.site_access_mode` (`public`/`private`, set from Admin Settings). `middleware/siteAccess.ts` (`requirePublicAccess`) guards public-browsing routes: in PUBLIC mode guests get read-only access to problem lists/statements, submissions feed, and scoreboards; in PRIVATE mode unauthenticated requests 401.
- **Rate limiting** — `middleware/rateLimit.ts`: general API limiter (1000/15min), auth limiter (10/15min on login/register), submit limiter (30/min), all keyed on the proxy-vouched IP; plus an in-memory per-account login lockout (10 failures/15min → 15min lockout). Staff/admin sessions are exempt from the general limiter (that covers authoring-workspace polling); the only path skip is the bodiless `GET` of the two SSE streams (`/realtime/submissions`, `/realtime/contests/:id`), so every other request, anonymous ones included, stays counted.
- **Validation** — Zod schemas in `schemas/requestSchemas.ts`, applied via `middleware/validation.ts` (`validateRequest({ body, query, params })`).
- **Errors** — `middleware/errorHandler.ts` provides `asyncHandler`, `AppError`, plus `notFoundHandler`/`errorHandler` mounted last in `app.ts`. Use `utils/dbErrors.ts` (`isUniqueViolation`, Postgres 23505) to map duplicate-key errors to 409s instead of string-matching.
- **Uploads** — `middleware/upload.ts` (multer). Disk uploads allow 2 GiB (batch ZIPs, DB dumps); in-memory caps are 25 MiB for header grader/starter ZIPs, 64 MiB per file on the single-request PDF/testcase route (larger ZIPs go chunked), 10 MiB for author profile images, user avatars, and statement assets (over the cap → 413). The two multipart routes a regular user reaches are capped on their text fields too: `POST /submit` takes at most the 4 `submitSchema` fields of up to 3 × `MAX_CODE_LENGTH` bytes each and no files (`parseSubmissionForm`), `PUT /profile/avatar` takes the one `avatar` file and nothing else (`parseUserAvatarUpload`); over-limit forms get 413 (field too large) or 400 (too many fields/files) before the handler runs. Header file-set and single-problem testcase ZIP entries are read into memory through `utils/zipEntryReader.ts`, which counts the real inflated bytes instead of trusting declared sizes; both single-problem testcase routes (one request and chunked) hold at most 256 MiB of paired testcase files in all and 64 MiB per file (`PROBLEM_UPLOAD_LIMITS.TESTCASES_ZIP_*`), far below the 500 MB `ARCHIVE_LIMITS` that disk extraction uses. JSON bodies are parsed after the session and the general limiter: 100 KB by default, 7 MiB on `/admin/authoring/drafts*` only after `requireAuth` + `requireStaffOrAdmin`.
- **Maintenance mode** — `services/maintenanceMode.ts`: while a database import runs, a global gate 503s every other request (health checks and the token-authenticated import-progress endpoint stay reachable) and the contest scheduler skips ticks.
- **Temp files** — never write backend temp files to `/tmp` directly (judged programs share it): use `utils/privateTemp.ts` (`privateTempDir(prefix)` makes a 0700 `mkdtemp` dir under the private per-process work root, created at boot under `OJ_WORK_DIR` or `os.tmpdir()`; `removePrivateTemp` cleans up). `OJ_WORK_DIR` is optional and `docker-compose.yml` does not pass it, so it only takes effect once added to the backend `environment` there; an existing directory owned by the backend uid is tightened to 0700 at boot (a volume mount works), while a symlink, a file, a directory another uid owns or a shared sticky/world-writable directory such as `/tmp` stops the boot.
- **Database import** — `services/adminDatabaseService.ts`. Validation runs before maintenance starts: archives must pass `pg_restore --list`, and a `.sql` must be plain pg_dump output with no psql meta-command at statement level (the scan follows SQL lexical state, so a backslash inside a literal is data), or the upload gets a 400. An import is refused (409) while a batch problem upload is still running; a batch stops between problems once maintenance is active. The import then quiesces the scheduler, judge queue and authoring coordinator and takes a `pg_dump -Fc --no-subscriptions` safety copy into a 0700 temp dir. It then empties the database (every non-system schema, publication and large object, in one statement, so the copy can always go back) and restores the upload as a single transaction (a `.sql` goes to psql behind a random-key `\restrict`, see `services/databaseDumpGuard.ts`; that, not the scan, is the boundary), and migrates. Any failure restores the safety copy. A successful import discards the stale judge queue and runs `sweepOrphanedSubmissions()`. pg tools get only PATH and `PGPASSWORD` (`utils/runCommand.ts`).
- **Constants** — magic values (roles, submission/contest statuses, judge config, sandbox identities, validation limits, query/pagination caps, XP progression in `constants/progression.ts`) are centralized in `backend/constants/`. Reuse these rather than hardcoding strings.
- **Logging** — use `backend/utils/logger.ts` (structured: JSON in production, level-tagged text in dev), not raw `console.*`. Failed logins, judge pipeline failures, and contest scheduler transitions are all logged through it.

### Judging pipeline

A submission flows: `submissionController` queues it → `judgeQueue` (concurrency gate, `MAX_CONCURRENT_JUDGES: 1`, with an in-flight registry) → `submissionService.processSubmission` → `judgeService.judge`.

1. **Compile/prepare** (`submissionService.ts`): C++ compiles with `g++ -std=c++20 -fsanitize=signed-integer-overflow -fno-sanitize-recover=signed-integer-overflow` (intentional — UBSan aborts the program on signed integer overflow, exit 1, so it becomes a Runtime Error even when the output is correct); Python is syntax-checked with `python3 -m py_compile`; Java (OpenJDK 25, standard problems only) is always written as `Main.java` and compiled with `javac -proc:none -d classes` under its own prlimit caps (javac is a JVM), and a compile that leaves no `classes/Main.class` (a `package` line, no class `Main`) is a Compilation Error with a fixed hint. The prepare step runs **unprivileged via `utils/sandboxProcess.ts`**: shell-less spawn as a per-submission sandbox identity (uid = gid, rotating pool 60000–60015), wrapped in `prlimit` caps, env-stripped, with hard wall-clock/output kills. Each submission gets a private workspace under `/tmp/oj-submissions/` owned by its sandbox identity by construction (uid-dropped create/write/chmod/remove — the container lacks CAP_CHOWN, so `chown` is never called). Before anything is written, `findIncludeRejection` (`utils/compileGuard.ts`, C++ only) rejects absolute/`..` paths in the include family, on computed include lines and in `#line`, rejects `#embed`, and rejects lexical constructs it cannot read the way GCC would (its lexer is written to agree with libcpp; best effort — the unprivileged compile is the boundary, see `SANDBOX.md` §5). Compile failure → `Compilation Error` (sanitized stderr — no server paths).
2. **Run each testcase** (`judgeService.ts`): `timeout -k 2s <limit>s ./scripts/time_wrapper <exe> <mem_mb> <cpu_s> <uid>`, spawned without a shell, plus a Node-side SIGKILL escalation timer. `scripts/time_wrapper.c` applies setrlimits, drops to the per-submission uid/gid, and installs a seccomp filter denying `socket`/`socketpair`/`unshare`/`setns`/`ptrace`/`mount` and SysV IPC creation (`shmget`/`semget`/`msgget`, which no cleanup could reach) and every process-creating `clone`/`fork`/`vfork` — judged programs are thread-only, because memory limits are per process (`clone3` answers ENOSYS so glibc falls back to an inspectable `clone`); it reports microsecond CPU time (`TIME_USED:`) and peak memory (`MEM_USED:`) on fd 3, which the program never inherits, and the judge reads them only from there (stderr is forgeable). Runtime Error output is the program's stderr without telemetry or workspace paths, capped at 4 KiB (at most 64 KiB is buffered); header problems store only a neutral crash description, never program stderr. Verdicts are **evidence-based** (exit code/signal + measured memory vs limit; no stderr-keyword heuristics): exit 124 = TLE, SIGKILL with memory over limit = MLE, a SIGKILL at the measured `RLIMIT_CPU` cap with memory in bounds = TLE (soft = hard, so the CPU backstop SIGKILLs), SIGSEGV = Runtime Error. Effective limits come from `effectiveLimits()` over `LANGUAGE_LIMITS`: Python gets time ×4 / memory ×2; Java gets time ×2 + 500 ms and a heap (`-Xmx`) equal to the limit clamped to 16..512 MB, with `RLIMIT_AS` = heap + `JAVA_CONFIG.AS_GRACE_MB` and MLE at peak RSS > heap + `JAVA_CONFIG.RSS_OVERHEAD_MB`, and its OOM exit status (3, `-XX:+ExitOnOutOfMemoryError`) is MLE for Java only. Java runs `/usr/bin/java` through the trusted launcher `OjJavaLauncher` (`scripts/java/`, compiled into the image at `/opt/oj/java-launcher`), which gives only the student's main thread a 32 MB stack (a JIT-ed stack overflow costs up to ~6x the stack in RSS, so it is sized to the 1 GiB container); see `SANDBOX.md` § Java submissions.
3. **Finalize**: the verdict UPDATE is conditional on the row still being in a judgeable state (a stale judge can't overwrite a newer verdict), and a first Accepted solve awards XP exactly once (`progressionService.awardSolveReward`, unique constraint on `user_problem_rewards`).

**Sandbox hygiene**: a pool identity is never handed to two live pipelines (`acquireSandboxIdentity`). Root has no CAP_KILL, so `time_wrapper --kill-uid <uid> <sweeper-uid>` kills everything of the identity before it is handed out, after the compile, after every testcase and in the pipeline's `finally`: started as root, it takes real = saved uid = the identity's dedicated sweeper uid (`SANDBOX_SWEEPER_UID_BASE`, 61000–61015, nothing else runs as it) and effective uid = the identity, so its `kill(-1)` reaches exactly the identity's processes while they cannot signal it back (never real uid 0, which would reach the backend), then checks `/proc`. A failed sweep (after 3 attempts) is a System Error and quarantines the uid; a quarantined uid is handed out only when no clean one is free, or rejoins the pool when an acquisition at least 60 s later re-sweeps it and removes its leftovers (`SANDBOX_QUARANTINE_RETRY_MS`). The image makes `/tmp` (and `/var/tmp`, `/run/lock`) 1755 and every sandboxed compile/run gets `TMPDIR` = its workspace, so judged code writes only there (glibc `tmpfile()` and hard-coded `/tmp` paths fail at run time); whatever the uid leaves in `/dev/shm`, `/dev/mqueue` or the submissions root is removed as the uid after each submission (`removeSandboxStrays`).

**Header problems** (`problems.problem_type = 'header'`, C++ only): the student submits a single header (default `student.h`; `submission_filename` must end in `.h`/`.hpp`) and the judge compiles it together with the problem's secret **grader** files (`problem_files`, role `grader`, at least one source whose suffix g++ compiles as C++ — exactly `.cpp`/`.cc`/`.cxx`/`.cp`/`.c++`/`.C`/`.CPP`, case-sensitive — headers `.h`/`.hpp`; the grader `main` includes the student header). `submissionService` builds a prepare plan that compiles in **two steps**: `g++ -S` (normal C++ flags plus `-fno-diagnostics-show-caret -fmax-errors=10`) with every file in the sandbox workspace, then **every grader file and the submission are deleted (`removeSandboxFiles`, throws on failure → System Error) before the assembler runs**, then the `.s` files are assembled and linked (`-s`) and deleted before any testcase runs — so neither an injected `.incbin "main.cpp"` nor the running program can read a grader source. `findHeaderSourceRejection` (`utils/compileGuard.ts`) adds lexer-based source rules as defence in depth: any lexical problem rejects, includes only `<header>` or a public starter header by name (so **a header students `#include "name"` must be in the starter set** — a grader-only header is not includable), no `#define`/`#undef` of keywords or grader identifiers, no `asm`/section attributes/`#ident`/`##`/`incbin` (this rule, not `-s`, is what stops an injected `.incbin` of the grader's `.s` files, which still exist while the assembler runs). Non-C++ submissions (Python, Java) get 400 at submit time (and a Compilation Error in the judge); a header problem with no grader source is not submittable yet (400). Compiler diagnostics keep the real file names (`student.h`, grader file names); diagnostics located in grader files may show grader expressions, identifiers, types and line numbers — not whole files — e.g. a call g++ rejects at the grader's call site is quoted (kept by owner decision, see `SANDBOX.md` § Header problems); the compiled grader runs in the student's process, so graders must not embed answers or secrets (`SANDBOX.md` § Header problems). Students download the **starter** files (role `starter`) as a ZIP from `GET /problems/:id/starter` (and the contest variant); graders are only served through staff-only admin routes. The problem type and submission filename are locked once any submission exists, authoring publish never republishes over a header problem, and batch upload/export carry `grader/` and `starter/` folders plus `problem_type`/`submission_filename` in `config.json`.

On boot, `sweepOrphanedSubmissions` (called from `server.ts` after listen) re-enqueues `Pending` rows and marks `Compiling`/`Running` rows as System Error "interrupted by server restart". Submissions to problems with zero testcases are rejected with 400 at submit time.

Submission statuses and judge tuning (buffers, timeout slack, kill grace, drain timeouts) live in `SUBMISSION_STATUS` / `JUDGE_CONFIG` in `constants/index.ts`. See `SANDBOX.md` for the full sandboxing threat model.

### Contests

- `services/contestScheduler.ts` — a `node-cron` job (every minute, **`Asia/Bangkok`** timezone) that transitions contests through `running` → `finishing` → `finished` and triggers post-contest submission migration. A failed migration retries up to 5 ticks (the contest stays `finishing`, never silently finishes). A migration whose contest judges have not drained is deferred instead (not a failure; up to 30 ticks, then it finishes and re-judges the unjudged copies in the practice pool). Each tick flips every due contest (`scheduled` → `running`, `running` → `finishing`) before it runs any finish migration, and only the attempt on the tick a contest ends waits up to 30s for its judges; every retry waits 5s (`CONTEST_MIGRATION_RETRY_DRAIN_TIMEOUT_MS`), so no flip waits behind a drain and a deferring contest adds about 5s to a tick instead of 30s (contests ending on the same tick still drain one after another, up to 30s each). Ticks are skipped while maintenance mode is active.
- `services/problemMigration.ts` — `migrateSubmissionsAfterContest`. Problems assigned to a running contest are hidden as standalone problems and contest submissions are tracked separately (`contest_submissions`); after the contest ends they migrate to the general pool in one transaction (only once the contest's judges have drained; the first attempt waits up to 30s, retries 5s) and XP is awarded in-transaction for migrated Accepted solves. The migrated rows keep their contest in `submissions.contest_id` (migration 0029; NULL for contests finished before it, no backfill), which the finished contest's cheat detection and analytics read; the originals are deleted, so the UNION ALL readers still count each row once. Each problem's pre-contest visibility is snapshotted (`is_visible_before_contest`) and restored on every exit path; while attached, no visibility toggle may change it (single toggle 409, collection/bulk toggles skip it) and `GET /problems/:id` 404s it for non-staff. Standings count only problems currently in the contest, so a problem withdrawn mid-contest stops counting; for the same reason the bulk move-back (`POST /admin/contests/:id/problems`, `move_to_main`) answers 409 once the contest has ended (`finishing`/`finished`, or past `end_time`). A finished contest serves the PDF/starter from the live problem row, not to non-staff once the problem sits in another contest.
- **Contest visibility** (`contests.is_visible`, migration 0020) is an admin publishing gate independent from status: hidden contests 404 on every public surface (list, detail, join, problems, PDF, scoreboard, submission feed, search, SSE, submit) for non-staff, while remaining fully manageable and untouched by the scheduler. Submit-time eligibility checks `start_time`/`end_time` directly (wall-clock gate), not just scheduler status. Until a contest finishes, its submission feed shows non-staff the per-case statuses of their own rows only.

### Progression (XP / levels / tiers)

`services/progressionService.ts` — `user_problem_rewards` (one row per unique first solve, migration 0016) is the single source of XP; level (`100·(L−1)²`), tier (Novice → Grandmaster) and global rank are always derived, never stored. XP per solve follows the difficulty-based formula in `constants/progression.ts`. `backend/scripts/backfill_xp.ts` backfills rewards from history; `seed_xp_tiers.ts` is a demo seeder (refuses `NODE_ENV=production`; its accounts get a random password printed once per run, or `XP_DEMO_PASSWORD`; no password is kept in the repo).

### Lessons (Learn)

USACO-Guide-style tracks → modules → lessons (spec `docs/superpowers/specs/2026-11-20-lessons-mvp-design.md`). Content is Markdown + JSON in CP-Author, imported by staff as one ZIP (`POST /admin/lessons/import`, `?dryRun=1` previews, `?confirmRemovals=1` allows deleting lessons learners completed). `services/lessonBundleReader.ts` validates and renders the bundle (lesson directives `:::hint/solution/note/warning/tabs/problem` become fixed `data-lesson` markup around the statement sanitizer's output); `services/lessonImportService.ts` applies it in one transaction under an advisory lock, upserting by slug so progress survives re-imports. Reads (`/learn/*`, `requirePublicAccess`) hide hidden tracks from non-staff and show a lesson problem as unavailable — without id or title for non-staff — while it is hidden or attached to a contest. Only lesson completion is stored; problem status is derived. UI chrome is English; lesson content is casual Thai. Frontend: `pages/learn/*` + `features/learn/` (`lessonHtml.ts` rewrites the stored HTML — code tabs, highlight.js, problem cards — with DOM APIs; `LessonContent` renders it once and handles tabs/copy/links by event delegation) and Manage › Lessons at `/admin/lessons`.

### Realtime

`services/realtimeHub.ts` + `controllers/realtimeController.ts` expose **SSE streams** (`GET /realtime/submissions` for the user's own submission updates, `GET /realtime/contests/:id` for scoreboard pings) with 30s heartbeats. The frontend subscribes via `services/realtimeService.ts` and falls back to interval polling when the stream is down — intervals are in `POLLING_INTERVALS` / `REALTIME` in `frontend/src/config/constants.ts`.

### Database

Schema changes go through versioned, non-destructive migrations in `backend/migrations/` (`0001CoreSchema.ts`, … `0030LessonsSchema.ts`) applied by `backend/scripts/migrate.ts` under a Postgres advisory lock; applied versions are recorded in `schema_migrations`. Production `npm start` runs migrations before the API starts. Core tables: `users`, `system_settings`, `problems` (with `categories TEXT[]`, `difficulty`, `collection_id`, `problem_type`, `submission_filename`), `problem_files` (header problems' `grader`/`starter` file sets, migration 0024), `testcases`, `submissions` (indexed on user_id / problem_id / submitted_at; `contest_id` set on rows a contest finish moved in, migration 0029), `user_sessions`, the `contest_*` family (with `contests.is_visible`), `collections`, `user_problem_rewards`, the lessons family (`lesson_tracks`, `lesson_modules`, `lessons`, `lesson_assets`, `lesson_problems`, `lesson_progress`, `lesson_imports`, migration 0030), and the authoring family (`author_profiles`, `problem_drafts`, `problem_draft_assets`, `problem_draft_testcases`, `authoring_jobs`, `authoring_job_inputs`, `authoring_job_files`, `authoring_published_problems`, `authoring_profile_syncs`, `authoring_profile_sync_items`). To change the schema, add a new numbered migration — do not edit an applied one. `backend/scripts/init_db.ts` remains only as a destructive dev reset (drops all tables). Full schema documentation: `.context/DATA_MODEL.md`.

### Frontend structure (`frontend/src/`)

- **`pages/`** — route-level screens, grouped by domain (`problem`, `contest`, `admin`, `auth`, …), mapped to routes in `App.tsx`. Every page is code-split through `routing/lazyPages.ts` (rendered via `components/shared/RouteOutlet`); add new pages there, not as static imports in `App.tsx`, or they land in the entry bundle. Signed-in sessions prefetch the common pages' chunks when idle.
- **`features/`** — larger composed feature modules, primarily the admin panels (`admin/users`, `admin/problems`, `admin/contests`, `admin/settings`, `admin/authoring`) plus `submission`, `scoreboard`, `user`.
- **`features/spotlight/`** — the ⌘K palette's search index store, fuzzy scorer and recents, behind `GET /search/index`.
- **`services/`** — typed axios API clients (one per domain; admin clients split under `services/admin/`) over the shared instance in `services/api.ts`.
- **`context/`** — global React context: `AuthContext` (with `refreshUser` for post-XP-award refresh), `SettingsContext` (site config from `/site-config`: access mode, registration, password-change toggle; refetches on window focus), `ThemeContext`.
- **`hooks/`** — page/feature logic, e.g. `useIncrementalProblems` (keyset "Show More" loading with debounced search, stale-response guard, dedupe).
- **`components/ui/`** — shared primitives: `Dialog`, `Button`, `ActionMenu` (portal-rendered, viewport-aware dropdown), `SegmentedControl`, `Drawer`, `StatusBadge`, `OverflowTable`. `components/styles/QuietAction.module.css` is the shared quiet-action style. Modals use the accessible `Dialog` (Escape, focus trap) — not raw overlay divs.
- **`layouts/`** — `MainLayout` / contest / admin layouts; `App.tsx` switches navbar + layout by URL pattern.
- **`config/`** — frontend constants (polling intervals, UI timeouts). Real-time updates (submission status, scoreboards) use SSE with polling fallback.
- **`Error handling** — a global `ErrorBoundary` wraps the app (`components/ErrorBoundary.tsx`); a 401 session-expiry interceptor in `services/api.ts` redirects to `/login?expired=1&returnTo=…` and re-arms after login (wrong-current-password 401s from `/profile/password` are exempted and shown inline).

Test config note: coverage is enforced only on `src/services/*.ts` (85% branches / 90% lines, excluding `api.ts`). There are separate `tsconfig.tests.*.json` for type-checking test subsets.

## Conventions

- TypeScript-first across both apps; backend `tsconfig` is `strict` with `NodeNext` modules.
- Keep request validation in Zod schemas, not ad-hoc checks in controllers.
- Read identity from `req.user` only (it is revalidated per request); never trust `req.session` fields in controllers.
- Map Postgres unique-violation errors with `utils/dbErrors.ts` (`isUniqueViolation`) → 409; wrap multi-statement writes in `db.withTransaction`.
- Add new shared magic values to the relevant `constants` file (backend) / `config` (frontend) rather than inlining.
- Additional design docs live in `.context/` (`ARCHITECTURE.md`, `DATA_MODEL.md`, `API_SCHEMA.md`, `STANDARDS.md`) — consult them for deeper detail.
