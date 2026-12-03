# Spotlight search (⌘K) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the ⌘K palette into a Spotlight search. It finds problems, lessons, contests, people and pages with fuzzy matching, and it opens on the viewer's Continue, Recent submissions and Recently opened.

**Architecture:**
- One new endpoint, `GET /search/index`, returns everything the viewer may see, already filtered by visibility, with their own status and recent data.
- The browser keeps that index in module memory. It warms the index up once per tab and marks it stale when the viewer submits or gets a verdict.
- A pure in-house scorer ranks hits on every keystroke.
- People stay on the server (`GET /search/users`).
- "Recently opened" lives in `localStorage`.

**Tech Stack:** Express 5 + raw SQL (`db.query`), Zod, Jest + supertest; React 19 + `cmdk`, Jest + Testing Library, Playwright visual tests.

**Spec:** `docs/superpowers/specs/2026-12-03-spotlight-search-design.md`

## Global Constraints

- **No migration.** No new dependency, backend or frontend; the fuzzy matcher is in-house.
- **Visibility is applied server-side when the index is built.** Non-staff never receive:
  - hidden problems, or problems with `contest_id` set;
  - hidden lesson tracks;
  - hidden contests;
  - another user's submissions.

  The client never filters for security.
- **UI chrome is English.** Use Phosphor icons only, no emoji, existing design tokens.
- **Placeholder text,** exactly: `Search problems, lessons, contests, people…`
- **Group caps:**
  - typed view: Problems 8, Lessons 5, Contests 5, People 5;
  - opening view: Continue 1, Recent submissions 3, Recently opened 5.
- **Backend constants** (`backend/constants/index.ts`): `SEARCH_INDEX = { MAX_PROBLEMS: 5000, MAX_LESSONS: 1000, MAX_CONTESTS: 500, RECENT_SUBMISSIONS: 5 }`.
- **Frontend constants** (`frontend/src/config/constants.ts`): `SPOTLIGHT = { INDEX_STALE_MS: 60_000, RECENT_MAX: 8, PEOPLE_DEBOUNCE_MS: 200 }`.
- **Response header:** `GET /search/index` answers with `Cache-Control: private, no-store`.
- **Checks to run:**
  - Backend tests through `npm test` only. Integration suites need `INTEGRATION_DATABASE_URL` and are skipped without it.
  - Frontend must pass `npm run validate`. The `src/services/*.ts` coverage gate is 85 % branches and 90 % lines.
- **Commits** carry no Claude attribution or `Co-Authored-By` lines; the owner is the sole author.

## Review Focus

These five failure modes are the most likely to bite a real user. Each has a test in the owning task.

1. **A problem attached to a running contest leaks into a student's index** through the `recent` data, not the problem list. A student who submitted to it before it was attached must not see it in Recent submissions. Task 1, `recent submissions skip problems the viewer can no longer open`.
2. **A Thai title with a wrong or missing tone mark** must still find the problem. For example, `ตนไม` should find `ต้นไม้ค้นหา`. Task 3, `Thai: a missing tone mark is a typo hit`.
3. **A short id-like query** must put the id match first, ahead of title substrings. For example, `a1` must rank `a1` above `Data1`. Task 3, `id prefix beats title substring`.
4. **The user switches account in the same tab.** The previous user's index and recently-opened list must never show. Tasks 4 and 5, `drops the held index when the user changes` and `keys storage by user id`.
5. **Fast typing.** A people answer for an older query must not appear under a newer one, and the input must not lag with 2,000 problems. Task 3 has the timing test. Task 6 has `does not show a stale people answer`.

---

### Task 1: `GET /search/index` (backend)

