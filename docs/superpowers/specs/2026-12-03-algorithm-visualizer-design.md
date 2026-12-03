# Algorithm Visualizer — design

Date: 2026-12-03 · Status: for owner review (builder check done) · Branch: `feat/algorithm-visualizer`

## 1. Intent

Students on OJ Grader (school students and camp participants) read a lesson,
then attempt its problems. Some algorithms are hard to follow from text and a
static code block alone: how `lo/mid/hi` close in, how a BFS wave spreads, how
Dijkstra settles distances, how a knapsack table fills, how a heap sifts. The
Visualizer lets a student watch an algorithm run step by step, on a prepared
example or on a small input they type themselves (for example a problem's
sample), with the C++ code and the variables in view.

Prior art the owner pointed to: VisuAlgo, algovisual.dev, alg0.dev. From them we
keep: a categorized catalog, a step player (play / pause / step / speed), live
code-line highlighting, a variables panel, per-step narration, and user input.

The long-term goal is "every algorithm used in the OJ's lessons and problems"
(about 35–40 visualizations, roughly one per lesson; survey in §11). This spec
covers the **MVP**: the whole frame plus five algorithms, one per renderer
family, so that every later algorithm is a small, independent PR.

## 2. Goals, non-goals, anti-goals

**Goals (MVP)**

- A **Visualizer** page in the left nav, under Practice, right after Learn.
- A catalog grouped like Learn (Foundations, Intermediate, Advanced, Data
  Structures (CP::)), each entry a card with a static SVG picture that conveys
  the algorithm, plus a search box.
- A full-screen viewer per algorithm (the app shell and left nav stay):
  canvas, C++ code with the current line highlighted, variables, Thai
  narration of the step, a player, and **Edit input**.
- Five algorithms: **Binary search**, **BFS / flood fill on a grid**,
  **0/1 knapsack**, **Dijkstra**, **Binary heap**.
- Each viewer links to its lesson and that lesson's practice problems.

**Non-goals (this round)**

- Running the student's own code (blocked by the CSP's `script-src 'self'`
  in the browser; a server-side tracer would be a new sandbox next to the
  judge). Not planned.
- Content managed outside the frontend (CP-Author import, DB tables, admin
  UI). Can come later without rewriting the engine (§5.6).
- Back-links from lessons or problem pages to the Visualizer (needs CP-Author
  content edits; the lessons audit is running now). Follow-up.
- Visualizer entries in the ⌘K Spotlight palette. Follow-up.
- Quizzes, progress tracking, XP.
- Placeholder "coming soon" cards: the catalog lists only finished algorithms.

**Anti-goals** (would make this a failure even if it works)

- A visualization that disagrees with the lesson's code or the judge's
  semantics (for example a heap that is min-first while the lesson's
  `priority_queue` is max-first).
- Animations that can be watched but not controlled: every state must be
  reachable by stepping forward and back.
- Breaking the CSP, adding inline scripts, or adding backend work for the MVP.

## 3. Constraints

- Frontend only: React 19 + Vite + TypeScript, CSS Modules, existing shell and
  `components/ui` primitives. Must pass `npm run validate` and `npm run build`
  (which fails on inline scripts).
- CSP: `script-src 'self'`, no `unsafe-eval`, no WASM. Everything is plain
  bundled TS.
- UI chrome in English; step narration and algorithm explanations in casual
  Thai, matching the lessons' voice.
- C++ only in the code panel, matching the lessons' templates.
- Same access rule as Learn: routes wrapped in `PrivateRoute` (guests allowed
  in public mode, sign-in required in private mode).
- No new runtime dependency for the MVP (graph layout is written in-house,
  §5.4). highlight.js is already a dependency and may be used for the code
  panel.

## 4. Approaches considered

