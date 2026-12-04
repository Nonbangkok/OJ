import type { AlgorithmModule, Options, ParseError, Step } from '../types';
import { lineFinder } from '../codeLines';
import { arrayVar, pairsVar } from '../varShapes';
import { byLine, lineCountError, parseIntStrict, splitLines, tokens } from '../parseUtil';
import GraphRenderer, { type GraphView } from '../renderers/GraphRenderer';
import { layoutGraph } from '../renderers/graphLayout';

export interface DijkstraInput {
  n: number;
  s: number;
  directed: boolean;
  edges: { u: number; v: number; w: number }[];
}

const LIMITS = {
  n: { min: 1, max: 12 },
  m: { min: 0, max: 30 },
  w: { min: 0, max: 99 },
};
const NEGATIVE_WEIGHT = 'Dijkstra ใช้กับน้ำหนักติดลบไม่ได้ (ลอง Bellman–Ford)';

// Copied from CP-Author/lessons/intermediate/06-shortest-paths/shortest-paths.md ("เส้นทางที่สั้นที่สุดจาก 1 ไป N").
// Changes: the source is read as `s` instead of being node 1, and the lesson's own comment about
// undirected graphs becomes a real `adj[v]` line. The directed variant keeps a comment on that line so both
// variants have the same line count.
const codeTemplate = String.raw`#include <bits/stdc++.h>
using namespace std;

int main() {
  ios::sync_with_stdio(false);
  cin.tie(nullptr);
  int n, m, s;
  cin >> n >> m >> s;
  vector<vector<pair<int, int>>> adj(n + 1);   // adj[u] = {(v, w), ...}
  for (int i = 0; i < m; i++) {
    int u, v, w;
    cin >> u >> v >> w;
    adj[u].push_back({v, w});                  // @@FORWARD@@
    @@BACK@@
  }

  const long long INF = LLONG_MAX;
  vector<long long> dist(n + 1, INF);
  vector<int> parent(n + 1, 0);
  // min-heap ของ (ระยะ, จุด): ตัวที่ระยะน้อยสุดอยู่บนสุด
  priority_queue<pair<long long, int>, vector<pair<long long, int>>, greater<>> pq;
  dist[s] = 0;
  pq.push({0, s});
  while (!pq.empty()) {
    auto [d, u] = pq.top();
    pq.pop();
    if (d > dist[u]) continue;                 // ของเก่าที่หมดอายุแล้ว ข้ามไป
    for (auto [v, w] : adj[u]) {
      if (dist[u] + w < dist[v]) {             // relax
        dist[v] = dist[u] + w;
        parent[v] = u;
        pq.push({dist[v], v});
      }
    }
  }

  if (dist[n] == INF) {
    cout << -1 << '\n';
    return 0;
  }
  vector<int> path;
  for (int v = n; v != 0; v = parent[v]) path.push_back(v);
  reverse(path.begin(), path.end());
  cout << dist[n] << '\n';
  for (int v : path) cout << v << ' ';
  cout << '\n';
}`;

const buildCode = (directed: boolean): string =>
  codeTemplate
    .replace('@@FORWARD@@', directed ? 'ทางเดียว: ไม่ต้องเพิ่ม adj[v]' : 'สองทาง: เพิ่มอีกฝั่งด้วย')
    .replace('@@BACK@@', directed ? '// (กราฟทางเดียว จึงไม่มี adj[v].push_back)' : 'adj[v].push_back({u, w});');
const code = buildCode(false);

const lineOf = lineFinder(code, 'dijkstra');

