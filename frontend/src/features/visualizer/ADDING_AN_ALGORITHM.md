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
transition on `prefers-reduced-motion`, and fit the canvas: in the wide layout the canvas is a size
container, so size the drawing with `100cqw` / `100cqh` (see `GraphRenderer.module.css`).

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