**Files:**
- Create: `backend/services/searchIndexService.ts`
- Modify: `backend/services/homeQueryService.ts`: export `getContinue` (it is module-private today, line 55).
- Modify: `backend/services/problemQueryService.ts`: export `STATUS_CLAUSE` (line 238). It expects the viewer id as `$1`.
- Modify: `backend/types/service.ts`: add `SearchIndex` and its row types.
- Modify: `backend/constants/index.ts`: add `SEARCH_INDEX` (Global Constraints).
- Modify: `backend/schemas/requestSchemas.ts`: add `searchIndexQuerySchema = z.object({}).strict()`.
- Modify: `backend/controllers/submissionController.ts`: add the route next to `/search/problems` (line 108).
- Test: `backend/tests/integration/searchIndex.test.ts` (new; copy the set-up pattern of `tests/integration/homeSummary.test.ts`)
- Test: `backend/tests/submissionController.test.ts` (route wiring, service mocked)

**Interfaces:**
- Produces (`backend/types/service.ts`; the frontend mirrors this in Task 2):

```ts
export interface SearchIndexProblem { id: string; title: string; difficulty: number | null; type: 'standard' | 'header'; status: 'solved' | 'attempted' | null; hidden?: true }
export interface SearchIndexLesson { slug: string; title: string; trackSlug: string; trackTitle: string; completed: boolean; hidden?: true }
export interface SearchIndexContest { id: number; title: string; status: string; startTime: string; endTime: string; hidden?: true }
export interface SearchIndexSubmission { id: number; problemId: string; problemTitle: string; status: string; score: number | null; submittedAt: string }
export interface SearchIndex {
  problems: SearchIndexProblem[];
  lessons: SearchIndexLesson[];
  contests: SearchIndexContest[];
  recent: { continue: HomeContinue | null; submissions: SearchIndexSubmission[] } | null;
}
```
- Produces: `getSearchIndex(viewer: { userId: number | null; isStaff: boolean }): Promise<SearchIndex>` in `searchIndexService.ts`.
- Produces: `GET /search/index` (behind the `/api` prefix in the browser).

**Query rules.** Run the four queries in `Promise.all`. `V` stands for the visible-standalone predicate, `p.is_visible = true AND p.contest_id IS NULL` (the same text as `VISIBLE_STANDALONE` in `homeQueryService.ts`).

- **problems**
  - Columns: `p.id, p.title, p.difficulty, p.problem_type`.
  - Status: `CASE WHEN ${STATUS_CLAUSE.solved} THEN 'solved' WHEN ${STATUS_CLAUSE.attempted} THEN 'attempted' END`, with `$1` = the viewer id or `null`. A null id makes both `EXISTS` false, so guests get `null`.
  - Rows: `WHERE (V) OR $2`, with `$2` = `isStaff`.
  - Set `hidden: true` only when the viewer is staff and `NOT (V)`.
  - `ORDER BY p.id LIMIT MAX_PROBLEMS`. Problems have no creation time, so the cap keeps id order.
- **lessons**
  - Joins: `lessons → lesson_modules → lesson_tracks`.
  - Rows: `WHERE t.is_visible OR $2`, `ORDER BY t.position, m.position, l.position LIMIT MAX_LESSONS`.
  - `completed`: `EXISTS (SELECT 1 FROM lesson_progress lp WHERE lp.lesson_id = l.id AND lp.user_id = $1)`.
  - `hidden: true` when the viewer is staff and `NOT t.is_visible`.
- **contests**
  - Columns: `id, title, status, start_time, end_time`.
  - Rows: `WHERE is_visible OR $1`, `ORDER BY start_time DESC LIMIT MAX_CONTESTS`.
  - `hidden: true` when the viewer is staff and `NOT is_visible`.
- **recent**
  - `null` when `userId === null`.
  - Otherwise `{ continue: await getContinue(userId), submissions }`.
  - `submissions` comes from `submissions s JOIN problems p ON p.id = s.problem_id AND ((V) OR $2) WHERE s.user_id = $1 ORDER BY s.id DESC LIMIT RECENT_SUBMISSIONS`.
  - Map `overall_status → status`, ISO `submittedAt`.

**Route.**

```ts
router.get('/search/index', requirePublicAccess, validateRequest({ query: searchIndexQuerySchema }), asyncHandler(async (req, res: Response<SearchIndex>) => {
  const role = req.user?.role;
  res.set('Cache-Control', 'private, no-store');
  res.json(await getSearchIndex({ userId: req.user?.id ?? null, isStaff: role === USER_ROLES.ADMIN || role === USER_ROLES.STAFF }));
}));
```