// Both variants differ only inside two lines, so these numbers hold for either.
const L = (() => {
  const loop = lineOf('while (!pq.empty())');
  const relaxIf = lineOf('if (dist[u] + w < dist[v])', loop);
  const tail = lineOf('if (dist[n] == INF)');
  return {
    distDecl: lineOf('vector<long long> dist(n + 1, INF);'),
    parentDecl: lineOf('vector<int> parent(n + 1, 0);'),
    pqDecl: lineOf('priority_queue<pair<long long, int>'),
    distSource: lineOf('dist[s] = 0;'),
    pushSource: lineOf('pq.push({0, s});'),
    loop,
    top: lineOf('auto [d, u] = pq.top();', loop),
    pop: lineOf('pq.pop();', loop),
    stale: lineOf('if (d > dist[u]) continue;', loop),
    edgeLoop: lineOf('for (auto [v, w] : adj[u])', loop),
    relaxIf,
    setDist: lineOf('dist[v] = dist[u] + w;', relaxIf),
    setParent: lineOf('parent[v] = u;', relaxIf),
    pushDist: lineOf('pq.push({dist[v], v});', relaxIf),
    tail,
    outNone: lineOf("cout << -1", tail),
    outDist: lineOf("cout << dist[n]", tail),
    outPath: lineOf('for (int v : path)', tail),
  };
})();

function parse(text: string, options: Options) {
  const directed = options.graph === 'directed';
  const lines = splitLines(text);
  if (lines.length === 0) {
    return { ok: false as const, errors: [{ line: 1, message: 'Enter "n m s" on the first line, then m lines of "u v w".' }] };
  }
  const errors: ParseError[] = [];
  const head = tokens(lines[0]);
  let n: number | null = null;
  let m: number | null = null;
  let s: number | null = null;
  if (head.length !== 3) {
    errors.push({ line: 1, message: 'The first line must be "n m s" (three integers).' });
  } else {
    n = parseIntStrict(head[0], LIMITS.n);
    m = parseIntStrict(head[1], LIMITS.m);
    if (n === null) errors.push({ line: 1, message: `n must be an integer between ${LIMITS.n.min} and ${LIMITS.n.max}.` });
    if (m === null) errors.push({ line: 1, message: `m must be an integer between ${LIMITS.m.min} and ${LIMITS.m.max}.` });
    if (n !== null) {
      s = parseIntStrict(head[2], { min: 1, max: n });
      if (s === null) errors.push({ line: 1, message: `The source s must be an integer between 1 and n (${n}).` });
    } else if (parseIntStrict(head[2], { min: 1, max: LIMITS.n.max }) === null) {
      errors.push({ line: 1, message: 'The source s must be an integer node number.' });
    }
  }

  const edges: DijkstraInput['edges'] = [];
  const rows = lines.slice(1);
  const countError = m === null ? null : lineCountError(m, rows.length, 'edge');
  if (countError) errors.push(countError);
  rows.forEach((row, i) => {
    const t = tokens(row);
    const lineNo = i + 2;
    if (t.length !== 3) {
      errors.push({ line: lineNo, message: 'An edge line must be "u v w" (three integers).' });
      return;
    }
    const limit = { min: 1, max: n ?? LIMITS.n.max };
    const u = parseIntStrict(t[0], limit);
    const v = parseIntStrict(t[1], limit);
    const w = parseIntStrict(t[2], LIMITS.w);
    const rowErrors = errors.length;
    if (u === null) errors.push({ line: lineNo, message: `The first endpoint must be a node from 1 to ${limit.max}.` });
    if (v === null) errors.push({ line: lineNo, message: `The second endpoint must be a node from 1 to ${limit.max}.` });
    if (w === null) {
      errors.push({
        line: lineNo,
        message: /^-\d+$/.test(t[2]) && Number(t[2]) < 0
          ? NEGATIVE_WEIGHT
          : `The weight must be an integer between ${LIMITS.w.min} and ${LIMITS.w.max}.`,
      });
    }
    if (errors.length === rowErrors && u !== null && v !== null && w !== null) edges.push({ u, v, w });
  });

  if (errors.length > 0 || n === null || s === null) return { ok: false as const, errors: byLine(errors) };
  return { ok: true as const, value: { n, s, directed, edges } };
}

type NodeState = GraphView['nodes'][number]['state'];