| | Approach | Trade-off | Decision |
|---|---|---|---|
| A | **Frontend-only, precomputed trace.** Each algorithm is a TS module that validates input and returns the full list of steps up front; a shared player indexes into it; shared React + SVG renderers draw a step. | Fastest to ship; back-stepping and scrubbing are free; step generators are pure functions, easy to unit-test; no backend or CSP impact. Editing Thai text needs a frontend deploy. | **Chosen by the owner.** |
| B | Content in CP-Author (code, narration, presets) imported like lessons; engine in the frontend. | Text editable without deploy, but needs tables, an importer and an admin page, and the step generators are code anyway, so only text moves. Not worth it for the MVP. | Rejected for now. |
| — | Live generator functions that `yield` while playing. | Stepping back means re-running; harder to test. | Rejected. |
| — | An off-the-shelf visualization library. | None shows C++ code with Thai narration the way we want; adds dependencies. | Rejected. |

## 5. Design

### 5.1 Routes and navigation

- `/visualizer` — catalog (`pages/visualizer/VisualizerHome.tsx`).
- `/visualizer/:algoSlug` — viewer (`pages/visualizer/VisualizerPage.tsx`).
  Unknown slug → the app's existing not-found page.
- Both wrapped in `PrivateRoute`, like `/learn`.
- Nav: add `{ key: 'visualizer', label: 'Visualizer', to: '/visualizer', icon: <Phosphor icon>, group: 'practice' }`
  after `learn` in `components/shell/navItems.ts`. Icon choice is the builder's
  (something like `Graph` or `PlayCircle`).

### 5.2 Catalog

- Header with title, one-line English subtitle, and a search input.
- Four sections in Learn's track order: Foundations, Intermediate, Advanced,
  Data Structures (CP::). A section with no finished algorithm is not shown.
  The MVP's five land in Foundations (Binary search), Intermediate (BFS /
  flood fill, Knapsack, Dijkstra) and Data Structures (Binary heap).
- Card: static SVG illustration (the motif of the algorithm, e.g. an array
  with lo/mid/hi, a weighted graph, a filled table, a heap tree), English
  name, one-line Thai summary. Whole card is a link to the viewer.
  Illustrations are static (no looping animation) and use theme colors so they
  work in light and dark themes.
- Search filters cards client-side across: English name, Thai name/aliases,
  and tags (e.g. `dijkstra`, `shortest path`, `ไบนารี`, `heap`, `pq`). Empty
  result shows a short "No visualizations match" line. The query is kept in
  the URL (`?q=`) so back-navigation restores it.

Sketch:

```
Visualizer                                        [ Search… dijkstra, heap, ไบนารี ]
FOUNDATIONS          INTERMEDIATE            DATA STRUCTURES (CP::)
[▦ lo mid hi ]       [ BFS wave on grid ]    [ heap tree ]
Binary search        BFS / Flood fill        Binary heap
                     [ table filling ]
                     Knapsack (0/1)
                     [ weighted graph ]
                     Dijkstra
```

### 5.3 Viewer

Full height of the content area; the left nav stays.

```
← Visualizer · Dijkstra · Intermediate           Lesson: Shortest Paths →  Practice (3) ▾
┌──────────────────────────────────────────┐ ┌────────────────────────┐
│                                          │ │ C++ code, line lit     │
│              canvas (SVG)                │ ├────────────────────────┤
│                                          │ │ variables: dist[], pq  │
└──────────────────────────────────────────┘ └────────────────────────┘
Step 7/23 — ดึงโหนด 3 (dist = 5) ออกจาก pq แล้วลองผ่อนคลายเส้น 3→4
⏮  ◀  ▶/❚❚  ▶  ⏭   ───●──── scrubber   speed 0.5× 1× 2× 4×   [Edit input] [Examples ▾]
```

- **Header**: back link to the catalog, algorithm name, track label, and
  links (§5.5).
- **Canvas**: the renderer for this algorithm (§5.4), scaled to fit.
- **Code panel**: the algorithm's C++ code with line numbers; the step's
  line(s) highlighted. Read-only.
- **Variables panel**: name → value pairs the step reports (arrays shown
  compactly; long arrays truncated with a count).
- **Narration**: one or two short Thai sentences per step, plus "Step k/n".
- **Player**: first, previous, play/pause, next, last; a scrubber over all
  steps; speed presets. Keyboard: Space = play/pause, ←/→ = step,
  Home/End = first/last (only while focus is not in a text field).
  `prefers-reduced-motion`: no tweening between steps; autoplay still works
  but jumps.