- [ ] **Step 1: Write the failing integration tests** in `searchIndex.test.ts`. Seed with direct `pool.query` inserts.
  - **Users and problems.** Users 1 (`user`) and 2 (`staff`). Problems:
    - `pub` (visible);
    - `hid` (`is_visible = false`);
    - `inc` (visible, `contest_id` set to a seeded contest).
  - **Lessons and contests.**
    - A visible track `t1` and a hidden track `t2`, each with one module and one lesson (`l1`, `l2`).
    - A visible contest `c1` and a hidden contest `c2`.
  - **Tests:**
    - `non-staff receive only visible standalone problems, visible tracks and visible contests`
      - `problems.map(p => p.id)` equals `['pub']`;
      - lesson slugs equal `['l1']`;
      - contest ids equal `[c1]`;
      - no row has `hidden`.
    - `staff receive everything and hidden rows are flagged`
      - all three problems; `hid` and `inc` have `hidden: true`, and `pub` has no `hidden` key;
      - `l2` and `c2` carry `hidden: true`.
    - `status follows the viewer's best score`
      - user 1 submits `pub` with score 40: status `'attempted'`;
      - then score 100: `'solved'`;
      - user 2's index shows `pub` as `null`.
    - `guests get no status and no recent data`
      - `getSearchIndex({ userId: null, isStaff: false })` has `recent` equal to `null`;
      - every problem status is `null`;
      - every lesson has `completed: false`.
    - `lesson completed reflects lesson_progress`: insert a `lesson_progress` row for user 1 on `l1`; then `completed` is `true`.
    - `recent submissions are the viewer's own, newest first, capped at 5`
      - user 1 makes 6 submissions on `pub` and user 2 makes 1;
      - user 1 gets 5 ids in strictly descending order, all with `problemId: 'pub'`.
    - `recent submissions skip problems the viewer can no longer open`
      - user 1 submits to `pub`, then `pub` gets `contest_id` set;
      - user 1's `recent.submissions` is `[]`.
    - `recent.continue equals the home continue`
      - user 1 submits `pub` with score 40;
      - `recent.continue` deep-equals `(await getHomeSummary(1)).continue`.
- [ ] **Step 2: Write the failing route tests** in `tests/submissionController.test.ts`. Mock `../services/searchIndexService`.
  - `GET /search/index answers with the index and no-store`:
    - status 200;
    - the body equals the mocked index;
    - `res.headers['cache-control']` is `'private, no-store'`;
    - the service was called with `{ userId: <session user id>, isStaff: false }`.
  - `rejects query parameters`: `GET /search/index?q=x` gives 400.
  - Follow the file's existing guest and PRIVATE-mode set-up for one case: `a PRIVATE-mode guest gets 401`.
- [ ] **Step 3: Run them and see them fail**

Run: `cd backend && npm test -- tests/integration/searchIndex.test.ts tests/submissionController.test.ts`
Expected: FAIL. The module `searchIndexService` is not found, or the route answers 404. The integration suite is skipped unless `INTEGRATION_DATABASE_URL` is set; start the stack's Postgres and set it.

- [ ] **Step 4: Implement** the exports, the types, the constants, the schema, `getSearchIndex` and the route as specified above.
- [ ] **Step 5: Run the tests and `tsc`**

Run: `cd backend && npm test -- tests/integration/searchIndex.test.ts tests/submissionController.test.ts tests/integration/homeSummary.test.ts && npx tsc --noEmit -p .`
Expected: all PASS, and tsc exits 0.

- [ ] **Step 6: Commit**

```bash
git add backend && git commit -m "feat(search): GET /search/index for the Spotlight palette"
```

---

### Task 2: Frontend types and `searchService.getIndex`

**Files:**
- Modify: `frontend/src/types/api.ts`: mirror the `SearchIndex*` types from Task 1. The `continue` type is the frontend's existing Home continue type; reuse whatever `services/homeService` already types it as.
- Create: `frontend/src/services/searchService.ts`
- Modify: `frontend/src/config/constants.ts`: add `SPOTLIGHT` (Global Constraints).
- Test: `frontend/src/tests/services/searchService.test.ts`