function trace(input: DijkstraInput): Step<GraphView>[] {
  const { n, s, directed, edges } = input;
  const pos = layoutGraph(n, edges.map((e) => [e.u - 1, e.v - 1]));
  // adj entries remember their edge index so a relaxation can light the right (possibly parallel) edge.
  const adj: { to: number; w: number; edge: number }[][] = Array.from({ length: n + 1 }, () => []);
  edges.forEach((e, i) => {
    adj[e.u].push({ to: e.v, w: e.w, edge: i });
    if (!directed) adj[e.v].push({ to: e.u, w: e.w, edge: i });
  });

  const dist: number[] = Array<number>(n + 1).fill(Infinity);
  const parent: number[] = Array<number>(n + 1).fill(0);
  const parentEdge: number[] = Array<number>(n + 1).fill(-1);
  const settled = new Set<number>();
  let pq: [number, number][] = [];
  const steps: Step<GraphView>[] = [];

  const label = (v: number): string => (dist[v] === Infinity ? '∞' : String(dist[v]));
  // Smallest first, the order the min-heap pops them.
  const pqSorted = (): [number, number][] => [...pq].sort((a, b) => a[0] - b[0] || a[1] - b[1]);

  const push = (
    line: number[],
    narration: string,
    extra: Step<GraphView>['vars'],
    current: number | null,
    active: number | null = null,
    tree = false,
    updated: number | null = null,
  ) => {
    const nodeState = (v: number): NodeState =>
      v === current ? 'current' : settled.has(v) ? 'settled' : dist[v] !== Infinity ? 'frontier' : 'idle';
    const treeEdges = new Set<number>();
    if (tree) for (let v = 1; v <= n; v++) if (parentEdge[v] >= 0) treeEdges.add(parentEdge[v]);
    steps.push({
      line,
      narration,
      vars: {
        ...extra,
        // Index 0 is unused (nodes are 1-indexed); u and v point at their cells, the relaxed v is tinted.
        dist: arrayVar([null, ...Array.from({ length: n }, (_, i) => (dist[i + 1] === Infinity ? '∞' : dist[i + 1]))], {
          highlight: updated === null ? [] : [updated],
          marks: { u: typeof extra.u === 'number' ? extra.u : null, v: typeof extra.v === 'number' ? extra.v : null },
        }),
        pq: pairsVar(pqSorted()),
      },
      view: {
        directed,
        nodes: Array.from({ length: n }, (_, i) => ({
          id: i + 1,
          x: pos[i].x,
          y: pos[i].y,
          label: label(i + 1),
          state: nodeState(i + 1),
        })),
        edges: edges.map((e, i) => ({
          ...e,
          state: i === active ? 'active' : treeEdges.has(i) ? 'tree' : 'idle',
        })),
      },
    });
  };

  dist[s] = 0;
  pq = [[0, s]];
  push(
    [L.distDecl, L.parentDecl, L.pqDecl, L.distSource, L.pushSource],
    `เริ่มต้น: dist ทุกจุดเป็น ∞ ยกเว้นจุดเริ่ม ${s} ที่ระยะ 0 แล้วใส่ (0, ${s}) ลง heap pq`,
    { s },
    null,
  );

  let previous: number | null = null;
  while (pq.length > 0) {
    // Smallest (d, u) first, like the min-heap with greater<>.
    pq.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const [d, u] = pq.shift() as [number, number];
    if (previous !== null) settled.add(previous);
    previous = null;
    if (d > dist[u]) {
      push(
        [L.loop, L.top, L.pop, L.stale],
        `หยิบ (${d}, ${u}) ออกจาก heap แต่ d = ${d} มากกว่า dist[${u}] = ${dist[u]} เป็นของหมดอายุ (เคยหาทางที่สั้นกว่าเจอแล้ว) ข้ามไป`,
        { d, u },
        u,
      );
      continue;
    }
    previous = u;
    push(
      [L.loop, L.top, L.pop, L.stale],
      `หยิบ (${d}, ${u}) ที่ระยะน้อยสุดออกจาก heap d = ${d} เท่ากับ dist[${u}] ไม่หมดอายุ จึงล็อก dist[${u}] ได้เลย ต่อไป relax ทุกเส้นที่ออกจากจุด ${u}`,
      { d, u },
      u,
    );
    for (const { to: v, w, edge } of adj[u]) {
      const via = dist[u] + w;
      const vars = { d, u, v, w, 'dist[u] + w': via };
      if (via < dist[v]) {
        const old = dist[v] === Infinity ? '∞' : String(dist[v]);
        dist[v] = via;
        parent[v] = u;
        parentEdge[v] = edge;
        pq.push([via, v]);
        push(
          [L.edgeLoop, L.relaxIf, L.setDist, L.setParent, L.pushDist],
          `relax เส้น ${u} -> ${v} (น้ำหนัก ${w}): ${dist[u]} + ${w} = ${via} น้อยกว่า dist[${v}] เดิมที่เป็น ${old} จึงอัปเดต dist[${v}] = ${via}, parent[${v}] = ${u} แล้ว push (${via}, ${v}) ลง heap`,
          vars,
          u,
          edge,
          false,
          v,
        );
      } else {
        push(
          [L.edgeLoop, L.relaxIf],
          `ลอง relax เส้น ${u} -> ${v} (น้ำหนัก ${w}): ${dist[u]} + ${w} = ${via} ไม่น้อยกว่า dist[${v}] = ${label(v)} จึงไม่เปลี่ยนอะไร`,
          vars,
          u,
          edge,
        );
      }
    }
  }
  if (previous !== null) settled.add(previous);

  const last = n;
  // The final step paints the parent edges green; only talk about them when there are some.
  const hasTree = parentEdge.some((e) => e >= 0);
  if (dist[last] === Infinity) {
    push(
      [L.loop, L.tail, L.outNone],
      `heap ว่างแล้ว จบการทำงาน จุดที่ไปไม่ถึงยังเป็น ∞ (ในโค้ดตัวอย่างพิมพ์ -1 เพราะไปจุด ${last} ไม่ถึง)`
        + (hasTree ? ' เส้นสีเขียวคือเส้นทางสั้นที่สุดที่เก็บใน parent' : ''),
      { answer: -1 },
      null,
      null,
      true,
    );
  } else {
    const path: number[] = [];
    for (let v = last; v !== 0; v = parent[v]) path.push(v);
    path.reverse();
    push(
      [L.loop, L.tail, L.outDist, L.outPath],
      `heap ว่างแล้ว จบการทำงาน dist ทุกจุดคือระยะสั้นที่สุดจากจุด ${s}`
        + (hasTree ? ' เส้นสีเขียวคือเส้นทางที่เก็บใน parent' : '')
        + ` โค้ดตัวอย่างพิมพ์ dist[${last}] = ${dist[last]} และเส้นทาง ${path.join(' ')}`,
      { answer: dist[last], path },
      null,
      null,
      true,
    );
  }
  return steps;
}

