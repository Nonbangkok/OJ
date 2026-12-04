import type { Options, OptionSpec, ParseError, ParseResult } from '../../types';
import { byLine, lineCountError, parseIntStrict, splitLines, tokens } from '../../parseUtil';
import type { GraphView } from '../../renderers/GraphRenderer';
import { LAYOUT_HI, LAYOUT_LO, layoutGraph } from '../../renderers/graphLayout';

/** Input of the lesson's unweighted graph templates: "n m s", then m lines "u v". */
export interface GraphInput {
  n: number;
  s: number;
  directed: boolean;
  edges: { u: number; v: number }[];
}

export const GRAPH_LIMITS = {
  n: { min: 1, max: 12 },
  m: { min: 0, max: 30 },
};

export const GRAPH_INPUT_FORMAT =
  'First line "n m s" (1 to 12 nodes, 0 to 30 edges, start node s), then m lines "u v" (nodes are 1-indexed). Self-loops and parallel edges are allowed.';

export const GRAPH_OPTIONS: OptionSpec[] = [
  {
    key: 'graph',
    label: 'Graph',
    choices: [
      { value: 'undirected', label: 'Undirected' },
      { value: 'directed', label: 'Directed' },
    ],
    defaultValue: 'undirected',
  },
];

/** The lesson's undirected line, in all three templates; the directed variant keeps a comment so line numbers hold. */
export const BACK_EDGE_LINE = 'adj[v].push_back(u);';
const BACK_EDGE_COMMENT = '// (กราฟทางเดียว จึงไม่มี adj[v].push_back)';
export const withDirection = (code: string, directed: boolean): string =>
  directed ? code.replace(BACK_EDGE_LINE, BACK_EDGE_COMMENT) : code;

export function parseGraph(text: string, options: Options): ParseResult<GraphInput> {
  const directed = options.graph === 'directed';
  const lines = splitLines(text);
  if (lines.length === 0) {
    return { ok: false, errors: [{ line: 1, message: 'Enter "n m s" on the first line, then m lines of "u v".' }] };
  }
  const errors: ParseError[] = [];
  const head = tokens(lines[0]);
  let n: number | null = null;
  let m: number | null = null;
  let s: number | null = null;
  if (head.length !== 3) {
    errors.push({ line: 1, message: 'The first line must be "n m s" (three integers).' });
  } else {
    n = parseIntStrict(head[0], GRAPH_LIMITS.n);
    m = parseIntStrict(head[1], GRAPH_LIMITS.m);
    if (n === null) errors.push({ line: 1, message: `n must be an integer between ${GRAPH_LIMITS.n.min} and ${GRAPH_LIMITS.n.max}.` });
    if (m === null) errors.push({ line: 1, message: `m must be an integer between ${GRAPH_LIMITS.m.min} and ${GRAPH_LIMITS.m.max}.` });
    if (n !== null) {
      s = parseIntStrict(head[2], { min: 1, max: n });
      if (s === null) errors.push({ line: 1, message: `The start node s must be an integer between 1 and n (${n}).` });
    } else if (parseIntStrict(head[2], { min: 1, max: GRAPH_LIMITS.n.max }) === null) {
      errors.push({ line: 1, message: 'The start node s must be an integer node number.' });
    }
  }

  const edges: GraphInput['edges'] = [];
  const rows = lines.slice(1);
  const countError = m === null ? null : lineCountError(m, rows.length, 'edge');
  if (countError) errors.push(countError);
  rows.forEach((row, i) => {
    const t = tokens(row);
    const lineNo = i + 2;
    if (t.length !== 2) {
      errors.push({ line: lineNo, message: 'An edge line must be "u v" (two integers).' });
      return;
    }
    const limit = { min: 1, max: n ?? GRAPH_LIMITS.n.max };
    const u = parseIntStrict(t[0], limit);
    const v = parseIntStrict(t[1], limit);
    const before = errors.length;
    if (u === null) errors.push({ line: lineNo, message: `The first endpoint must be a node from 1 to ${limit.max}.` });
    if (v === null) errors.push({ line: lineNo, message: `The second endpoint must be a node from 1 to ${limit.max}.` });
    if (errors.length === before && u !== null && v !== null) edges.push({ u, v });
  });

  if (errors.length > 0 || n === null || s === null) return { ok: false, errors: byLine(errors) };
  return { ok: true, value: { n, s, directed, edges } };
}

export interface AdjEntry {
  to: number;
  /** Index into `edges`, so a step can light the right (possibly parallel) edge. */
  edge: number;
}