**Interfaces:**
- Produces: `searchService.getIndex(): Promise<SearchIndex>`. It is a default-export object like the other services and calls `api.get<SearchIndex>('/search/index')`.

- [ ] **Step 1: Write the failing tests.** Mock `../../services/api` the way `submissionService.test.ts` does.
  - `getIndex requests /search/index and returns the body`
  - `getIndex rejects when the request fails`
- [ ] **Step 2: Run them and see them fail**

Run: `cd frontend && npx jest src/tests/services/searchService.test.ts`
Expected: FAIL; the module is not found.

- [ ] **Step 3: Implement** `searchService.ts`, the types and `SPOTLIGHT`.
- [ ] **Step 4: Run the tests and the type-check**

Run: `cd frontend && npx jest src/tests/services/searchService.test.ts && npm run type-check`
Expected: PASS, and the type-check exits 0.

- [ ] **Step 5: Commit**

```bash
git add frontend/src && git commit -m "feat(search): frontend search index client"
```

---

### Task 3: Fuzzy scorer

**Files:**
- Create: `frontend/src/features/spotlight/fuzzy.ts`
- Test: `frontend/src/tests/features/spotlight/fuzzy.test.ts`

**Interfaces:**
- Produces:

```ts
export interface FuzzyField { text: string; isId?: boolean }
export interface FuzzyHit<T> { item: T; score: number; field: number; ranges: [number, number][] }  // ranges index into fields[field].text; empty for tiers 7–8
export function normalize(text: string): string;
export function scoreFields(query: string, fields: FuzzyField[]): { score: number; field: number; ranges: [number, number][] } | null;
export function rank<T>(query: string, items: readonly T[], fields: (item: T) => FuzzyField[], tieBreak?: (a: T, b: T) => number, limit?: number): FuzzyHit<T>[];
```

**The tiers** come from spec §6.4 and use exactly these values:

| Tier | Score |
|---|---|
| exact id | 1000 |
| id prefix | 900 |
| title prefix | 800 |
| word prefix | 750 |
| substring | 700 |
| all words, any order (2+ words) | 600 |
| typo | `400 − 60 × errors` |
| subsequence | `max(50, 200 − gap penalty)` |

- Tiers 1–2 apply only to fields with `isId`. Tiers 3–8 apply to every field. The best tier over all fields wins.
- **Typo tier.**
  - Uses optimal string alignment distance against windows of the query's length −1, +0 and +1 in each field.
  - `maxErrors` is 0 under 4 characters, 1 for 4–7, and 2 for 8 or more.
  - The tier runs only when the query is at least 4 characters.
- **Subsequence tier.**
  - Runs only when the query is at least 3 characters.
  - Gap penalty: the total number of skipped characters between the first and last matched character, times 5.
- **Normalisation:** NFC; lower-case; `_`, `-` and `.` become spaces; whitespace collapses; the result is trimmed.
- **Ordering in `rank`:** by score descending, then `tieBreak`, then shorter `fields(item)[0].text`, then that text's natural order. `limit` defaults to `Infinity`.

