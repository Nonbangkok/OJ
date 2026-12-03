# Algorithm Visualizer (MVP) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A `/visualizer` page (catalog + full-screen step viewer) with five algorithms — Binary search, BFS / flood fill, 0/1 knapsack, Dijkstra, Binary heap — driven by prepared examples or student-edited input.

**Architecture:** Frontend only. Each algorithm is a module with a pure `parse(text, options)` and a pure `trace(input) → Step[]` (immutable snapshots); a shared `usePlayer` indexes into the steps; five React + SVG renderers draw a step's `view`. A static registry feeds the catalog and lazy-loads each module. Lesson/practice links reuse `learnService.getLesson`.

**Tech Stack:** React 19, TypeScript, Vite, CSS Modules, highlight.js (core + cpp, already a dependency), Jest + RTL, Playwright visual tests.

**Spec:** `docs/superpowers/specs/2026-12-03-algorithm-visualizer-design.md` (read it first; section numbers below refer to it).

## Global Constraints

- Frontend only: no backend, migration, or new runtime dependency.
- CSP `script-src 'self'`: no inline scripts, no `eval`/`new Function`.
- UI chrome in English; narration, `summaryTh`, `howItWorksTh` in casual Thai, using the linked lesson's own terms.
- Code panel is C++ only, copied from the lesson file named in each task (lesson wins over the spec table).
- Colors only through CSS variables; any new `--viz-*` token needs a value in both `:root` and `[data-theme='dark']` of `src/index.css` (tokens test). No emoji (designGuards regex includes U+2600–27BF, so no ✓ ✗ ★), no gradients, no hljs stock theme (use the existing `--code-*` coloring from `codeHighlight.css`).
- Shared magic values go in `src/config/constants.ts` as `VISUALIZER = { MAX_STEPS: 5000, BASE_STEP_MS: 800, SPEEDS: [0.5, 1, 2, 4], VAR_ARRAY_PREVIEW: 16 }`.
- Routes wrapped in `PrivateRoute` like `/learn`.
- Commits: the owner is the sole author — no `Co-Authored-By` lines, no Claude attribution.
- Every task ends with `cd frontend && npx tsc --noEmit -p .` clean and its own tests green; the final task runs `npm run validate` and `npm run build`.

## Review Focus

