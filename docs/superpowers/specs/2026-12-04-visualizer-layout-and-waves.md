# Visualizer: layout rework and the remaining algorithms

Status: requested by the owner 2026-12-04 after PR #62 (the MVP) merged.
It extends `2026-12-03-algorithm-visualizer-design.md`, whose goals,
anti-goals, constraints and engine contract still bind. The most important
anti-goal stays: a visualization must never disagree with the lesson's code.

## Owner feedback (2026-12-04)

The MVP is fine overall. Three things to fix:

1. **Layout.** The viewer uses a narrow column inside a wide screen. Widen
   the container.
2. **Code.** The code is hard to read. The code panel is narrow, so long
   lines scroll sideways. Make it readable.
3. **Variables.** Show variables as graphics, not text dumps, so they are
   easy to read.

Then add visualizations for every remaining data structure and algorithm in
the lessons, using subagents in parallel.

## Phase 1: layout and shared infrastructure

### Width

The visualizer pages (catalog and viewer) use the full width of the content
area, with no reading-width cap. A cap still applies to the "How it works"
prose (about 75ch).

### Viewer layout on wide screens (≥ 1200px)

- Two columns:
  - **Left:** the canvas, with the narration and the player bar below it.
  - **Right:** the code panel, then the variables.
- The code column is wide enough for the lesson code without horizontal
  scrolling at 1440px. Lines over about 80 columns may still scroll.
- The code panel fills the viewport height that is left, instead of a fixed
  short box.
- The code font size is at least 14px, with line height about 1.6.
- The highlighted lines get a clear left bar and a background tint.

### Viewer layout on medium screens (768–1199px)

Stack the canvas full width on top. Put code and variables side by side
under it, or stacked if they don't fit.

### Viewer layout on phones (< 768px)

Keep the current order: canvas, narration, player, then folded Code and
Variables.

### Variables as graphics

`VarValue` grows into a small set of shapes. Plain values stay valid, so
older modules keep working.

```ts
type Scalar = string | number | boolean | null;
type VarValue =
  | Scalar
  | ReadonlyArray<Scalar>                                    // shown as indexed cells
  | { kind: 'array'; items: ReadonlyArray<Scalar>; highlight?: number[]; marks?: Record<string, number> } // marks: pointer labels such as lo/hi/i → index
  | { kind: 'queue' | 'stack' | 'deque'; items: ReadonlyArray<Scalar> } // front/top is labelled
  | { kind: 'pairs'; items: ReadonlyArray<readonly [Scalar, Scalar]> }  // e.g. a priority queue of (d, u)
  | { kind: 'matrix'; rows: ReadonlyArray<ReadonlyArray<Scalar>>; highlight?: [number, number][] };
```

The panel draws each shape as follows:

- **Scalars** are readouts: the name as a small label over the value, with
  no box (an outlined chip read as a button next to the player's controls).
  A value that changed since the previous step is visibly marked.
- **Arrays** are a row of cells with small index labels. Highlighted cells
  are tinted, and marks become pointer labels above the cells.
- **Queue, stack and deque** are cells with a "front" or "top" label.
- **Pairs** are cells holding "(a, b)".
- **Matrices** are a small grid.

General rules:

- Long arrays show the first `VISUALIZER.VAR_ARRAY_PREVIEW` cells and then
  "+k more".
- Anything that changed since the previous step is marked. Colour is never
  the only cue.
- `null` shows as a dash, and ∞ shows as ∞.
- Use the `--viz-*` tokens only, and make sure the dark theme works.

Update the five MVP modules wherever a shape reads better. Examples:

- Dijkstra's `dist` uses an array that highlights the updated `v`, and `pq`
  uses pairs.
- BFS's `q` uses a queue.
- Binary search's array uses lo/mid/hi marks if it shows the array.

### Parallel-friendly registry

So that later waves never edit the same file:

- `registry.ts` keeps `VISUALIZERS` but builds it from one file per wave:
  `registry/mvp.ts`, `registry/foundations.ts`, `registry/graphs.ts`,
  `registry/intermediate.ts`, `registry/strings.ts`, `registry/advanced.ts`,
  `registry/advanced-trees.ts` and `registry/data-structures.ts`.
- Each wave file exports `entries: VisualizerEntry[]`. All wave files except
  `mvp.ts` start as empty arrays.
- Illustrations get the same split: `illustrations/<wave>.tsx`.
- Track ordering inside the catalog comes from an explicit `order` number on
  each entry, or from the registry order.
- A test guards that slugs are unique across all wave files.
- `features/visualizer/ADDING_AN_ALGORITHM.md` is a one-page guide for wave
  builders. It covers the module contract, copying code verbatim from
  CP-Author, finding lines with `lineFinder`, the `VarValue` shapes, the
  `MAX_STEPS` and input limits, the property tests against a reference, the
  bounds tests, the illustration rules (`--viz-*` tokens, no emoji or
  gradients), narration in casual Thai using the lesson's own terms, and
  `codeFor` for options.

## Phase 2: the waves (one subagent each, in parallel)

Every algorithm copies its C++ from the CP-Author lesson named here (or that
lesson's library header). If a lesson has no code worth stepping through
(the topic is prose only), the wave skips it and says why. `lessonSlug` is
the lesson's Learn slug (`lessons[].slug` in its `module.json`), which is not always the file's base name.

| Wave | Registry file | Algorithms (lesson slug) |
|---|---|---|
| W1 foundations-a | foundations.ts | sorting as the lesson teaches it (containers-sorting), two pointers (two-pointers), sliding window (sliding-window), binary search on the answer (binary-search-answer) |
| W2 foundations-b | foundations.ts (separate section; see note) | recursion tree (recursion), binary exponentiation (binary-exponentiation), bitmask subset enumeration (bitmasks), set/map/priority_queue behaviour if the lesson has steppable code (set-map-pq) |
| W3 graphs | graphs.ts | BFS and DFS on a graph (graphs-bfs-dfs), Bellman–Ford and Floyd–Warshall (shortest-paths), tree DFS: depth/subtree size/parent (tree-basics), LCA by binary lifting (lca) |
| W4 intermediate-a | intermediate.ts | greedy as taught (greedy), merge sort (divide-and-conquer), backtracking / BFS over states (state-space-search), 1D DP (dp-basics) |
| W5 intermediate-b | strings.ts | monotonic stack and monotonic queue (monotonic-stack-queue), sweep line (sweep-line), KMP prefix function, Z-function and rolling hash (string-algorithms) |
| W6 advanced-a | advanced.ts | Kruskal + DSU and Prim (mst), matrix exponentiation (matrix-exponentiation) |
| W7 advanced-b | advanced-trees.ts | Fenwick tree (fenwick-tree), segment tree (segment-tree), lazy propagation (lazy-propagation) |
| W8 data-structures | data-structures.ts | pair ordering / sort with operator< (operator-overloading), dynamic array growth (dynamic-array), insert/erase shifting (shifting-elements), array stack (array-stack), ring-buffer queue (ring-buffer), heap operations beyond push/pop if the lesson has them (heap-operations) |

Note: W1 and W2 both belong to Foundations. To keep files separate, W2 uses
`registry/foundations-b.ts` and `illustrations/foundations-b.tsx`.

### Rules for every wave

- Work in your own worktree and branch, and touch only your own files:
  - your algorithm modules;
  - any new renderers, named per family;
  - your registry and illustration files;
  - your tests.
- Never edit shared engine files: types, panels, Viewer, existing renderers.
  If you need a shared change, report it as a request instead.
- A new renderer reuses existing ones where they fit: Array, Grid, Table,
  Graph or Tree. A new family (recursion tree, DSU forest, segment tree,
  string with pattern, number line or intervals) gets its own renderer file.
  It is bounds-tested at the wave's input limit, uses `data-state` as a
  non-colour cue, and gates transitions on reduced motion.
- Each algorithm needs:
  - at least 2 examples that parse;
  - property tests against an independent reference;
  - tests that the highlighted lines contain the statement each step
    depicts;
  - parse rules matching the MVP (CRLF, trailing blanks, errors naming
    1-based lines);
  - input limits that keep the trace under `MAX_STEPS` and the drawing
    readable.
- Narration is casual Thai using the lesson's own terms. UI chrome is in
  English.
- Commits have the owner as the only author: no Co-Authored-By lines and no
  Claude attribution. Never push.

## Integration

The controller merges the wave branches into the integration branch, then:

- adds or updates the visual baselines;
- runs `npm run validate`, `npm run build` and `npm run test:visual`;
- clicks through every new visualizer;
- gets a whole-branch review;
- opens one PR.

## Phase 3: drawings that fill the canvas, and motion (owner feedback 2026-12-04, second round)

Owner, after viewing the branch: the drawing is small next to its canvas box (two pointers: five 40px cells in a ~1000×830 canvas); make it size itself to the screen; add smooth movement animation that reads well; centre the variable chips (the value sits high in its box).

### Goals
- **Fill.** At every viewport, a drawing uses the canvas: at the default example, its bounding box covers at least about 60% of the canvas width or 60% of its height (whichever binds first), without scrolling. Growth is capped so a tiny input does not become cartoonish: no drawing scales beyond 2.25× its phone size, and text stays between 11px and about 28px rendered. Large inputs keep today's behaviour (shrink to the 11px floor, then scroll inside the canvas).
- **Motion.** Between two consecutive steps (Next, Prev, Play), things that move, move: pointers and markers slide between cells, elements that swap or shift travel to their new place, items entering a queue/stack/heap/tree fade and grow in, values that change pulse once. Jumps (slider, First, Last, Examples, new input) and `prefers-reduced-motion: reduce` switch motion off: the new step simply appears. Duration follows the player speed: `min(320ms, 0.45 × BASE_STEP_MS / speed)`, eased (`cubic-bezier(0.2, 0, 0, 1)`). Motion never changes what a step shows: the final frame of a step is identical with or without motion, so screenshots and tests are unaffected.
- **Variable chips.** Name and value are vertically centred in the chip.

### Shared engine (one implementer, before the waves)
- `features/visualizer/motion/`:
  - `CanvasSize` context. The Viewer measures the canvas content box (ResizeObserver) and provides `{ width, height, scale }`, where `scale = clamp(1, min(width / 520, height / 360), 2.25)` in medium and wide layouts and `clamp(1, width / 360, 1.25)` on phones (the canvas height follows content there). It also sets `--viz-scale` on the canvas, so CSS renderers can write `calc(2.5rem * var(--viz-scale, 1))`.
  - `FitSvg`, for SVG renderers: it takes the drawing's viewBox, the canvas size and an optional `maxScale`, and sizes the `<svg>` to the largest box that fits, using `preserveAspectRatio="xMidYMid meet"`. Below its readable minimum it keeps the minimum and lets the canvas scroll, as today.
  - `MotionLayer`, wrapped by the Viewer around every renderer. It is a FLIP animator over descendants carrying `data-motion-key` (unique per drawing). After each commit it compares each key's box, relative to the layer, with the box recorded at the previous commit, and plays a Web Animations API translate (plus scale when the size changed) from old to new. New keys get a fade and scale in from 0.85; keys carrying `data-motion-value` whose value changed get one pulse. The Viewer tells it whether the step change was a single step and the current duration. Pure attributes: a renderer adopts motion by putting stable keys on what moves, with no animation code of its own.
- Chip centring in `panels/Panels.module.css`.
- Adopt in the shared renderers (`ArrayRenderer`, `GridRenderer`, `TableRenderer`, `GraphRenderer`, `TreeRenderer`) and in `foundations/PointerRowRenderer` (the owner's example), as the pattern for the waves.
- Document the pattern in `ADDING_AN_ALGORITHM.md` under "Size and motion".

### Adoption waves (after the engine, in parallel, one per group of renderer folders)
Each wave owns its renderer folders. For every renderer it uses `--viz-scale` / `FitSvg` so the default example fills the canvas per the goal above, and adds `data-motion-key` / `data-motion-value` to what moves or changes. Each wave adds a Playwright check of its entries at 1440×900 and 1280×800: the drawing fills the canvas, text is at least 11px, and there is no page side scroll. It also checks that motion runs on Next and not on Last. The trace, steps and shown code are untouched (the anti-goal still binds).

### Owner round 3 (2026-12-05): variables next to the input buttons
Owner, with a screenshot of the wide layout: the variable chips sat level with Examples and Edit input and looked like more buttons to press; lay it out so it reads well and is easy to use.
- **Variables** sit in a box of their own (as the code does), and scalars are name-over-value readouts with no outline. A changed value gets a dot by its name, a bold value and a bar under it, as a changed cell does.
- **Player controls** lay out by the bar's own width instead of wrapping wherever there was room: transport and scrubber on the first row, then speed on the left and Examples / Edit input on the right; one row (with a divider before the input buttons) when the bar is at least 50rem wide. Edit input matches the Examples trigger in height and text size and never wraps.

### Owner round 4 (2026-12-05): text size balance
Owner, with screenshots (state-space search, binary search on the answer, fractional knapsack): in some visualizations the text is far too large; balance the graphic, the text in it and the explanatory text around it; try it with Playwright.
- Survey (Playwright, all 74 entries at 1440/1280/390): every renderer scaled all its text by the drawing's fit, so captions, legends and readouts reached 26-28px, as large as the values in the cells.
- **Text roles** (`data-viz-text`, `motion/text.ts`, rules in `MotionLayer.module.css`): `value` (inside a shape) grows with the drawing to 26px; `label` (index, pointer, axis, weight, readout) grows to 16px and never past the values; `note` (caption, legend) is 13px at every size. The drawing's fit is bounded by its values only.
- **Guard** (catalog spec): every canvas text has a role; each role stays in its band; on desktop the largest value is at least 14px unless listed with a reason.
- Adopted by the shared renderers, then by four waves over the renderer folders.

### Owner round 5 (2026-12-05): resizable code column
Owner, with a screenshot (binary exponentiation, wide layout): let the reader change the widths of the visualization and the code; the code is a little too wide.
- **Splitter** (`CodeSplitter.tsx`, wide layout only): a handle between the stage and the code column (the layout's middle column, 16px). Drag it, or focus it and use the arrows (Left widens the code, Right narrows it, 32px a press; Home and End go to the bounds). The code column stays between 288px and what leaves the stage 26rem; a CSS clamp keeps that bound when the viewer later gets narrower. Double-click or Enter makes the column fit the code again.
- The chosen width is kept in `localStorage` (`oj.visualizer.codeWidth`) for every entry; until one is chosen the column fits the code as before (up to 48rem).
- Playwright: `visualizer.spec.ts` drags it at 1440, checks the code and canvas widths, the reload, the keys, the stage bound and the reset.

## Owner round 6 (2026-12-05): a tick on every step

The owner asked for a ticking sound on each step. Every change of the shown step within one trace plays a short synthesized tick (Web Audio, no audio file; `features/visualizer/stepSound.ts`): 2000 Hz forward, 1500 Hz back, 45 ms, a pitch drop as it fades. A new trace is silent, and a slider drag ticks at most once every 40 ms. The sound is on by default; a speaker toggle after the speed control (`aria-pressed`, "Step sound") turns it off, and "off" is kept in localStorage (`oj.visualizer.sound`). Values live in `VISUALIZER.SOUND_KEY` / `TICK_*`.