- [ ] **Step 1: Write the failing tests.** Items are `{ id, title }` with fields `[{ text: title }, { text: id, isId: true }]`.
  - `exact id scores 1000`: `scoreFields('a1', …)` for `{ id: 'a1', title: 'Zed' }` gives `score` 1000.
  - `id prefix beats title substring`: `rank('a1', [{id:'zz', title:'Data1'}, {id:'a1x', title:'Q'}])` returns ids `['a1x', 'zz']`.
  - `title prefix, then word prefix, then substring`: query `seg`, titles `Segment Tree` (800), `Lazy Segment` (750) and `Bisegment` (700), in that order.
  - `all words in any order`: `tree seg` matches `Segment Tree` with score 600.
  - `a swapped pair is one typo`: `sgement` matches `Segment Tree` with score 340.
  - `two typos allowed from 8 characters`: `knapsakc` matches `Knapsack Problem`, and its score is at least 280.
  - `short queries get no typo tier`: `sge` against `Segment` has no tier-7 hit. It is a subsequence hit with a score of 200 or less.
  - `Thai: partial title is a substring hit`: `ค้นหา` matches `ต้นไม้ค้นหา` with score 700.
  - `Thai: a missing tone mark is a typo hit`: `ตนไม` matches `ต้นไม้ค้นหา` with a score in [280, 340].
  - `no match returns null`: `scoreFields('qqqq', [{ text: 'Segment' }])` is `null`.
  - `ranges mark the matched part`: `seg` on `Lazy Segment` gives ranges `[[5, 8]]`.
  - `tie-break puts touched problems first`: two titles score the same, and the `tieBreak` callback prefers `attempted`. The attempted item comes first.
  - `ranks 2,000 titles in under 50 ms`: generate 2,000 titles of the form `Problem ${i} ${word}`, then time `rank('problme 15', items, …)`. Assert under 50 ms (a blow-up guard, not a benchmark).
- [ ] **Step 2: Run them and see them fail**

Run: `cd frontend && npx jest src/tests/features/spotlight/fuzzy.test.ts`
Expected: FAIL; the module is not found.

- [ ] **Step 3: Implement `fuzzy.ts`.** Compute OSA with two rolling rows plus the previous-previous row; no recursion. For the typo tier, slide the window over each normalised field and stop early when the distance is 0.
- [ ] **Step 4: Run the tests**

Run: `cd frontend && npx jest src/tests/features/spotlight/fuzzy.test.ts`
Expected: PASS. If a Thai expectation fails, fix the scorer, not the expected tier.

- [ ] **Step 5: Commit**

```bash
git add frontend/src && git commit -m "feat(spotlight): in-house fuzzy scorer"
```

---

### Task 4: Recently opened

**Files:**
- Create: `frontend/src/features/spotlight/recent.ts`
- Create: `frontend/src/features/spotlight/useRecordRecent.ts`
- Modify, to record a visit once the page's data has loaded:
  - `frontend/src/pages/problem/ProblemDetail.tsx`: kind `problem`, the problem id and title.
  - `frontend/src/pages/learn/LessonPage.tsx`: kind `lesson`; id = lesson slug, plus the title.
  - `frontend/src/features/contest/ContestLayout.tsx`, or wherever the contest title is loaded under `/contests/:contestId`: kind `contest`.
  - `frontend/src/pages/profile/UserProfile.tsx` (path as imported in `App.tsx`): kind `user`; id = username, title = username.
- Test: `frontend/src/tests/features/spotlight/recent.test.ts`

**Interfaces:**
- Produces:

```ts
export type RecentKind = 'problem' | 'lesson' | 'contest' | 'user';
export interface RecentEntry { kind: RecentKind; id: string; title: string; at: number }
export function readRecent(userId: number): RecentEntry[];
export function recordRecent(userId: number, entry: Omit<RecentEntry, 'at'>, now?: number): void;
export function visibleRecent(entries: RecentEntry[], index: SearchIndex | null): RecentEntry[]; // drops problem/lesson/contest entries missing from index (all of them when index is null); keeps user entries; replaces title with the index title
export function useRecordRecent(entry: Omit<RecentEntry, 'at'> | null): void; // no-op for guests or null entry; records once per distinct kind+id
```

Storage key: `` `oj.spotlight.recent.${userId}` ``.

- [ ] **Step 1: Write the failing tests**
  - `records most-recent-first without duplicates`: record `a`, `b`, `a`; `readRecent` gives ids `['a', 'b']`.
  - `caps at SPOTLIGHT.RECENT_MAX`: after 10 records, the list has 8 entries.
  - `keys storage by user id`: what user 1 records is not in `readRecent(2)`.
  - `ignores corrupt JSON and overwrites it`: put `'{bad'` in storage. `readRecent` is `[]`, and the next record leaves valid JSON.
  - `survives storage throwing`: `setItem` throws, and `recordRecent` does not.
  - `visibleRecent drops entries missing from the index and refreshes titles`:
    - a problem not in `index.problems` is dropped;
    - a lesson title in the index wins over the stored one;
    - a user entry is kept;
    - with `index` null, only user entries are kept.
  - `useRecordRecent records once per kind+id`: render the hook twice with the same entry; storage has 1 entry. Mock `useAuth` to give user id 1.