1. **Pasting a real problem sample** (CRLF line endings, trailing spaces, trailing blank lines, and for the grid the lesson's leading `R C` line) must parse; a header that disagrees with the grid is an error naming line 1. Tests in Task 3 (binary search, CRLF) and Task 5 (grid header).
2. **Applying new input while autoplay runs** must stop playback and reset to step 1 with the new trace; invalid input must leave the old trace untouched. Test in Task 4.
3. **Moving from one algorithm to another** (`/visualizer/binary-search` → `/visualizer/dijkstra` via a link, same component instance) must reset input, options, steps and index. Test in Task 4.
4. **Shortcut keys while typing** in the search box or the input dialog's textarea must not step or toggle play. Test in Task 4.
5. **Degenerate graphs** — `n = 1`, `m = 0`, unreachable nodes, self-loops, parallel edges — must trace without errors, show `∞` for unreachable, and lay out inside the canvas. Tests in Task 7.

---

## File structure

```
frontend/src/
  config/constants.ts                      + VISUALIZER
  index.css                                + --viz-* tokens (light + dark)
  App.tsx                                  + 2 routes
  components/shell/navItems.ts             + visualizer item
  pages/visualizer/VisualizerHome.tsx      catalog
  pages/visualizer/VisualizerPage.tsx      viewer page (route param → entry)
  pages/visualizer/Visualizer.module.css
  features/visualizer/
    types.ts            Step, ParseResult, OptionSpec, AlgorithmModule, VisualizerEntry
    rng.ts              mulberry32 (tests + layout)
    registry.ts         VISUALIZERS, findVisualizer, searchVisualizers
    usePlayer.ts
    useLessonLinks.ts
    Viewer.tsx          composes panels + renderer for one loaded module
    panels/CodePanel.tsx VariablesPanel.tsx Narration.tsx PlayerBar.tsx InputDialog.tsx LessonLinks.tsx (+ .module.css)
    renderers/ArrayRenderer.tsx GridRenderer.tsx TableRenderer.tsx GraphRenderer.tsx TreeRenderer.tsx graphLayout.ts (+ .module.css)
    algorithms/binarySearch.ts bfsGrid.ts knapsack.ts dijkstra.ts binaryHeap.ts
    illustrations/index.tsx   one static SVG component per entry
frontend/src/tests/features/visualizer/*.test.ts(x)
frontend/src/tests/pages/Visualizer.test.tsx
frontend/tests/visual/visualizer.spec.ts
```

## Shared types (Task 1 defines; every later task consumes)

```ts
// features/visualizer/types.ts
export type VarValue = string | number | boolean | null | ReadonlyArray<string | number | null>;
export interface Step<V> { line: number[]; narration: string; vars: Readonly<Record<string, VarValue>>; view: V; }
export interface ParseError { line: number; message: string }          // line 0 = whole input
export type ParseResult<I> =
  | { ok: true; value: I }
  | { ok: false; errors: ParseError[]; fix?: { label: string; text: string } };
export interface OptionSpec { key: string; label: string; choices: { value: string; label: string }[]; defaultValue: string }
export type Options = Record<string, string>;
export interface Example { name: string; input: string; options?: Options }
export interface AlgorithmModule<I, V> {
  code: string;                       // C++; Step.line is 1-based into this
  inputFormat: string;                // shown in the dialog
  options: OptionSpec[];
  examples: Example[];                // 2–4, first is the default
  parse(text: string, options: Options): ParseResult<I>;
  trace(input: I): Step<V>[];
  Renderer: React.ComponentType<{ view: V }>;
}
export type VisualizerTrack = 'foundations' | 'intermediate' | 'advanced' | 'data-structures';
export interface VisualizerEntry {
  slug: string; name: string; nameTh: string; tags: string[]; track: VisualizerTrack;
  lessonSlug: string | null; summaryTh: string; howItWorksTh: string; complexity: string;
  Illustration: React.ComponentType;
  load: () => Promise<{ default: AlgorithmModule<unknown, unknown> }>;
}
export const TRACK_LABELS: Record<VisualizerTrack, string>; // 'Foundations', 'Intermediate', 'Advanced', 'Data Structures (CP::)'
export const TRACK_ORDER: VisualizerTrack[];
```

Parsing rules shared by all algorithms (Task 1 adds `splitLines(text): string[]` and `tokens(line): string[]` helpers in `types.ts`' sibling `features/visualizer/parseUtil.ts`): normalize `\r\n` → `\n`, trim trailing whitespace per line, drop trailing blank lines; line numbers in errors are 1-based in the user's text.

---

### Task 1: Engine core — types, config, rng, parse helpers, `usePlayer`

**Files:**
- Create: `features/visualizer/types.ts`, `features/visualizer/parseUtil.ts`, `features/visualizer/rng.ts`, `features/visualizer/usePlayer.ts`
- Modify: `config/constants.ts` (+ `VISUALIZER`)
- Test: `tests/features/visualizer/usePlayer.test.tsx`, `tests/features/visualizer/parseUtil.test.ts`

**Interfaces:**
- Produces: the types above; `splitLines`, `tokens`, `parseIntStrict(token, {min, max}) : number | null`; `mulberry32(seed: number): () => number`;
  `usePlayer(stepCount: number, resetKey: unknown): { index: number; playing: boolean; speed: number; setIndex(i: number): void; next(): void; prev(): void; first(): void; last(): void; toggle(): void; pause(): void; setSpeed(s: number): void }`.

- [ ] **Step 1: Failing tests.** `parseUtil`: `splitLines('3 1\r\n1 2 3  \r\n\r\n')` → `['3 1', '1 2 3']`; `parseIntStrict('12', {min:0,max:20})` → 12, `'1.5'`/`'x'`/`'21'` → null. `usePlayer` (renderHook + fake timers): starts at 0 paused; `next` clamps at `stepCount-1`, `prev` at 0; `toggle` plays and advances every `BASE_STEP_MS / speed` ms; reaching the last step sets `playing=false`; changing `resetKey` resets to index 0 and pauses; `setSpeed(2)` halves the interval; `toggle` at the last step restarts from 0.
- [ ] **Step 2:** `npx jest src/tests/features/visualizer` → FAIL (modules missing).
- [ ] **Step 3:** Implement. `usePlayer` uses one `setTimeout` per tick (cleared on pause/unmount).
- [ ] **Step 4:** Tests PASS; `npx tsc --noEmit -p .` clean.
- [ ] **Step 5:** `git commit -m "feat(visualizer): step player and shared types"`

### Task 2: Panels — code, variables, narration, player bar, input dialog

**Files:**
- Create: `features/visualizer/panels/{CodePanel,VariablesPanel,Narration,PlayerBar,InputDialog}.tsx` + `Panels.module.css`
- Modify: `src/index.css` (+ tokens `--viz-current`, `--viz-visited`, `--viz-frontier`, `--viz-read`, `--viz-wall`, `--viz-result`, `--viz-muted`, both themes; pick from existing palette tones)
- Test: `tests/features/visualizer/panels.test.tsx`

**Interfaces:**
- Consumes: Task 1 types, `VISUALIZER`.
- Produces:
  - `CodePanel({ code: string; lines: number[] })` — highlight.js core with `cpp` (register as `lessonHtml.ts` does), line numbers, `aria-current="true"` + highlight class on each line in `lines`; scrolls the first active line into view (`scrollIntoView({ block: 'nearest' })`, guarded for jsdom).
  - `VariablesPanel({ vars })` — `<dl>`; arrays longer than `VAR_ARRAY_PREVIEW` show the first 16 then `… (+k)`; `null` renders `-`; algorithms that mean infinity pass the string `'∞'`.
  - `Narration({ index, total, text })` — "Step {index+1}/{total}" + text, `aria-live="polite"`.
  - `PlayerBar({ player, total })` — buttons First/Previous/Play-Pause/Next/Last (Phosphor icons, `aria-label`s exactly those words), `<input type="range">` scrubber (`aria-label="Step"`), `SegmentedControl` for `SPEEDS` labelled `0.5×` `1×` `2×` `4×`.
  - `InputDialog({ open, module, text, options, onApply(text, options), onClose })` — uses `components/ui/Dialog` with `wide`; textarea (`aria-label="Input"`), one select per `OptionSpec`, `inputFormat` help, **Apply** runs `module.parse`; errors listed as "Line {n}: {message}" (line 0 → message only); `fix` renders a button with `fix.label` that replaces the textarea text; only a successful parse calls `onApply`.

- [ ] **Step 1: Failing tests:** CodePanel marks exactly lines 3 and 4 for `lines=[3,4]`; VariablesPanel truncates a 20-item array to 16 + `… (+4)`; PlayerBar: clicking Next calls `player.next`, Play button's label flips to Pause when `playing`; InputDialog: invalid text shows "Line 2: …" and does not call `onApply`; `fix` button replaces the text; valid text calls `onApply(text, options)`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement (use a stub module object in the tests).
- [ ] **Step 4:** PASS; tsc clean; `npx jest src/tests/design` still green (tokens + emoji guards).
- [ ] **Step 5:** `git commit -m "feat(visualizer): code, variables, narration, player and input panels"`

### Task 3: Binary search + ArrayRenderer

**Files:**
- Create: `features/visualizer/algorithms/binarySearch.ts`, `features/visualizer/renderers/ArrayRenderer.tsx` (+ css)
- Test: `tests/features/visualizer/binarySearch.test.ts`, `tests/features/visualizer/ArrayRenderer.test.tsx`

**Interfaces:**
- Consumes: Task 1 types/helpers, `mulberry32` (tests).
- Produces: `default: AlgorithmModule<BinarySearchInput, ArrayView>` with
  `BinarySearchInput = { a: number[]; x: number; mode: 'lower_bound' | 'upper_bound' | 'find' }`,
  `ArrayView = { values: number[]; pointers: { name: string; index: number }[]; range: [number, number] | null; highlight: number[]; result: number | null }`
  (`index` may equal `n` — the renderer draws a ghost cell past the end).
  `ArrayRenderer({ view: ArrayView })`.

Semantics: code = the lesson's `firstAtLeast`/`firstGreater` block in `CP-Author/lessons/foundations/04-binary-search/binary-search-array.md` lines 44–100 (half-open `[lo, hi)`), plus for `find` a final `lo < n && a[lo] == x` check line. Option `mode` (default `lower_bound`). Input: line 1 array, line 2 `x`. Limits: `1 ≤ n ≤ 32`, `|a_i|, |x| ≤ 999`. Not non-decreasing → error on line 1 with `fix = { label: 'Sort it for me', text: <sorted line 1 + original line 2> }`. One step per: init, each `mid` computed, each comparison/assignment, final answer. Narration example: `"mid = 3, a[3] = 7 < x = 9 จึงขยับ lo = mid + 1"`.

- [ ] **Step 1: Failing tests:** examples all parse; CRLF version of example 1 parses; `n=33` → error line 1; unsorted → error with `fix`, and `parse(fix.text)` ok; property loop (seed 1, 300 cases, random sorted arrays with duplicates, `x` also outside range): last step's `view.result` equals a reference `lowerBound/upperBound/find (-1 if absent)`; every `step.line` ⊂ `[1, code line count]`; step count < `MAX_STEPS`. Renderer: draws `n` cells and a pointer label `mid` at the given index; ghost cell when a pointer is at `n`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** PASS + tsc.
- [ ] **Step 5:** `git commit -m "feat(visualizer): binary search trace and array renderer"`

### Task 4: Registry, catalog, viewer, routes, nav, lesson links

**Files:**
- Create: `features/visualizer/registry.ts`, `features/visualizer/illustrations/index.tsx` (binary-search illustration now; one per later task), `features/visualizer/useLessonLinks.ts`, `features/visualizer/Viewer.tsx`, `features/visualizer/panels/LessonLinks.tsx`, `pages/visualizer/VisualizerHome.tsx`, `pages/visualizer/VisualizerPage.tsx`, `pages/visualizer/Visualizer.module.css`
- Modify: `App.tsx` (after the `/learn` routes: `/visualizer` and `/visualizer/:algoSlug`, both in `PrivateRoute`), `components/shell/navItems.ts` (`{ key: 'visualizer', label: 'Visualizer', to: '/visualizer', icon: Graph, group: 'practice' }` after `learn`), `tests/components/shell/navItems.test.ts` (expected key lists gain `'visualizer'` after `'learn'`)
- Test: `tests/pages/Visualizer.test.tsx`, `tests/features/visualizer/registry.test.ts`

**Interfaces:**
- Consumes: Tasks 1–3; `learnService.getLesson`, `lessonPath` (`features/learn/paths.ts`), `NotFound` page, `PageHeader`, `Dialog`.
- Produces: `VISUALIZERS: VisualizerEntry[]` (catalog order), `findVisualizer(slug): VisualizerEntry | undefined`, `searchVisualizers(query: string): VisualizerEntry[]` (case-insensitive substring over `name`, `nameTh`, `tags`, `slug`; empty query → all); `useLessonLinks(lessonSlug: string | null): { lesson: { title: string; path: string } | null; problems: LearnLessonProblem[] }` (any error → `{ lesson: null, problems: [] }`).

Behaviour:
- Catalog (§5.2): `PageHeader` "Visualizer" + subtitle "Watch algorithms run step by step."; search input (`aria-label="Search visualizations"`) bound to `?q=` (replace-history); sections in `TRACK_ORDER` with only matching entries, heading `TRACK_LABELS[track]`; empty sections hidden; no matches → "No visualizations match". Card = link to `/visualizer/:slug` with Illustration, `name`, `summaryTh`.
- Viewer (§5.3): unknown slug → `<NotFound />`. Loads the module via `entry.load()`; while loading shows the app's loading state. State `{ text, options }` starts from `examples[0]`; `steps = useMemo(trace(parse(...).value))`; `usePlayer(steps.length, steps)`. Header: back link "Visualizer", name, track label, `LessonLinks` ("Lesson: {title}" link + "Practice ({n})" `ActionMenu` listing available problems by title with `DifficultyBadge`, linking `/problems/:id`; staff see unavailable ones disabled with reason). Examples menu ("Examples") sets text/options from an example; "Edit input" opens `InputDialog`; apply → pause, replace state (player resets via `resetKey`). Below the fold: "How it works" (`howItWorksTh`) + complexity.
- Keyboard on `window`: Space toggle, ArrowLeft/ArrowRight prev/next, Home/End first/last; ignored when `event.target` is an input, textarea, select, contenteditable, or inside `[role="dialog"]`; `preventDefault` only when handled.
- Route change between slugs resets everything: key the `Viewer` by slug (`<Viewer key={entry.slug} … />`).
- Reduced motion: renderers use CSS transitions guarded by `@media (prefers-reduced-motion: no-preference)`.

- [ ] **Step 1: Failing tests** (`Visualizer.test.tsx`, mocking `learnService` like `Learn.test.tsx` does): catalog lists "Binary search" under "Foundations"; typing `ไบนารี` keeps it, `zzz` shows "No visualizations match", and `?q=` is in the URL; viewer `/visualizer/binary-search` shows "Step 1/" and highlighted code; Next → "Step 2/"; ArrowRight on body advances, ArrowRight with focus in the dialog textarea does not; Edit input with invalid text keeps the old step count, valid text resets to "Step 1/"; applying input while playing leaves it paused at step 1; lesson link "Lesson: Binary Search on an Array" appears when `getLesson` resolves and is absent when it rejects (404); `/visualizer/nope` renders NotFound; navigating via a link from `/visualizer/binary-search` to another registered slug resets to step 1 (use a second test-only entry injected with `jest.mock` of the registry, or do this assertion in Task 5 once a second entry exists — move it there if simpler). `registry.test.ts`: slugs unique, every entry has ≥ 2 examples after load and every example parses with its options.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** PASS; `npx jest src/tests/components/shell` PASS; tsc clean.
- [ ] **Step 5:** `git commit -m "feat(visualizer): catalog, viewer page, routes and nav item"`

### Task 5: BFS / flood fill + GridRenderer

**Files:** Create `algorithms/bfsGrid.ts`, `renderers/GridRenderer.tsx` (+ css); add registry entry `bfs-grid` (track `intermediate`, lessonSlug `flood-fill`, tags incl. `bfs`, `flood fill`, `grid`, `ตาราง`) and its illustration. Test `tests/features/visualizer/bfsGrid.test.ts`, `GridRenderer.test.tsx`.

**Interfaces:** `default: AlgorithmModule<GridInput, GridView>`; `GridInput = { grid: string[]; eight: boolean }`; `GridView = { rows: number; cols: number; walls: boolean[][]; dist: (number | null)[][]; state: ('open' | 'wall' | 'frontier' | 'visited' | 'current')[][]; probe: [number, number] | null }`.

Semantics: code = the "ระยะจาก `S` ไปทุกช่อง" template in `CP-Author/lessons/intermediate/05-graphs/flood-fill.md` lines 121–160, with option `neighbours` = `4` (default) / `8` switching `dr`/`dc` to the 8-direction arrays the lesson shows. Grid chars `.`, `#`, `S`; **at least one** `S` (several = multi-source, as the lesson code already does — a deliberate widening of the spec's "one S"). Optional first line `R C` must match the grid (else error on line 1). `1 ≤ R, C ≤ 15`, rows equal length (error names the row's line). Steps: init sources, each pop, each accepted neighbour push (rejected neighbours do not get their own step, keeping 15×15×8 under `MAX_STEPS`), final summary with `reached`/`farthest`. Vars: `q` (as `"(r,c)"` strings), `reached`, `farthest`.

- [ ] **Step 1: Failing tests:** examples parse; input with `R C` header parses, mismatched header → line 1 error; ragged row → error with its line; no `S` → error line 0; property loop (seed 2, 200 random grids ≤ 15×15, both neighbourhoods): final `dist` equals a reference BFS; 15×15 open grid with 8 neighbours stays `< MAX_STEPS`. Renderer: wall cells get the wall class, `dist` numbers rendered. Plus the Review-Focus-3 route-reset test in `Visualizer.test.tsx` if deferred from Task 4.
- [ ] **Step 2–4:** FAIL → implement → PASS + tsc.
- [ ] **Step 5:** `git commit -m "feat(visualizer): BFS / flood fill on a grid"`

### Task 6: 0/1 knapsack + TableRenderer

**Files:** Create `algorithms/knapsack.ts`, `renderers/TableRenderer.tsx` (+ css); registry entry `knapsack` (intermediate, lessonSlug `dp-grids-knapsack`, tags `dp`, `knapsack`, `ไดนามิก`, `เป้`) + illustration. Tests `knapsack.test.ts`, `TableRenderer.test.tsx`.

**Interfaces:** `default: AlgorithmModule<KnapsackInput, TableView>`; `KnapsackInput = { cap: number; w: number[]; v: number[] }` (1-indexed arrays with index 0 unused); `TableView = { rowLabels: string[]; colLabels: string[]; cells: (number | null)[][]; current: [number, number] | null; reads: [number, number][]; chosenRows: number[] }`.

Semantics: code = the 2D trace-back program under "ย้อนหาว่าเลือกชิ้นไหน" in `CP-Author/lessons/intermediate/04-dynamic-programming/dp-grids-knapsack.md` (~lines 210–236). Input `n W` then `n` lines `weight value`; `1 ≤ n ≤ 8`, `1 ≤ W ≤ 20`, `1 ≤ w ≤ 20`, `0 ≤ v ≤ 999`; wrong number of item lines → error. Steps: one per cell (`reads` = `[i-1,c]` and, when `w[i] ≤ c`, `[i-1,c-w[i]]`), then one per trace-back row; row labels `0`, `1 (w=3, v=4)`, …; unfilled cells `null`.

- [ ] **Step 1: Failing tests:** examples parse; limits each rejected with the right line; property loop (seed 3, 200 cases): final `cells[n][cap]` equals brute-force best over subsets and `chosenRows` is a subset achieving it within capacity; `n=8, W=20` under `MAX_STEPS`. Renderer: `current` cell and `reads` cells carry their classes.
- [ ] **Step 2–4:** FAIL → implement → PASS + tsc.
- [ ] **Step 5:** `git commit -m "feat(visualizer): 0/1 knapsack table"`

### Task 7: Dijkstra + graph layout + GraphRenderer

**Files:** Create `algorithms/dijkstra.ts`, `renderers/graphLayout.ts`, `renderers/GraphRenderer.tsx` (+ css); registry entry `dijkstra` (intermediate, lessonSlug `shortest-paths`, tags `shortest path`, `dijkstra`, `กราฟ`, `ระยะทาง`) + illustration. Tests `dijkstra.test.ts`, `graphLayout.test.ts`, `GraphRenderer.test.tsx`.

**Interfaces:**
- `layoutGraph(n: number, edges: [number, number][], seed?: number): { x: number; y: number }[]` — coordinates in `[0.06, 0.94]`, deterministic (uses `mulberry32(seed ?? 1)`), simple force-directed (repulsion between all pairs, springs on edges, fixed iteration count, then normalize to the box).
- `default: AlgorithmModule<DijkstraInput, GraphView>`; `DijkstraInput = { n: number; s: number; directed: boolean; edges: { u: number; v: number; w: number }[] }`; `GraphView = { nodes: { id: number; x: number; y: number; label: string; state: 'idle' | 'frontier' | 'settled' | 'current' }[]; edges: { u: number; v: number; w: number; state: 'idle' | 'active' | 'tree' }[]; directed: boolean }`.

Semantics: code = the lesson template in `CP-Author/lessons/intermediate/06-shortest-paths/shortest-paths.md` lines 56–103 (min-heap of `pair<long long,int>` with `greater<>`, `if (d > dist[u]) continue;`), with the source read as `s` and, for undirected, the `adj[v]` line the lesson's comment describes. Option `graph` = `undirected` (default) / `directed`. Input `n m s` then `m` lines `u v w` (1-indexed); `1 ≤ n ≤ 12`, `0 ≤ m ≤ 30`, `0 ≤ w ≤ 99`; negative `w` → error "Dijkstra ใช้กับน้ำหนักติดลบไม่ได้ (ลอง Bellman–Ford)"; endpoints out of range → error on that line; edge count mismatch → error. Self-loops and parallel edges allowed. Node label = `dist` or `'∞'`. Steps: init, each pop (stale pops get a "skip" step), each relaxation attempt (edge `active`), final with `tree` edges from `parent`. Vars: `dist` (with `'∞'`), `pq` as `"(d,u)"` sorted.

- [ ] **Step 1: Failing tests:** examples parse; each limit/negative/out-of-range rejected with the right line; Review Focus 5 cases (`n=1 m=0`, unreachable node shows `'∞'`, self-loop, parallel edges) trace without throwing; property loop (seed 4, 200 random graphs, both directions): final distances equal a Bellman–Ford reference; `n=12, m=30` under `MAX_STEPS`. Layout: same input twice → identical output; all coordinates within bounds; for `n ≤ 12` no two nodes closer than 0.08. Renderer: arrowheads only when `directed`.
- [ ] **Step 2–4:** FAIL → implement → PASS + tsc.
- [ ] **Step 5:** `git commit -m "feat(visualizer): Dijkstra with an in-house graph layout"`

### Task 8: Binary heap + TreeRenderer

**Files:** Create `algorithms/binaryHeap.ts`, `renderers/TreeRenderer.tsx` (+ css); registry entry `binary-heap` (data-structures, lessonSlug `binary-heap`, tags `heap`, `priority queue`, `pq`, `ฮีป`) + illustration. Tests `binaryHeap.test.ts`, `TreeRenderer.test.tsx`.

**Interfaces:** `default: AlgorithmModule<HeapInput, HeapView>`; `HeapInput = { ops: ({ kind: 'push'; x: number } | { kind: 'pop' })[]; max: boolean }`; `HeapView = { slots: (number | null)[]; size: number; gap: number | null; tmp: number | null; compare: [number, number] | null; op: string }` (`slots` is the backing array; `null` at `gap`).

Semantics: code = `push`/`pop`/`fixUp`/`fixDown` of `CP-Author/header-problems/lib/priority_queue.h` (lines ~41–130; `fixUp` matches `lessons/data-structures/05-heap/binary-heap.md` lines 41–55). **No swaps**: `tmp` holds the moving value, the gap moves one level per step as a parent/child is pulled in, a final step writes `tmp`. Comparisons via `mLess`; option `order` = `max` (default, `std::less`) / `min` (`std::greater`). Input one op per line (`push x` | `pop`); `≤ 40` ops, `|x| ≤ 999`, heap size never above 31; `pop` on empty → error on its line. Narration uses the CP:: lessons' own Thai terms. Renderer draws the tree (levels by index) and the array row in sync, `tmp` in a held box beside the tree, the gap as an empty dashed slot.

- [ ] **Step 1: Failing tests:** examples parse; bad op / empty pop / 32nd element / 41 ops rejected with lines; property loop (seed 5, 200 op sequences, both orders): the sequence of popped values equals a sorted-array reference, and after every completed op `slots[0..size)` satisfies the heap property; no step ever shows the same value in two slots while `gap` is null (i.e. no swap-style duplication outside the gap model). Renderer: gap slot has the gap class in both tree and array; `tmp` box shows its value.
- [ ] **Step 2–4:** FAIL → implement → PASS + tsc.
- [ ] **Step 5:** `git commit -m "feat(visualizer): binary heap with tmp-and-gap sifting"`

### Task 9: Layout polish, visual tests, full validation

**Files:** Modify `pages/visualizer/Visualizer.module.css`, panel css (mobile < 768 px: canvas, narration, player, then collapsible "Code" / "Variables" `<details>`); create `frontend/tests/visual/visualizer.spec.ts`; update existing snapshot baselines.

- [ ] **Step 1:** `visualizer.spec.ts` using `mockStudentApi`, plus a route for `**/api/learn/lessons/shortest-paths` returning a minimal `LearnLessonResponse` (title "Shortest Paths", track `intermediate`, three available problems): screenshots `visualizer-catalog` and `visualizer-dijkstra` (after pressing ArrowRight 6 times), desktop and mobile, with the same `settle` (no horizontal overflow) helper as `student-pages.spec.ts`; one dark-theme catalog shot.
- [ ] **Step 2:** `npm run test:visual:update`, then inspect every changed PNG (existing baselines change only by the new nav item) and the new ones; fix layout issues found (overflow at 375 px, code panel height, canvas scaling).
- [ ] **Step 3:** `npm run test:visual` → PASS.
- [ ] **Step 4:** `npm run validate` → PASS (type-check, lint, test:ci with coverage); `npm run build` → PASS (no inline script).
- [ ] **Step 5:** Run the app (`npm start`, backend proxied or API mocked) and click through all five visualizers in the browser: examples, Edit input, keyboard, a lesson link.
- [ ] **Step 6:** `git commit -m "test(visualizer): visual baselines and mobile layout"`
