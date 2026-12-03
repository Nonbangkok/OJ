# Spotlight search (⌘K) — design

Date: 2026-12-03. Status: draft for owner approval (builder-checked).

## 1. Intent

The ⌘K palette (`frontend/src/components/shell/CommandPalette.tsx`, built on
`cmdk`) becomes a Spotlight-style search over everything a student cares about,
and it knows the viewer's own progress.

Students open it most. The owner named four reasons, in their words:

1. to go back and keep working on a problem;
2. to find a problem a friend mentioned;
3. to look at their latest submission again;
4. to open a problem they have done before.

Jobs 1, 3 and 4 need no typing, so the palette shows them as soon as it opens.
Job 2 is real search. Friends usually say **part of a problem's name**, often
in Thai, and students **mistype** it, so matching must be fuzzy (owner
decision).

Success: a student presses ⌘K, and the problem they were on, their last
submission and the problems they recently opened are already there. When they
type part of a half-remembered, misspelled title, the right problem is in the
first few results, marked Solved or Attempted.

## 2. Today

- `CommandPalette.tsx` searches problems with `GET /search/problems`
  (`id ILIKE %q% OR title ILIKE %q%`, `LIMIT 10`, no ranking, no status). It
  filters contests in the browser from `contestService.getAll()`. Users are
  searched with `GET /search/users` for staff only, though the endpoint itself
  serves any signed-in user. It also lists the nav pages (`navItemsFor`) and a
  "Toggle theme" action.
- Guests get only pages and the theme action, because both search endpoints
  are `requireAuth` and contests are fetched only for signed-in users.
- Lessons are not searchable. Nothing is shown before the user types beyond the
  page list.
- `GET /me/home` already computes "continue": the most recently tried
  problem that is still unsolved, with its best score and per-case statuses
  (`homeQueryService.ts`, `HomeContinue`).
- The viewer's per-problem status buckets (`solved` = full score,
  `attempted` = has a submission and not full score) are defined in
  `problemQueryService.ts` (`STATUS_CLAUSE`).

## 3. Goals, non-goals, anti-goals

Goals
- One palette that finds problems, lessons, contests, people and pages.
- Fuzzy matching that tolerates partial names, typos and Thai titles, with
  results updating on every keystroke without waiting for the network
  (except people).
- An opening view (empty query) with Continue, Recent submissions and Recently
  opened for signed-in users.
- Each problem result shows the viewer's status: Solved, Attempted or nothing.

Non-goals
- Searching statement text, lesson body text or submission source.
- Topic search ("hard DP problems") or query syntax such as `solved:` or
  `cat:dp`. Categories are not matched in this version.
- Admin or staff actions (rejudge, edit problem, …). The staff pages stay
  where they are. Staff still get the same palette, with hidden problems
  included (see §6.1).
- Contest submissions in "Recent submissions". During a contest the contest
  UI has its own submission list.
- Server-side fuzzy search (`pg_trgm`), Thai word segmentation, and syncing
  the recently-opened list across devices.

Anti-goals (a failure even if it works)
- The index reveals anything the viewer cannot already see elsewhere:
  - hidden problems, or problems attached to a contest, for non-staff;
  - hidden lesson tracks;
  - hidden contests;
  - another user's submissions.
- Opening the palette visibly stalls: the input must take focus at once, and
  the opening view must never wait for the network to type.
- Results jump around while the user types. A stale answer must never replace
  a newer one; this rule is already in the current code and is kept.