- [ ] **Step 2: Run them and see them fail**

Run: `cd frontend && npx jest src/tests/features/spotlight/recent.test.ts`
Expected: FAIL; the module is not found.

- [ ] **Step 3: Implement** `recent.ts` and `useRecordRecent.ts`, and call `useRecordRecent` in the four pages. Each page passes `null` until its data has loaded.
- [ ] **Step 4: Run the new tests and the four pages' existing suites**

Run: `cd frontend && npx jest src/tests/features/spotlight/recent.test.ts src/tests/pages/ProblemDetail.test.tsx src/tests/pages/LessonPage.test.tsx src/tests/features/contest/ContestLayout.test.tsx src/tests/pages/UserProfile.test.tsx`
Expected: PASS. Use whatever suites exist for the four pages; `ls` them first.

- [ ] **Step 5: Commit**

```bash
git add frontend/src && git commit -m "feat(spotlight): remember recently opened problems, lessons, contests and people"
```

---

### Task 5: `useSearchIndex` (memory cache, warm-up, stale marking)

**Files:**
- Create: `frontend/src/features/spotlight/searchIndexStore.ts`: module-level state and the functions below.
- Create: `frontend/src/features/spotlight/useSearchIndex.ts`
- Modify: `frontend/src/components/shell/AppShell.tsx`: mount `useSearchIndexWarmup()`.
- Modify: `frontend/src/hooks/useCodeSubmission.ts`: call `markSearchIndexStale()` after `submissionService.submit` resolves (line 152).
- Modify: `frontend/src/features/submission/useLiveSubmission.ts`: call `markSearchIndexStale()` in the SSE handler (line 51) when an update for the watched submission arrives.
- Modify: `frontend/src/hooks/useSubmissions.ts`: call `markSearchIndexStale()` in its `subscribeSubmissions` handler (line 88).
- Test: `frontend/src/tests/features/spotlight/useSearchIndex.test.tsx`

**Interfaces:**
- Produces:

```ts
export function markSearchIndexStale(): void;
export function resetSearchIndex(): void;                // test helper and user change
export function useSearchIndexWarmup(): void;            // once per tab per signed-in user id, via requestIdleCallback (fallback setTimeout 1500 ms)
export function useSearchIndex(open: boolean): { index: SearchIndex | null; loading: boolean };
```

The store holds `{ userKey: number | 'guest', index, fetchedAt, stale, inFlight }`.

- **On open,** `useSearchIndex(true)` fetches when any of these holds:
  - no index is held;
  - `userKey` differs from the current user;
  - `stale` is set;
  - `Date.now() - fetchedAt > SPOTLIGHT.INDEX_STALE_MS`.
- **While a fetch runs,** the held index is returned when it belongs to the same user, and `null` otherwise.
- **Concurrent opens share** one in-flight promise.
- **A fetch failure** leaves `index` as it was (or `null`) and is swallowed.
- **Guests:** a guest in PUBLIC mode fetches on open with no warm-up. A guest in PRIVATE mode never fetches; use `useSettings().isPrivateMode`.

- [ ] **Step 1: Write the failing tests.** Mock `searchService` and `useAuth`, and use fake timers.
  - `warm-up fetches once per user when idle`: render the warm-up hook twice. After `jest.runAllTimers()`, `getIndex` has been called once.
  - `open reuses a fresh index`: fetch, then reopen within 60 s; 1 call.
  - `open refetches after 60 s`: advance 60,001 ms, then reopen; 2 calls.
  - `markSearchIndexStale makes the next open refetch`, and does not fetch by itself: the call count is unchanged until the next open.
  - `drops the held index when the user changes`: user 1's index is held; switch to user 2. The hook returns `index: null` until user 2's fetch resolves.
  - `a failed fetch keeps the old index`
  - `PRIVATE-mode guest never fetches`
- [ ] **Step 2: Run them and see them fail**

