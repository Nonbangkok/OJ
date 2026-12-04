# Adding an algorithm to the Visualizer

One page for wave builders. The specs that bind: `docs/superpowers/specs/2026-12-03-algorithm-visualizer-design.md`
and `docs/superpowers/specs/2026-12-04-visualizer-layout-and-waves.md`. The rule above all others: **the
visualization never disagrees with the lesson's code.**

## Files you touch (and only these)

| What | Where |
|---|---|
| The algorithm module | `algorithms/<camelName>.ts` (default export) |
| Its registry entry | `registry/<your-wave>.ts`, in `entries` |
| Its card illustration | `illustrations/<your-wave>.tsx` |
| A new renderer family, if no existing one fits | `renderers/<Family>Renderer.tsx` + `.module.css` |
| Tests | `src/tests/features/visualizer/<camelName>.test.ts` (+ `<Family>Renderer.test.tsx`) |

Do not edit `types.ts`, `varShapes.ts`, `panels/*`, `Viewer.*`, `registry.ts` or an existing renderer. If you
need a shared change, write it up as a request in your report. `registry.ts` already imports every wave file.

## The module contract (`types.ts`)

```ts
const myAlgo: AlgorithmModule<MyInput, MyView> = {
  code,              // the lesson's C++ (below); Step.line is 1-based into it
  codeFor,           // optional: per-option variant, SAME line count as `code`
  inputFormat,       // English help text shown in Edit input
  options,           // dropdowns in Edit input (OptionSpec[]), may be []
  examples,          // 2-4; the first is the default; each must parse
  parse,             // (text, options) => { ok: true, value } | { ok: false, errors: [{ line, message }], fix? }
  trace,             // pure: (value) => Step<MyView>[]; every step an immutable snapshot
  Renderer,          // ({ view }) => drawing of one step
};
export default myAlgo;
```

A `Step` is `{ line: number[]; narration: string; vars: Record<string, VarValue>; view }`. Copy arrays into
each step (`[...row]`): steps are never mutated after they are pushed.

## Code: copy it, don't write it

- Copy the C++ **verbatim** from the CP-Author lesson (the `file` that `lessons[]` names in `CP-Author/lessons/<track>/<NN-module>/module.json`, for the entry whose `slug` is your `lessonSlug`)
  or the header it uses, in a `String.raw` template. Say where it came from in a comment above it, and list
  every change (renamed input, an added line for an option). Keep names, ordering and comments as the lesson
  has them: the lit line must match what the student read.
- Find lines with `lineFinder(code, 'name')` from `codeLines.ts`, never by number:
  `const at = lineFinder(code, 'dijkstra'); const relax = at('if (dist[u] + w < dist[v])', loopLine);`.
  A needle the code lacks throws at import, so a lesson edit fails loudly instead of lighting the wrong line.
- `codeFor(options)` returns a variant for an option (min-heap vs max-heap, directed vs undirected). Variants may differ in line
  count, as long as the trace looks its lines up in the variant it shows (`lineFinder` on that variant, as
  `set-map-pq` does). If a variant keeps the line count, `Step.line` can be shared.

## Variables (`VarValue`, built with `varShapes.ts`)

```ts
type Scalar = string | number | boolean | null;
type VarValue =
  | Scalar                                            // a chip; null shows "-", Infinity shows "∞"
  | ReadonlyArray<Scalar>                             // indexed cells
  | { kind: 'array'; items; highlight?; marks? }      // arrayVar(items, { highlight: [i], marks: { lo, hi } })
  | { kind: 'queue' | 'stack' | 'deque'; items }      // queueVar / stackVar (bottom first) / dequeVar
  | { kind: 'pairs'; items: [a, b][] }                // pairsVar: e.g. a priority queue of (d, u)
  | { kind: 'matrix'; rows; highlight?: [r, c][] };   // matrixVar(rows, [[r, c]])
```

Pick the shape that matches the C++ object: a `queue` is `queueVar`, a pq of pairs is `pairsVar` (list it in pop
order), an array with pointers is `arrayVar` with `marks` (a mark may point one past the end, e.g. `hi = n`).
`arrayVar` drops marks that are `null`/`undefined`, so pass `{ mid: maybeNull }` freely. The panel marks what
changed since the previous step on its own; do not add "changed" flags. Report the variables the code has at
that line, named as the code names them. Do not repeat what the canvas already draws unless it reads better.

