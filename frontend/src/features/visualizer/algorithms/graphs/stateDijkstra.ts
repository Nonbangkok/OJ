import type { AlgorithmModule, ParseError, Scalar, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { arrayVar, matrixVar, queueVar } from '../../varShapes';
import { byLine, parseIntStrict, splitLines, tokens } from '../../parseUtil';
import GraphRenderer, { type GraphView } from '../../renderers/GraphRenderer';
import { layoutGraph } from '../../renderers/graphLayout';

export interface StateDijkstraInput {
  n: number;
  /** shop[v] = 1 when city v has a souvenir shop (index 0 unused). */
  shop: number[];
  edges: { u: number; v: number; w: number }[];
}

const LIMITS = { n: { min: 1, max: 8 }, m: { min: 0, max: 20 }, w: { min: 0, max: 99 } };

// Copied verbatim from CP-Author/lessons/intermediate/06-shortest-paths/shortest-paths.md, "กราฟของสถานะ" (the souvenir-shop program). No change.
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

int main() {
  ios::sync_with_stdio(false);
  cin.tie(nullptr);
  int n, m, s;
  cin >> n >> m >> s;
  vector<int> shop(n + 1, 0);
  for (int i = 0; i < s; i++) {
    int x;
    cin >> x;
    shop[x] = 1;
  }
  vector<vector<pair<int, int>>> adj(n + 1);
  for (int i = 0; i < m; i++) {
    int u, v, w;
    cin >> u >> v >> w;
    adj[u].push_back({v, w});
    adj[v].push_back({u, w});
  }

  // สถานะ (เมือง, b): b = 1 ถ้าผ่านร้านมาแล้ว
  const long long INF = LLONG_MAX;
  vector<array<long long, 2>> dist(n + 1, {INF, INF});
  using State = tuple<long long, int, int>;     // (ระยะ, เมือง, b)
  priority_queue<State, vector<State>, greater<>> pq;
  dist[1][shop[1]] = 0;
  pq.push({0, 1, shop[1]});
  while (!pq.empty()) {
    auto [d, u, b] = pq.top();
    pq.pop();
    if (d > dist[u][b]) continue;
    for (auto [v, w] : adj[u]) {
      int nb = b | shop[v];                     // เข้าเมืองที่มีร้าน b กลายเป็น 1
      if (d + w < dist[v][nb]) {
        dist[v][nb] = d + w;
        pq.push({dist[v][nb], v, nb});
      }
    }
  }
  cout << (dist[n][1] == INF ? -1 : dist[n][1]) << '\n';
}`;

const at = lineFinder(code, 'state-graph Dijkstra');
const loop = at('while (!pq.empty())');
const forAdj = at('for (auto [v, w] : adj[u])', loop);
const ifBetter = at('if (d + w < dist[v][nb])', forAdj);
const L = {
  shopDecl: at('vector<int> shop(n + 1, 0);'),
  distDecl: at('vector<array<long long, 2>> dist(n + 1, {INF, INF});'),
  stateUsing: at('using State = tuple<long long, int, int>;'),
  pqDecl: at('priority_queue<State, vector<State>, greater<>> pq;'),
  distSource: at('dist[1][shop[1]] = 0;'),
  pushSource: at('pq.push({0, 1, shop[1]});'),
  loop,
  top: at('auto [d, u, b] = pq.top();', loop),
  pop: at('pq.pop();', loop),
  stale: at('if (d > dist[u][b]) continue;', loop),
  forAdj,
  nb: at('int nb = b | shop[v];', forAdj),
  ifBetter,
  setDist: at('dist[v][nb] = d + w;', ifBetter),
  pushNew: at('pq.push({dist[v][nb], v, nb});', ifBetter),
  print: at("cout << (dist[n][1] == INF ? -1 : dist[n][1])"),
};

const INPUT_FORMAT =
  'First line "n m s" (1 to 8 cities, 0 to 20 roads, 0 to n shops). If s > 0, the second line lists the s cities that have a shop. Then m lines "u v w": a two-way road of length w (0 to 99). Finds the shortest trip 1 -> n that visits a shop.';

function parse(text: string) {
  const lines = splitLines(text);
  if (lines.length === 0) return { ok: false as const, errors: [{ line: 1, message: 'Enter "n m s" on the first line.' }] };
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
    s = parseIntStrict(head[2], { min: 0, max: n ?? LIMITS.n.max });
    if (s === null) errors.push({ line: 1, message: `s must be an integer between 0 and n (${n ?? LIMITS.n.max}).` });
  }
  const shop = Array<number>((n ?? 0) + 1).fill(0);
  let next = 1; // index in `lines` of the first road line
  if (s !== null && s > 0) {
    next = 2;
    const row = tokens(lines[1] ?? '');
    if (lines.length < 2) {
      errors.push({ line: 2, message: `Expected a line with ${s} shop ${s === 1 ? 'city' : 'cities'}.` });
    } else if (row.length !== s) {
      errors.push({ line: 2, message: `The shop line must list exactly ${s} ${s === 1 ? 'city' : 'cities'}.` });
    } else {
      for (const t of row) {
        const x = parseIntStrict(t, { min: 1, max: n ?? LIMITS.n.max });
        if (x === null) errors.push({ line: 2, message: `Every shop city must be from 1 to ${n ?? LIMITS.n.max}.` });
        else shop[x] = 1;
      }
    }
  }
  const edges: StateDijkstraInput['edges'] = [];
  const rows = lines.slice(next);
  if (m !== null && rows.length !== m) {
    errors.push({ line: next + 1 + Math.min(m, rows.length), message: `Expected ${m} road ${m === 1 ? 'line' : 'lines'}, found ${rows.length}.` });
  }
  rows.forEach((row, i) => {
    const t = tokens(row);
    const lineNo = next + 1 + i;
    if (t.length !== 3) {
      errors.push({ line: lineNo, message: 'A road line must be "u v w" (three integers).' });
      return;
    }
    const limit = { min: 1, max: n ?? LIMITS.n.max };
    const u = parseIntStrict(t[0], limit);
    const v = parseIntStrict(t[1], limit);
    const w = parseIntStrict(t[2], LIMITS.w);
    const before = errors.length;
    if (u === null) errors.push({ line: lineNo, message: `The first endpoint must be a city from 1 to ${limit.max}.` });
    if (v === null) errors.push({ line: lineNo, message: `The second endpoint must be a city from 1 to ${limit.max}.` });
    if (w === null) errors.push({ line: lineNo, message: `The length must be an integer between ${LIMITS.w.min} and ${LIMITS.w.max}.` });
    if (errors.length === before && u !== null && v !== null && w !== null) edges.push({ u, v, w });
  });
  if (errors.length > 0 || n === null) return { ok: false as const, errors: byLine(errors) };
  return { ok: true as const, value: { n, shop, edges } };
}

type NodeState = GraphView['nodes'][number]['state'];
const INF = Infinity;
const show = (x: number): string => (x === INF ? '∞' : String(x));

function trace(input: StateDijkstraInput): Step<GraphView>[] {
  const { n, shop, edges } = input;
  const pos = layoutGraph(n, edges.map((e) => [e.u - 1, e.v - 1] as [number, number]));
  const adj: { to: number; w: number; edge: number }[][] = Array.from({ length: n + 1 }, () => []);
  edges.forEach((e, i) => {
    adj[e.u].push({ to: e.v, w: e.w, edge: i });
    adj[e.v].push({ to: e.u, w: e.w, edge: i });
  });
  const dist: [number, number][] = Array.from({ length: n + 1 }, () => [INF, INF]);
  type St = [number, number, number];
  let pq: St[] = [];
  const parentEdge: number[][] = Array.from({ length: n + 1 }, () => [-1, -1]);
  const steps: Step<GraphView>[] = [];
  const sorted = (): St[] => [...pq].sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);

  const push = (
    line: number[],
    narration: string,
    extra: Step<GraphView>['vars'],
    current: number | null,
    active: number | null = null,
    changed: [number, number] | null = null,
    final = false,
  ) => {
    const stateOf = (v: number): NodeState =>
      v === current ? 'current' : dist[v][0] === INF && dist[v][1] === INF ? 'idle' : final ? 'settled' : 'frontier';
    steps.push({
      line,
      narration,
      vars: {
        ...extra,
        shop: arrayVar([null, ...shop.slice(1)]),
        dist: matrixVar(
          // Row 0 is unused (shown as -), so the row for city 5 reads 5, like dist[5][b] in the code.
          dist.map((row, city) => (city === 0 ? [null, null] : ([...row] as Scalar[]))),
          changed ? [[changed[0], changed[1]]] : [],
        ),
        pq: queueVar(sorted().map(([d, u, b]) => `(${d},${u},${b})`)),
      },
      view: {
        directed: false,
        nodes: Array.from({ length: n }, (_, i) => ({
          id: i + 1,
          x: pos[i].x,
          y: pos[i].y,
          // dist[v][0] | dist[v][1]; a star marks a city with a shop.
          label: `${show(dist[i + 1][0])}|${show(dist[i + 1][1])}${shop[i + 1] ? '*' : ''}`,
          state: stateOf(i + 1),
        })),
        edges: edges.map((e, i) => ({
          ...e,
          state: i === active ? 'active' : parentEdge.some((r) => r[0] === i || r[1] === i) && final ? 'tree' : 'idle',
        })),
      },
    });
  };

  const shops = shop.map((s, v) => (s ? v : 0)).filter(Boolean);
  dist[1][shop[1]] = 0;
  pq = [[0, 1, shop[1]]];
  push(
    [L.shopDecl, L.distDecl, L.stateUsing, L.pqDecl, L.distSource, L.pushSource],
    `เริ่มต้น: สถานะคือ (เมือง, b) โดย b = 1 ถ้าผ่านร้านมาแล้ว ตัวเลขใต้เมืองคือ dist[v][0]|dist[v][1] และ * คือเมืองที่มีร้าน${shops.length > 0 ? ` (ร้านอยู่ที่ ${shops.join(', ')})` : ' (ตอนนี้ไม่มีร้านเลย)'} ตั้ง dist[1][${shop[1]}] = 0 แล้วใส่ (0, 1, ${shop[1]}) ลง pq`,
    {},
    null,
    null,
    [1, shop[1]],
  );

  while (pq.length > 0) {
    pq = sorted();
    const [d, u, b] = pq.shift() as St;
    if (d > dist[u][b]) {
      push(
        [L.loop, L.top, L.pop, L.stale],
        `หยิบสถานะ (${d}, ${u}, ${b}) แต่ d = ${d} มากกว่า dist[${u}][${b}] = ${dist[u][b]} เป็นของหมดอายุ ข้ามไป (continue)`,
        { d, u, b },
        u,
      );
      continue;
    }
    push(
      [L.loop, L.top, L.pop, L.stale],
      `หยิบสถานะ (${d}, ${u}, ${b}) ที่ระยะน้อยสุดออกจาก pq (เมือง ${u}, ${b === 1 ? 'ผ่านร้านมาแล้ว' : 'ยังไม่ผ่านร้าน'}) d = dist[${u}][${b}] ไม่หมดอายุ ต่อไปลองทุกถนนจาก ${u}`,
      { d, u, b },
      u,
    );
    for (const { to: v, w, edge } of adj[u]) {
      const nb = b | shop[v];
      const vars = { d, u, b, v, w, nb };
      if (d + w < dist[v][nb]) {
        const old = show(dist[v][nb]);
        dist[v][nb] = d + w;
        parentEdge[v][nb] = edge;
        pq.push([dist[v][nb], v, nb]);
        push(
          [L.forAdj, L.nb, L.ifBetter, L.setDist, L.pushNew],
          `ถนน ${u}-${v} (w = ${w}): nb = ${b} | shop[${v}] = ${nb}${nb !== b ? ' (เข้าเมืองที่มีร้าน b กลายเป็น 1)' : ''} d + w = ${d + w} น้อยกว่า dist[${v}][${nb}] เดิมที่เป็น ${old} จึงอัปเดตเป็น ${d + w} แล้ว push (${d + w}, ${v}, ${nb})`,
          vars,
          u,
          edge,
          [v, nb],
        );
      } else {
        push(
          [L.forAdj, L.nb, L.ifBetter],
          `ถนน ${u}-${v} (w = ${w}): nb = ${nb} d + w = ${d + w} ไม่น้อยกว่า dist[${v}][${nb}] = ${show(dist[v][nb])} จึงไม่เปลี่ยน`,
          vars,
          u,
          edge,
        );
      }
    }
  }

  const answer = dist[n][1] === INF ? -1 : dist[n][1];
  push(
    [L.loop, L.print],
    answer === -1
      ? `pq ว่างแล้ว dist[${n}][1] ยังเป็น INF (ไปถึงเมือง ${n} ไม่ได้ หรือไม่มีทางผ่านร้านเลย) โปรแกรมพิมพ์ -1`
      : `pq ว่างแล้ว คำตอบคือ dist[${n}][1] = ${answer} (ต้องเป็น b = 1 ไม่ใช่ dist[${n}][0] = ${show(dist[n][0])} ที่อาจสั้นกว่าแต่ไม่ผ่านร้าน) โปรแกรมพิมพ์ ${answer}`,
    { answer },
    null,
    null,
    null,
    true,
  );
  return steps;
}

const stateDijkstra: AlgorithmModule<StateDijkstraInput, GraphView> = {
  code,
  inputFormat: INPUT_FORMAT,
  options: [],
  examples: [
    { name: 'Lesson: the shop is on the long way', input: '5 5 1\n4\n1 2 2\n2 5 2\n1 3 3\n3 4 1\n4 5 4' },
    { name: 'Start city has a shop', input: '4 4 1\n1\n1 2 5\n2 4 1\n1 3 2\n3 4 9' },
    { name: 'No shop on any route', input: '4 3 1\n2\n1 3 1\n3 4 1\n2 3 5' },
  ],
  parse,
  trace,
  Renderer: GraphRenderer,
};

export default stateDijkstra;