Run: `cd frontend && npx jest src/tests/features/spotlight/useSearchIndex.test.tsx`
Expected: FAIL; the module is not found.

- [ ] **Step 3: Implement** the store and the hooks, and wire the three `markSearchIndexStale()` calls and the warm-up mount.
- [ ] **Step 4: Run the new suite and the touched hooks' existing suites**

Run: `cd frontend && npx jest src/tests/features/spotlight/useSearchIndex.test.tsx src/tests/hooks/useSubmissions.test.tsx src/tests/features/submission/useLiveSubmission.test.tsx src/tests/App.shell.test.tsx`
Expected: PASS. Suites that mock `searchService` need no change. Those that render `AppShell` may need `jest.mock('../services/searchService', …)`; add it.

- [ ] **Step 5: Commit**

```bash
git add frontend/src && git commit -m "feat(spotlight): cached search index with warm-up and stale marking"
```

---

### Task 6: The Spotlight palette

**Files:**
- Modify: `frontend/src/components/shell/CommandPalette.tsx` (rewrite the body; keep the `Dialog` and `cmdk` shell)
- Modify: `frontend/src/components/shell/CommandPalette.module.css`
- Create, if `CommandPalette.tsx` would pass ~250 lines: `frontend/src/features/spotlight/SpotlightItems.tsx` for the item renderers.
- Test: `frontend/src/tests/components/shell/CommandPalette.test.tsx` (update)

**Interfaces:**
- Consumes:
  - `useSearchIndex(open)` (Task 5);
  - `rank` and `FuzzyHit` (Task 3);
  - `readRecent` and `visibleRecent` (Task 4);
  - `submissionService.searchUsers` (existing);
  - `navItemsFor` (existing);
  - `formatTimeAgo` (`utils/formatters.ts`);
  - `StatusMark` / `VerdictText` (`components/ui`).
- Drops: `contestService.getAll` and `submissionService.searchProblems`; the index replaces both. Keep the existing page and theme behaviour.

**Behaviour** (spec §6.5):

- **Opening view (empty query)**, for a signed-in user, in this order:
  1. **Continue:** `index.recent.continue`.
     - The item shows the title, the id (monospace) and `Attempted · {bestScore}/100 · {formatTimeAgo(lastTriedAt)}`.
     - It links to `/problems/:id`.
  2. **Recent submissions:** the first 3.
     - The item shows `#{id}`, the problemId (monospace), `VerdictText` for the status, the score when not null, and the time ago.
     - It links to `/submissions/:id`.
  3. **Recently opened:** `visibleRecent(readRecent(user.id), index)`, the first 5. Each links to its page:
     - `/problems/:id`;
     - lessons: `/learn/:trackSlug/:slug` (trackSlug taken from the index);
     - `/contests/:id`;
     - `/profile/:username`.
  4. **Go to** and **Actions**, as today.

  Empty groups are omitted. A guest sees only Go to and Actions.