## Limits

- `VISUALIZER.MAX_STEPS` (5,000) is a hard cap. `parse` must reject any input whose trace could exceed it, so
  pick input limits (n, values, ops) from the **worst case** at those limits, and test that case.
- Limits also keep the drawing readable on a ~26rem-wide canvas (the wide layout's minimum): think 12 graph
  nodes, 15 x 15 grid cells, 32 array cells.
- Parse rules, as in the MVP: CRLF and trailing blanks accepted (`splitLines`), integers through
  `parseIntStrict`, errors name the 1-based input line (`0` = the whole input), errors sorted with `byLine`,
  and an invalid input never replaces the current trace.
- Error messages never name their own line: the input dialog already shows each one as `Line N: <message>`, so write
  `Must hold n and q: ...`, `Found 3 values but n = 5.` or `Expected 2 lines, found 1.`, never `Line 2 must ...`. An
  error about the whole input (`line: 0`, shown without a prefix, e.g. an empty input) says what to enter instead:
  `Enter n on the first line, an integer from 1 to 12.` A catalog test (`parseMessages.test.ts`) enforces this.

## Tests (each algorithm)

1. Every example parses (the registry test also checks this) and each limit violation is rejected on its line.
2. **Property test against an independent reference**: a fixed-seed loop (`mulberry32` from `rng.ts`) over
   random small inputs, comparing the final state with a simple, separately written implementation.
3. **Lines match statements**: for each step kind, the lit lines contain the statement the step depicts
   (search the code text, e.g. `expect(text).toContain('dist[v] = dist[u] + w;')`).
4. **Bounds**: the trace at the input limits stays under `MAX_STEPS`; a new renderer draws its largest
   allowed view inside its box.

## Renderers

Reuse Array, Grid, Table, Graph or Tree when they fit. A new family (recursion tree, DSU forest, segment tree,
string with pattern, number line, intervals) gets its own file. It must: carry state in `data-state` (or a
class) as a non-colour cue (outline width, dashes, a label), colour only through `--viz-*` tokens, gate any
transition on `prefers-reduced-motion`, and size itself to the canvas as below.

## Size and motion (`motion/`)

The Viewer measures the canvas and wraps every renderer in a `MotionLayer`. A renderer needs no animation code:
it sizes itself from the canvas and puts attributes on what moves. Copy `PointerRowRenderer` (HTML) or
`GraphRenderer` / `TreeRenderer` (SVG).

**Fill.** At the default example the drawing covers at least ~60% of the canvas width or height, with no page
side scroll, at 1440 x 900, 1280 x 800 and 390 x 844. Rendered text stays between 11px and ~28px; nothing grows
past 2.25x (1.25x on a phone). A large input shrinks to the 11px floor, then the canvas scrolls.

| Tool | Use it for |
|---|---|
| `useCanvasSize()` | `{ width, height, scale, phone }`: the canvas content box in CSS px. `phone`: the height follows the drawing, so only the width binds. Outside a Viewer (renderer tests) it is unmeasured (`width` 0) and every fit is 1. |
| `var(--viz-scale, 1)` | Set on the canvas: `clamp(1, min(w / 520, h / 360), 2.25)`, on phones `clamp(1, w / 360, 1.25)`. Enough for a small CSS drawing: `width: calc(2.5rem * var(--viz-scale, 1))`. It does not know your drawing's size, so it rarely reaches the fill goal on a wide, short canvas. |
| `useFitScale(naturalW, naturalH, { min, max, insetX, insetY, axis })` | The scale that makes a drawing of that natural size (CSS px at scale 1) the largest that fits. Set it on your root as `--viz-fit` and write every size as `calc(2.75rem * var(--viz-fit, 1))`. Compute the natural size from what is constant for the whole trace (n, rows x cols, the labels), never from the step, or the drawing would change size between steps; reserve room for things that come and go (a ghost cell, a "not found" line). `insetX` / `insetY` are the px you leave free (unscaled padding). `axis: 'width'` for a part of a taller drawing. |
| `textScaleBounds(smallestPx, largestPx)` | `{ min, max }` that keep your smallest font at 11px or more and your largest at 28px or less. Pass it as the bounds. Text that must not shrink: use `max(1, fit)` for it (`--viz-fit-text` in PointerRowRenderer). |
| `<FitSvg viewWidth viewHeight fit={{ ...textScaleBounds(14, 15), insetX, insetY }}>` | An `<svg>` with that viewBox at the largest size that fits (`preserveAspectRatio="xMidYMid meet"`); below `fit.min` it keeps the minimum and the canvas scrolls. Replaces `width: 100%` / `max-height: 100cqh` CSS. |

**Motion.** Between two consecutive steps (Next, Prev, Play) the layer compares every keyed element's box with the
previous step's: what moved slides from its old box (a size change stretches with it), new keys fade and grow in,
and a key whose value changed pulses once. Jumps (slider, First, Last, Examples, new input), a resize and
`prefers-reduced-motion` show the step as is. Duration: `min(320ms, 0.45 x BASE_STEP_MS / speed)`. Animations use
the Web Animations API with no fill, so the final frame of a step is identical with or without motion.

| Attribute | Meaning |
|---|---|
| `data-motion-key="ptr-i"` | The identity of something across steps. Key what moves (a pointer label, a marker, a value that travels) and what should pulse. The same key in the next step, wherever it is in the DOM, is the same thing: a pointer rendered under another cell slides there. |
| `data-motion-value={String(v)}` | On a keyed element: when it changes and the element stayed in place, it pulses once (a distance, a filled cell, a node's state). |
| `data-motion-scope={id}` | On a container: prefixes the keys inside it, so two parts of a drawing (two rows, a var block) can use the same key names. `useId()` is fine: it is stable from step to step. |

Rules (the layer warns once in the console in dev when one is broken):

- Keys are unique within a drawing (use a scope for repeated parts).
- Keyed elements never nest: key the leaves (a `<g>` around a circle and its id, the label beside it), not their parent.
- On SVG, key an element without a `transform` attribute (wrap it in a `<g>`): the motion uses the CSS transform.
- Choose keys for the meaning you want: by position (`cell-3`, a cell that stays and pulses when written) or by
  identity (`v-7#0`, the first value 7, which travels when the value moves to another slot, as in a heap sift).
- Keep `data-state` and colour changes as CSS transitions gated on reduced motion; the layer only moves and pulses.
- Do not key text that changes every step without moving (a readout): it would pulse on every step.

## Registry entry and illustration

```ts
{ slug: 'two-pointers', name: 'Two pointers', nameTh: '...', tags: ['two pointers', 'สองพอยน์เตอร์', ...],
  track: 'foundations', order: 510, lessonSlug: 'two-pointers', summaryTh: '...', howItWorksTh: '...',
  complexity: 'O(n)', Illustration: TwoPointersIllustration, load: () => import('../algorithms/twoPointers') }
```

- `slug` is lowercase-kebab and unique across every wave file (a test checks). `lessonSlug` is the lesson's Learn slug, the
  `lessons[].slug` in its `module.json` (the `/learn/lessons/:slug` route). It is often the file's base name, but not
  always (`stl-containers-sorting` is in `containers-sorting.md`), and a wrong slug silently drops the lesson link.
- `order` = module number x 100 + the lesson's position in its `module.json` x 10 (+ 0-9 for several
  entries of one lesson), from the CP-Author folder: `foundations/05-techniques` second lesson -> 520.
- The illustration is a static SVG (`viewBox="0 0 200 96"`, `aria-hidden`, `focusable="false"`), drawn with
  `currentColor` and `--viz-*` tokens so both themes work. **No emoji (U+2600-27BF included), no gradients,
  no raw hex colours, fonts only through tokens.**

## Words

Narration and `summaryTh` / `howItWorksTh` are casual Thai using the **lesson's own terms** (read the lesson:
the graph lessons and the CP:: lessons name things differently). UI chrome (`name`, `inputFormat`, option
labels, error messages) is English. Code and variables keep their C++ names.

## Before you report

`npm run validate` and `npm run build` pass; click through your viewer at 1440 and 390 wide in both themes.