- **Examples ▾**: 2–4 prepared inputs per algorithm (e.g. "basic",
  "not found", "tie", "worst case"). Default = first example.
- **Edit input**: opens a `Dialog` with a textarea in the algorithm's input
  format (§6), a short format note, and inline validation errors (line and
  reason). Apply regenerates the trace and resets to step 1. Invalid input
  never replaces the current trace.
- **Below the fold** (scroll): a short Thai "How it works" paragraph and the
  complexity, so the first screen is all visualization.
- **Mobile (< 768 px)**: canvas first, then narration and player, then
  collapsible Code and Variables sections.

### 5.4 Engine

```
features/visualizer/
  registry.ts              // list of VisualizerEntry, catalog order and search data
  types.ts                 // Step, VisualizerEntry, renderer contracts
  player/                  // usePlayer hook (index, playing, speed), PlayerBar, keyboard
  panels/                  // CodePanel, VariablesPanel, Narration, InputDialog
  renderers/
    ArrayRenderer.tsx      // cells with values, index labels, named pointers, ranges
    GridRenderer.tsx       // cells: wall/open/visited/frontier/current, optional numbers
    TableRenderer.tsx      // DP table: row/col headers, filled/current/dependency cells
    GraphRenderer.tsx      // nodes, (directed) edges with weights, node labels, states
    TreeRenderer.tsx       // binary tree from an array (heap), plus the backing array
    graphLayout.ts         // small force-directed layout, deterministic seed
  algorithms/
    binarySearch.ts  bfsGrid.ts  knapsack.ts  dijkstra.ts  binaryHeap.ts
  illustrations/           // one static SVG component per algorithm (catalog cards)
```

- `VisualizerEntry`: `slug`, `name`, `nameTh`, `tags`, `track`
  (`foundations | intermediate | advanced | data-structures`), `lessonSlug`
  (nullable), `summaryTh`, `howItWorksTh`, `complexity`, `code` (C++ string),
  `examples` (named input strings), `inputFormat` (Thai/English help text),
  `parse(text) → { ok, value } | { ok: false, errors: {line, message}[] }`,
  `trace(value) → Step[]`, `Renderer`, `Illustration`.
- `Step`: `{ line: number | number[]; narration: string; vars: Record<string, VarValue>; view: <renderer-specific snapshot> }`.
  Steps are immutable snapshots, so the player is just an index.
- Each algorithm's `trace` is a pure function. A hard cap of
  **5,000 steps** per trace; input limits (§6) keep real traces well under it.
  If a trace would exceed the cap, `parse` must already have rejected the input.
- The algorithm code is loaded only when its viewer opens (per-algorithm
  dynamic `import()` from the registry) so the catalog stays light. Builder
  may keep everything in one chunk if the total is small; measure.
- Graph layout: deterministic force-directed layout over ≤ 12 nodes (fixed
  seed, so the same input always draws the same way); prepared examples may
  carry hand-placed coordinates instead.

### 5.5 Lesson and practice links

- `lessonSlug` per entry. The viewer fetches the existing
  `GET /learn/lessons/:lessonSlug` (via the existing learn service) to get the
  lesson's title, its track slug (to build `lessonPath(track, lesson)`), and
  its `problems`.
- Shows "Lesson: <title> →" and a "Practice (n)" menu listing problems that
  are `available` (title + difficulty, linking to the problem page). Staff see
  unavailable ones greyed with their reason, like Learn does.
- If the request fails (404 hidden track, private mode guest, network), the
  links are simply not shown; the visualizer itself never depends on it.
- Lesson slugs for the MVP (from `CP-Author/lessons`):
  Binary search → `binary-search-array`; BFS / flood fill → `flood-fill`;
  Knapsack → `dp-grids-knapsack`; Dijkstra → `shortest-paths`;
  Binary heap → `binary-heap`.

### 5.6 Growing to "every algorithm"