/** adj in the order the lesson's reading loop builds it: edge by edge, `adj[u]` before `adj[v]`. */
export function buildAdj({ n, directed, edges }: GraphInput): AdjEntry[][] {
  const adj: AdjEntry[][] = Array.from({ length: n + 1 }, () => []);
  edges.forEach((e, i) => {
    adj[e.u].push({ to: e.v, edge: i });
    if (!directed) adj[e.v].push({ to: e.u, edge: i });
  });
  return adj;
}

const SMALL_COLS = 3;
const SMALL_ROW_WEIGHT = 1.6;

/**
 * One force layout per connected component, stacked in horizontal bands (height proportional to size + 1; isolates and pairs share a grid), so two
 * pieces never drift to opposite corners with each squashed into a fraction of the canvas. A connected graph is laid out whole.
 */
export function layoutOf(input: GraphInput): { x: number; y: number }[] {
  const { n } = input;
  const owner = Array<number>(n).fill(-1);
  const comps: number[][] = [];
  const nbr: number[][] = Array.from({ length: n }, () => []);
  for (const e of input.edges) {
    nbr[e.u - 1].push(e.v - 1);
    nbr[e.v - 1].push(e.u - 1);
  }
  for (let s = 0; s < n; s++) {
    if (owner[s] !== -1) continue;
    const members = [s];
    owner[s] = comps.length;
    for (let i = 0; i < members.length; i++) {
      for (const w of nbr[members[i]]) {
        if (owner[w] === -1) {
          owner[w] = comps.length;
          members.push(w);
        }
      }
    }
    comps.push(members.sort((a, b) => a - b));
  }
  if (comps.length <= 1) return layoutGraph(n, input.edges.map((e) => [e.u - 1, e.v - 1] as [number, number]));
  const norm = (t: number) => LAYOUT_LO + t * (LAYOUT_HI - LAYOUT_LO);
  const pos = Array.from({ length: n }, () => ({ x: 0.5, y: 0.5 }));
  // Components of 3+ nodes get a band each; isolates and pairs share a grid (SMALL_COLS wide) so they never crowd into a thin band.
  const big = comps.filter((c) => c.length >= 3).sort((a, b) => b.length - a.length || a[0] - b[0]);
  const small = comps.filter((c) => c.length < 3).sort((a, b) => a[0] - b[0]);
  const smallRows = Math.ceil(small.length / SMALL_COLS);
  const smallWeight = smallRows * SMALL_ROW_WEIGHT;
  const total = big.reduce((acc, c) => acc + c.length + 1, 0) + smallWeight;
  let top = 0;
  for (const members of big) {
    const band = (members.length + 1) / total;
    const local = new Map(members.map((v, i) => [v, i] as const));
    const inner = layoutGraph(
      members.length,
      input.edges
        .filter((e) => local.has(e.u - 1))
        .map((e) => [local.get(e.u - 1) as number, local.get(e.v - 1) as number] as [number, number]),
    );
    members.forEach((v, i) => {
      pos[v] = { x: inner[i].x, y: norm(top + inner[i].y * band) };
    });
    top += band;
  }
  if (small.length > 0) {
    const band = smallWeight / total;
    const cols = Math.min(SMALL_COLS, small.length);
    const cellW = 1 / cols;
    small.forEach((members, k) => {
      const row = Math.floor(k / SMALL_COLS);
      const col = k % SMALL_COLS;
      const cx = (col + 0.5) * cellW;
      const cy = top + ((row + 0.5) / smallRows) * band;
      const spread = Math.min(0.09, cellW / 4);
      members.forEach((v, i) => {
        pos[v] = { x: norm(cx + (members.length === 2 ? (i === 0 ? -spread : spread) : 0)), y: norm(cy) };
      });
    });
  }
  return pos;
}

type NodeState = GraphView['nodes'][number]['state'];
type EdgeState = GraphView['edges'][number]['state'];

/**
 * GraphRenderer always draws a weight on every edge, so an unweighted graph passes an empty one
 * (the renderer prints it as an empty label).
 */
const NO_WEIGHT = '' as unknown as number;

export function graphView(
  input: GraphInput,
  pos: { x: number; y: number }[],
  node: (id: number) => { state: NodeState; label: string },
  edge: (index: number) => EdgeState,
): GraphView {
  return {
    directed: input.directed,
    nodes: Array.from({ length: input.n }, (_, i) => ({ id: i + 1, x: pos[i].x, y: pos[i].y, ...node(i + 1) })),
    edges: input.edges.map((e, i) => ({ u: e.u, v: e.v, w: NO_WEIGHT, state: edge(i) })),
  };
}

/** `[null, a1, ..., an]`: the lesson's 1-indexed vectors, index 0 unused. */
export const oneIndexed = (values: ReadonlyArray<number | string>): (number | string | null)[] => [null, ...values.slice(1)];