- **Typed view**:
  - **Ranking:**
    - problems: fields `[title, id(isId)]`; the tie-break puts `attempted` first, then `solved`, then `null`;
    - lessons: fields `[title, trackTitle]`;
    - contests: fields `[title]`;
    - pages: fields `[label]`; this replaces today's substring filter;
    - theme action: fields `['Toggle theme']`.
  - **People** come from `submissionService.searchUsers(term)` for every signed-in user. The old `isStaff` gate goes. It is debounced `SPOTLIGHT.PEOPLE_DEBOUNCE_MS`, and its result is stored with its term (keep today's stale guard).
  - **Group order:**
    - Problems, Lessons, Contests and People are ordered by their best hit's score, descending; ties keep that order.
    - People has no score, so it goes last among these four.
    - Go to and Actions are always last.
  - **Problem item:**
    - the title, with `ranges` in `<mark>` (styled as bold, not a highlight colour);
    - the id in monospace;
    - `StatusMark` plus the visible text `Solved` / `Attempted` when the status is set;
    - `Hidden` when `hidden`.
  - **Lesson item:** the title, the track title, and a `Check` icon with the sr-only text `Completed` when completed.
  - **Contest item:** the title and a status label:
    - `scheduled` → `Upcoming`;
    - `running` → `Running`;
    - `finishing` and `finished` → `Finished`.
- **Index state:** while the index is `null`, typed queries still rank pages and actions. When the index fetch failed, there is no error UI.

- [ ] **Step 1: Update the tests.**
  - Replace the `searchProblems` / `contestService` mocks with:
    - `jest.mock('../../../features/spotlight/useSearchIndex', …)`, returning a fixture index;
    - a `localStorage` seed for recents.
  - Keep `searchUsers` mocked. New and changed cases:
    - `opening view shows Continue, Recent submissions and Recently opened`: the group headings are in this order, `Continue`, `Recent submissions`, `Recently opened`, `Go to`.
    - `a guest's opening view has only Go to and Actions`
    - `typed query ranks a misspelled title first and shows its status`: `sgement` puts `Segment Tree` first in Problems, with the text `Attempted`.
    - `a lesson-title query puts Lessons before Problems`
    - `students can search people`: a `user` role, after the debounce, calls `searchUsers` and shows `alice`.
    - `does not show a stale people answer`: the answer for `al` resolves after the query changed to `bo`, and `alice` is not shown.
    - `staff see the Hidden badge`
    - `selecting a recent submission navigates to /submissions/:id`
    - `with no index, typed queries still find pages`: the hook returns `{ index: null }`; `prob` shows the `Problems` page item.
  - Delete the cases that assert the old `searchProblems` calls.
- [ ] **Step 2: Run them and see them fail**

Run: `cd frontend && npx jest src/tests/components/shell/CommandPalette.test.tsx`
Expected: FAIL on the new cases.

- [ ] **Step 3: Implement** the palette as specified, with the CSS for the status, Hidden and track text using existing tokens. Change the placeholder text.
- [ ] **Step 4: Run the suite, lint and the type-check**

Run: `cd frontend && npx jest src/tests/components/shell/CommandPalette.test.tsx && npx eslint src/components/shell src/features/spotlight && npm run type-check`
Expected: PASS, 0 lint errors, and the type-check exits 0.

- [ ] **Step 5: Commit**

```bash
git add frontend/src && git commit -m "feat(spotlight): Spotlight palette with opening view, fuzzy results and people for students"
```

---

### Task 7: Visual baselines, docs and the full check

**Files:**
- Modify: `frontend/tests/visual/fixtures.ts`: in `mockStudentApi`, route `**/api/search/index` to a fixture index with Continue, 3 submissions, 2 lessons and 1 contest.
- Modify: `frontend/tests/visual/student-pages.spec.ts`: add `spotlight, opening view` and `spotlight, opening view, dark`. Each one does this:
  - open `/`;
  - seed `localStorage` with 2 recents;
  - press `Control+K`;
  - wait for `Continue`;
  - call `waitForStableUi`;
  - take a full-page screenshot.
- Modify: `README.md`, in the Features list: add a **Spotlight search** bullet. Say in one or two sentences that ⌘K finds problems, lessons, contests and people with typo-tolerant matching, and opens on Continue, recent submissions and recently opened pages.
- Modify: `CLAUDE.md`, under Frontend structure: add one line, `features/spotlight/` (search index store, fuzzy scorer, recents) behind `GET /search/index`.

- [ ] **Step 1: Add the visual tests and generate their baselines**

Run: `cd frontend && npm run test:visual:update -- --grep spotlight && npm run test:visual -- --grep spotlight`
Expected: new snapshots are written, then 2 pass. Look at both PNGs before committing them: the opening view shows the groups in spec order in light and dark.

- [ ] **Step 2: Run the full checks**

Run: `cd frontend && npm run validate`
Expected: exit 0, and the services coverage stays at or above 85 % branches and 90 % lines.

Run: `cd backend && npm test`
Expected: exit 0. A local run without `INTEGRATION_DATABASE_URL` skips the integration suite, so CI must pass it too.

- [ ] **Step 3: Commit**

```bash
git add frontend/tests README.md CLAUDE.md && git commit -m "test(spotlight): visual baselines; docs"
```