- One PR per wave, each adding entries to `registry.ts` plus their
  `algorithms/*.ts`, illustrations and tests; a wave adds a renderer only when
  it needs a new family. Suggested order: rest of Foundations (two pointers,
  sliding window, recursion tree, binary exponentiation, bitmasks, sorting) →
  Intermediate graphs and trees (BFS/DFS on graphs, Bellman–Ford,
  Floyd–Warshall, tree DFS, LCA) → remaining Intermediate (greedy, merge sort,
  backtracking, 1D/grid DP, monotonic stack/queue, sweep line, KMP/Z/hashing)
  → Advanced (Kruskal + DSU, Prim, Fenwick, segment tree, lazy, matrix
  exponentiation) → Data Structures CP:: (dynamic array, stack, ring buffer,
  heap operations).
- If text editing without deploy becomes important, the Thai strings and
  examples can move to CP-Author later; the `VisualizerEntry` shape already
  separates them from the code.

## 6. The MVP algorithms

Inputs are small on purpose (they must fit the screen and stay readable).
Formats are plain whitespace-separated text, like problem input.

| Algorithm | Renderer | Input format | Limits | Semantics to match |
|---|---|---|---|---|
| **Binary search** | Array | line 1: the array; line 2: target `x`. Mode selector in the dialog: `lower_bound` / `upper_bound` / exact find (default `lower_bound`). The code is the lesson's `firstAtLeast` / `firstGreater`; exact find is `firstAtLeast` followed by `lo < n && a[lo] == x` (no closed-interval loop, which would contradict the lesson). | 1 ≤ n ≤ 32, \|a_i\| ≤ 999; array must be non-decreasing (error says so, with a "Sort it for me" button) | The half-open `lo/hi` loop used in the *Binary Search on an Array* lesson; pointers `lo`, `mid`, `hi` drawn on the array; final answer index (or `n`). |
| **BFS / flood fill** | Grid | rows of `.` (open), `#` (wall), one `S` (start); optional neighbourhood 4/8 selector (default 4). | 1 ≤ R, C ≤ 15 | Queue-based BFS from `S`; cells show distance; frontier/visited/current colors; variables show the queue (truncated). Same code shape as the *Flood Fill* lesson. |
| **0/1 knapsack** | Table | line 1: `n W`; next `n` lines: `weight value`. | 1 ≤ n ≤ 8, 1 ≤ W ≤ 20, 1 ≤ w ≤ 20, 0 ≤ v ≤ 999 | The lesson's own 2D trace-back program in *DP on Grids & Knapsack* ("ย้อนหาว่าเลือกชิ้นไหน": `n`, `cap`, `c`, `w[i]`, `v[i]`, 1-indexed items). Each step fills one cell `dp[i][c]`, highlighting the cells it reads (`dp[i-1][c]`, `dp[i-1][c-w[i]]`); the final steps walk the trace-back and mark the chosen items. |
| **Dijkstra** | Graph | line 1: `n m s` (directed/undirected selector, default undirected); next `m` lines: `u v w`, 1-indexed. | 1 ≤ n ≤ 12, 0 ≤ m ≤ 30, 0 ≤ w ≤ 99 (negative weights rejected, message explains why) | Priority-queue Dijkstra with lazy deletion as in *Shortest Paths*: pop, skip-if-stale, relax. Node labels show `dist`; pq contents in variables; settled/frontier/current colors; relaxed edge highlighted. Unreachable = `∞`. |
| **Binary heap** | Tree (+ array) | one operation per line: `push x` or `pop`. | ≤ 31 elements in the heap at once, ≤ 40 operations, \|x\| ≤ 999 | The lesson's `CP::priority_queue` code (`fixUp` in *Binary Heap*, `fixDown` from `header-problems/lib/priority_queue.h`, which *Heap Operations* uses). These do **not** swap: they copy the moving value into `tmp`, pull the parent/child into the gap one level at a time, and write `tmp` once at the end. The animation follows the code: `tmp` is drawn held beside the tree, an empty gap moves through tree and array, and the last step drops `tmp` in. Ordering switch in the dialog: **max-heap** (`std::less`, default, as in the lesson) / **min-heap** (`std::greater`); comparisons go through `mLess` as in the lesson. |