const dijkstra: AlgorithmModule<DijkstraInput, GraphView> = {
  code,
  codeFor: (options) => buildCode(options.graph === 'directed'),
  inputFormat:
    'First line "n m s" (1 to 12 nodes, 0 to 30 edges, source s), then m lines "u v w" (nodes 1-indexed, weight 0 to 99). Self-loops and parallel edges are allowed; negative weights are not.',
  options: [
    {
      key: 'graph',
      label: 'Graph',
      choices: [
        { value: 'undirected', label: 'Undirected' },
        { value: 'directed', label: 'Directed' },
      ],
      defaultValue: 'undirected',
    },
  ],
  examples: [
    { name: 'Five nodes, one shortcut', input: '5 6 1\n1 2 7\n1 3 2\n3 2 3\n2 4 1\n3 4 8\n4 5 4' },
    { name: 'Directed, a node nobody reaches', input: '5 5 1\n1 2 4\n1 3 1\n3 2 2\n2 4 5\n5 4 1', options: { graph: 'directed' } },
    { name: 'Self-loop and parallel edges', input: '3 5 1\n1 1 3\n1 2 9\n1 2 4\n2 3 2\n3 3 0' },
  ],
  parse,
  trace,
  Renderer: GraphRenderer,
};

export default dijkstra;