## 4. Approaches

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | **Client-side fuzzy over a compact index.** One request on open returns every problem, lesson and contest the viewer may see (id, title, a few fields, the viewer's status). The browser matches and ranks on each keystroke. People stay server-side. | Instant, typo-tolerant and character-based, so it handles Thai. The payload grows with the number of problems: about 20 KB gzipped at 1,000 problems, which is fine at today's scale (a few hundred visible). The visibility rules must be applied server-side when the index is built. |
| B | `pg_trgm` in Postgres, with a GIN trigram index and `similarity()` ranking on the server. | Scales to any size and keeps the logic in one place. But a round trip per keystroke. It needs an extension in migrations, which database import and restore must carry. Thai combining vowels and tone marks may not count as word characters under the `postgres:18-alpine` locale, which would split Thai titles into broken trigrams (untested). |
| C | Hybrid: server candidates plus client re-ranking. | It has the costs of both A and B and none of A's instant feel. Rejected. |

The owner picked **A** (2026-12-03).

## 5. Decided

- Approach A.
- Fuzzy matching for problem names, including typos (owner).
- Students are the main audience. The opening view serves jobs 1, 3 and 4 (owner).
- Signed-in students can search people as well. Today this is staff-only, but
  profiles and the scoreboard are already public pages (owner, 2026-12-03).
- "Recently opened" lives in the browser (`localStorage`) and is not stored in
  the database. _Designer's call._
- "Continue" reuses the home "continue" query. _Designer's call._
- UI chrome stays English. Problem and lesson titles show as stored, often in
  Thai. This is the existing project rule.

## 6. Design

### 6.1 Backend: `GET /search/index`

A new route on the existing search router (`submissionController.ts`, next to
`/search/problems`). Mount it behind `requirePublicAccess`:

- In PUBLIC mode, guests get the index without status or recent data.
- In PRIVATE mode, guests get 401, as for other public-browsing routes.

Response (`SearchIndex`):

```ts
interface SearchIndex {
  problems: {
    id: string;
    title: string;
    difficulty: number | null;
    type: 'standard' | 'header';
    status: 'solved' | 'attempted' | null;   // null for untouched and for guests
    hidden?: true;                          // staff only, for hidden / in-contest problems
  }[];
  lessons: {
    slug: string; title: string;
    trackSlug: string; trackTitle: string;
    completed: boolean;                     // false for guests
  }[];
  contests: { id: number; title: string; status: string; startTime: string; endTime: string }[];
  recent: {                                 // null for guests
    continue: HomeContinue | null;          // same query and shape as /me/home
    submissions: {                          // the viewer's own practice-pool submissions, newest first
      id: number; problemId: string; problemTitle: string;
      status: string; score: number | null; submittedAt: string;
    }[];                                    // at most SEARCH_INDEX.RECENT_SUBMISSIONS (5)
  } | null;
}
```

Visibility, reusing the existing predicates and never re-implementing them:

- **Problems.** Use the same visibility predicate as the user-facing problem
  list (`getProblemsWithStatsForUser` / `searchProblems`).
  - Non-staff see visible problems that are not attached to a contest.
  - Staff see every problem. Those a student could not see carry
    `hidden: true`, so the palette can label them.
  - Status uses `STATUS_CLAUSE` from `problemQueryService.ts`.
- **Lessons.** Use the same rule as `getLearnTracks`: hidden tracks only for
  staff. `completed` comes from `lesson_progress`.
- **Contests.** Non-staff see visible contests only, the same rule as the
  public contest list. Staff see all.
- **Recent submissions.** Only rows from `submissions` with
  `user_id = viewer`, for problems the viewer can still open. Use the same
  status and score columns as the "mine" submission feed.

Limits go in a new `SEARCH_INDEX` block in `backend/constants/index.ts`:

- `MAX_PROBLEMS`: 5000;
- `MAX_LESSONS`: 1000;
- `MAX_CONTESTS`: 500;
- `RECENT_SUBMISSIONS`: 5.

Past a cap, rows are cut in a stable order: problems by id (they have no creation time), lessons by track/module/lesson position, contests newest first. The caps are a safety net, not a feature.

Respond with `Cache-Control: private, no-store`. The data is per user and changes
with every verdict. Build the response with a handful of queries in parallel
(`Promise.all`); one call must stay well under 100 ms on the production data
set.

The old `/search/problems` and `/search/users` stay as they are. Other screens
(submission filters, contest filters) use them.

### 6.2 Frontend data: `useSearchIndex`

- `services/searchService.ts` adds `getIndex()`. It has the usual service tests
  and counts toward the services coverage gate.
- `features/spotlight/useSearchIndex.ts` keeps the index in module memory for
  the tab:
  - **Warm-up.** Once per tab after the user is known, it fetches the index
    in the background when the browser is idle (`requestIdleCallback`, with a
    `setTimeout` fallback). The first ⌘K then usually has Continue and Recent
    submissions ready. This costs one request per tab load per signed-in user.
    Guests in PUBLIC mode get no warm-up; they fetch on open.
  - **On palette open**, it refetches when none is held, when the held one is
    older than `SPOTLIGHT.INDEX_STALE_MS` (60 s, in `config/constants.ts`), or
    when it has been marked stale. Meanwhile the held copy is used.
  - **The viewer's own activity marks it stale.** Two events do this:
    - a successful submit, through the existing submit flow;
    - a verdict update for one of the viewer's own submissions on the existing
      SSE stream (`services/realtimeService.ts`, `GET /realtime/submissions`).

    The next open then shows the new submission and the new Solved/Attempted
    status, with no 60 s wait. Marking stale does not fetch by itself, so a
    burst of verdicts costs one request at the next open.
  - Logging out or switching users drops the held index.

  _Designer's call (from the builder check)._
- While the first index loads, the input is already usable. Pages and actions
  match at once, and the other groups fill in when the index arrives. A failed
  fetch shows pages and actions only, with no error toast; the palette keeps
  working.

### 6.3 Recently opened: `features/spotlight/recent.ts`

- Stored in `localStorage` under `oj.spotlight.recent.<userId>`, signed-in
  users only. The list is most-recent-first, with no duplicates (an entry is
  keyed by kind + id) and at most `SPOTLIGHT.RECENT_MAX` (8) entries.
  - An entry is `{ kind: 'problem' | 'lesson' | 'contest' | 'user', id, title, at }`.
- **Recorded when a page is visited, however the user got there.** The pages
  are the problem page, the lesson page, the contest page and a profile page.
  The recording happens once the page's data has loaded, so the title is real.
- **Shown only if still in the current index.** Problems, lessons and contests
  are dropped if the index no longer has them, so a problem hidden since is
  never shown. A user entry is always shown. The current title from the index
  wins over the stored one.
- Corrupt or foreign JSON in storage is ignored and overwritten. Storage errors
  (quota, private mode) are swallowed.

### 6.4 Fuzzy matching: `features/spotlight/fuzzy.ts`

A pure, dependency-free module, unit-tested on its own. _Designer's call: no
library._ Two reasons: none of the common ones (fuse.js, uFuzzy, fuzzysort)
ranks short ids the way this site needs, and Thai combining marks need care.

**Normalisation** of both query and target:

- NFC;
- lower-case;
- collapse whitespace;
- treat `_`, `-` and `.` as spaces for word boundaries.

Thai marks are kept as characters, so a mark is one edit.

**Score tiers**, for problems (on id and title), lessons (on title and track
title), contests (on title) and pages (on label). Within a tier a higher score
wins.

| Tier | Match | Base score |
|---|---|---|
| 1 | id equals the query | 1000 |
| 2 | id starts with the query | 900 |
| 3 | title starts with the query | 800 |
| 4 | a word in the title starts with the query | 750 |
| 5 | title contains the query | 700 |
| 6 | every query word (2+ words) is in the title, in any order | 600 |
| 7 | typo: the query matches a same-length (±1) window of the title or id within `maxErrors` edits | 400 − 60 × errors |
| 8 | subsequence: the query's characters appear in order | 200 − gap penalty (min 50) |

- **Tier 7** uses optimal string alignment distance, so a swap of two
  neighbours is one edit. `maxErrors` = 0 under 4 characters, 1 for 4–7, and 2
  for 8 or more. This tier runs only for queries of at least 4 characters.
- **Tier 8** runs only for queries of at least 3 characters.

Tie-breaks within the same score:

1. problems the viewer has touched first: attempted, then solved, then
   untouched;
2. then the shorter title;
3. then id order.

The positions of the match (tiers 1–6) are returned with each hit so the item
can bold the matched part. Typo and subsequence hits are not highlighted.

Performance: matching 2,000 problems plus lessons must take under 8 ms per
keystroke on a mid-range laptop. A unit test runs it over 2,000 generated
titles and asserts under 50 ms in CI, to catch an accidental blow-up rather
than to measure.

### 6.5 The palette

The placeholder becomes "Search problems, lessons, contests, people…".

**Opening view** (empty query), signed in:

```
[ Search problems, lessons, contests, people…        ]
Continue
  Segment Tree Sum      hp_seg03     Attempted · 60/100 · 2h ago
Recent submissions
  #18234  hp_seg03       Wrong Answer · 60            2h ago
  #18230  lp_bsa01       Accepted                     yesterday
  #18221  hp_seg03       Time Limit Exceeded · 20     yesterday
Recently opened
  Knapsack              lp_dp02      Solved
  Binary Search         Lesson · Foundations
  alice                 Person
Go to
  Problems · Contests · Learn · …   (existing nav items)
Actions
  Toggle theme
```

- At most 1 Continue, 3 recent submissions and 5 recently opened. The Recent
  submissions group links to `/submissions/:id`.
- A group is left out when it is empty.
- A guest's opening view is Go to and Actions, as today.

**Typed query:**

- **Groups.** Problems (up to 8), Lessons (5), Contests (5), People (5), Go
  to, and Actions.
  - Groups are ordered by their best hit's score, so a query that is clearly
    a lesson title puts Lessons first.
  - Go to and Actions always come last.
  - People come from `GET /search/users`, debounced as now. They are for
    every signed-in user (today staff only), and an older answer is never
    shown for a newer query.
- **Problem item.** Title (matched part bold), id (monospace), and a status
  badge: "Solved" or "Attempted", using the same tokens as the problem list.
  Staff also see a "Hidden" badge on hidden problems.
- **Lesson item.** Title, track title and a check mark when the lesson is
  completed.
- **Contest item.** Title and its status (Upcoming, Running, Finished).

Keyboard, focus and dialog behaviour stay as `cmdk` and the shared `Dialog`
already do them.

All new UI chrome is English and uses the existing design tokens:

- Phosphor icons only;
- no emoji;
- no decorative additions.

## 7. Constraints

- **Visibility.** Rules are applied on the server when the index is built
  (§3 anti-goals). The client never filters for security.
- **Validation.** The route takes no parameters; add an empty `.strict()` Zod
  query schema anyway, as other routes do.
- **Code rules.**
  - The production CSP forbids inline scripts.
  - React Compiler lint rules are enforced.
  - `npm run validate` must pass.
- **Coverage gate.** Frontend coverage is enforced on `src/services/*.ts`
  (85 % branches / 90 % lines), so `searchService.ts` needs tests.
- **No database change.** No migration is expected.

## 8. Testing

- **Backend integration** (`tests/integration/searchIndex.test.ts`):
  - **Who sees what:**
    - a non-staff viewer never receives hidden or contest-attached problems,
      hidden tracks or hidden contests;
    - staff receive them, with `hidden: true` on problems;
    - a guest in PUBLIC mode gets no status and `recent: null`;
    - a guest in PRIVATE mode gets 401.
  - **Status:** the solved and attempted buckets match `STATUS_CLAUSE`.
  - **Recent data:**
    - `recent.submissions` holds only the viewer's rows, newest first, capped;
    - `recent.continue` equals what `/me/home` returns.
- **Frontend unit tests:**
  - **`fuzzy.ts`:** each tier; Thai partial titles; a Thai typo (missing or
    wrong tone mark); a swapped pair; id prefix beating title substring; the
    tie-break order; the multi-word any-order tier; the timing test.
  - **`recent.ts`:** dedupe, cap, corrupt JSON, filtering by the index,
    storage throwing.
  - **`useSearchIndex`:** the staleness refetch; the reset on user change.
- **`CommandPalette.test.tsx`**, updated:
  - the opening view groups;
  - guest view;
  - typed results with badges;
  - group ordering by best hit;
  - a stale people answer is not shown;
  - index fetch failure falls back to pages and actions.
- **Visual:** add the palette's opening view, light and dark, to
  `tests/visual/student-pages.spec.ts`, and update the baselines.

## 9. Left to the builder

- Exact query shapes for the index, as long as they reuse the existing
  visibility predicates and stay within the time budget.
- Relative-time formatting ("2h ago"). Reuse any helper the frontend already
  has.
- Whether page visits record to "recently opened" from the page components or
  from a small route-level hook.
- File layout inside `features/spotlight/`.