Builder: read each lesson's code and use the same structure, names and
ordering in `code`, so the highlighted line maps to what students read. If a
lesson's code differs from the table above, the lesson wins. Thai narration
uses each lesson's own terms (e.g. the CP:: lessons and the graph lessons do
not use the same Thai word for a node; follow the linked lesson).

## 7. Testing

- **Jest unit tests** per algorithm: `parse` accepts the examples and rejects
  each limit violation with a useful line/message; `trace` final state is
  correct against an independent simple implementation on random small inputs
  (property-style loop with a fixed seed); every step's `line` exists in
  `code`; step counts stay under the cap at the input limits.
- **Engine tests**: `usePlayer` (step, bounds, play/pause, speed, reset on new
  trace), keyboard shortcuts, graph layout determinism.
- **RTL tests**: catalog renders sections and filters on search (Thai and
  English), `?q=` round-trip; viewer renders code/vars/narration for step 1,
  Next advances, Edit input shows errors and applies valid input; lesson links
  hidden when the lesson request fails.
- **Nav test**: Visualizer item present for guests in public mode and for
  signed-in users.
- **Playwright visual tests**: catalog and one viewer (Dijkstra at a fixed
  step), desktop and mobile, following the existing `tests/visual` setup.
  The new nav item changes every existing baseline that shows the left nav;
  regenerate them (`npm run test:visual:update`) in the same PR.
- `npm run validate` and `npm run build` green.

## 8. Decided by the owner

- Its own page in the nav named **Visualizer**, organized into categories.
- Layout E: grouped by Learn's tracks, cards with pictures that convey the
  content, a search box; opening one shows it full screen with the nav kept.
- Input: prepared examples **and** student-edited input (option 2).
  Running students' own code is out.
- MVP algorithms: Binary search, BFS / flood fill, Grid DP / Knapsack,
  Dijkstra, Binary heap.
- Approach A (frontend-only, precomputed trace).

## 9. My calls (owner may override)

- Nav position right after Learn; route `/visualizer`.
- Static (not looping) card illustrations.
- Thai narration and explanations; English UI; C++ only.
- Knapsack (0/1) as the MVP's DP; grid DP joins later on the same Table renderer.
- Lesson links only from the viewer this round; no back-links, no Spotlight.
- Catalog shows only finished algorithms.
- In-house deterministic graph layout instead of adding d3.
- Input limits in §6.
- Search query kept in `?q=`.
- Heap animation follows the lesson's `tmp`-and-gap code rather than swaps;
  max/min switch with max as default.
- Binary search exact find = `firstAtLeast` + equality check.
- Step cap 5,000 (an 8-direction BFS on 15×15 can pass 2,000 if each
  neighbour check is a step).
- Dijkstra: the lesson's template is directed from node 1; the visualizer takes
  `n m s` and defaults to undirected, with a directed switch.

## 10. Left to the builder

Icon choice; exact colors (from existing theme tokens); animation easing and
default speed; illustration artwork; panel proportions; whether to code-split
per algorithm (measure first); example inputs (2–4 per algorithm, at least one
edge case each); wording of English chrome.

## 11. Survey (2026-12-03)

Sources: `PROBLEM_CATEGORIES` (16), CP-Author `lessons/` (36 lessons, 4
tracks), `header-problems/` (50, all Data Structures), `standard-problems/`
(82 `lp_*`, a set per lesson). Algorithms by track:

- Foundations: sorting, binary search on array / on answer, two pointers,
  sliding window, recursion, binary exponentiation, bitmasks,
  set/map/priority_queue/deque, complexity.
- Intermediate: greedy, divide & conquer (merge sort), state-space search
  (backtracking, BFS over states), DP 1D, grid DP + knapsack, BFS/DFS, flood
  fill, Dijkstra / Bellman–Ford / Floyd–Warshall, tree basics, LCA (binary
  lifting), monotonic stack/queue, sweep line, hashing / KMP / Z.
- Advanced: Kruskal + DSU, Prim, Fenwick, segment tree, lazy propagation,
  matrix exponentiation.
- Data Structures (CP::): pair ordering, dynamic array, array stack, ring
  buffer queue, binary heap.

Categories with no lessons or problems yet: Geometry, Constructive,
Implementation, Other (2D-Grid partly via flood fill).
