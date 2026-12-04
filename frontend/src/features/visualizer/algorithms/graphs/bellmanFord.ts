import type { AlgorithmModule, ParseError, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { arrayVar } from '../../varShapes';
import { byLine, lineCountError, parseIntStrict, splitLines, tokens } from '../../parseUtil';
import GraphRenderer, { type GraphView } from '../../renderers/GraphRenderer';
import { layoutGraph } from '../../renderers/graphLayout';

export interface BellmanFordInput {
  n: number;
  edges: { u: number; v: number; w: number }[];
}

const LIMITS = {
  n: { min: 1, max: 10 },
  m: { min: 0, max: 24 },
  w: { min: -20, max: 20 },
};

// Copied verbatim from CP-Author/lessons/intermediate/06-shortest-paths/shortest-paths.md, "Template: ระยะจากจุด 1 หรือบอกว่า
// มีวงจรลบ". No change.
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

int main() {
  ios::sync_with_stdio(false);
  cin.tie(nullptr);
  int n, m;
  cin >> n >> m;
  vector<array<long long, 3>> edges(m);        // {u, v, w}
  for (auto &e : edges) cin >> e[0] >> e[1] >> e[2];

  const long long INF = LLONG_MAX;
  vector<long long> dist(n + 1, INF);
  dist[1] = 0;
  bool changed = false;
  for (int round = 1; round <= n; round++) {   // N - 1 รอบพอ รอบที่ N เอาไว้จับวงจรลบ
    changed = false;
    for (auto [u, v, w] : edges) {
      if (dist[u] != INF && dist[u] + w < dist[v]) {   // ยังไปไม่ถึง u ก็อย่าเพิ่งใช้
        dist[v] = dist[u] + w;
        changed = true;
      }
    }
    if (!changed) break;                       // ไม่มีอะไรเปลี่ยนแล้ว เสร็จก่อนเวลา
  }

  if (changed) {                               // รอบที่ N ยังลดได้อีก
    cout << "NEGATIVE CYCLE\n";
    return 0;
  }
  for (int v = 1; v <= n; v++) {
    if (dist[v] == INF) cout << "INF ";
    else cout << dist[v] << ' ';
  }
  cout << '\n';
}`;

const at = lineFinder(code, 'Bellman-Ford');
const roundLoop = at('for (int round = 1; round <= n; round++)');
const edgeLoop = at('for (auto [u, v, w] : edges)', roundLoop);
const ifRelax = at('if (dist[u] != INF && dist[u] + w < dist[v])', edgeLoop);
const tail = at('if (changed) {', ifRelax);
const L = {
  readEdges: at('for (auto &e : edges) cin'),
  distDecl: at('vector<long long> dist(n + 1, INF);'),
  distSource: at('dist[1] = 0;'),
  changedDecl: at('bool changed = false;'),
  roundLoop,
  changedFalse: at('changed = false;', roundLoop),
  edgeLoop,
  ifRelax,
  setDist: at('dist[v] = dist[u] + w;', ifRelax),
  setChanged: at('changed = true;', ifRelax),
  breakIf: at('if (!changed) break;', ifRelax),
  tail,
  printCycle: at('cout << "NEGATIVE CYCLE\\n";', tail),
  printLoop: at('for (int v = 1; v <= n; v++)', tail),
  printInf: at('if (dist[v] == INF) cout << "INF ";', tail),
  printDist: at("else cout << dist[v] << ' ';", tail),
};

const INPUT_FORMAT =
  'First line "n m" (1 to 10 nodes, 0 to 24 edges), then m lines "u v w": a directed edge u -> v of weight w (-20 to 20, negative allowed). The source is node 1. Self-loops and parallel edges are allowed.';

function parse(text: string) {
  const lines = splitLines(text);
  if (lines.length === 0) return { ok: false as const, errors: [{ line: 1, message: 'Enter "n m" on the first line, then m lines of "u v w".' }] };
  const errors: ParseError[] = [];
  const head = tokens(lines[0]);
  let n: number | null = null;
  let m: number | null = null;
  if (head.length !== 2) {
    errors.push({ line: 1, message: 'The first line must be "n m" (two integers).' });
  } else {
    n = parseIntStrict(head[0], LIMITS.n);
    m = parseIntStrict(head[1], LIMITS.m);
    if (n === null) errors.push({ line: 1, message: `n must be an integer between ${LIMITS.n.min} and ${LIMITS.n.max}.` });
    if (m === null) errors.push({ line: 1, message: `m must be an integer between ${LIMITS.m.min} and ${LIMITS.m.max}.` });
  }
  const edges: BellmanFordInput['edges'] = [];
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
    const before = errors.length;
    if (u === null) errors.push({ line: lineNo, message: `The first endpoint must be a node from 1 to ${limit.max}.` });
    if (v === null) errors.push({ line: lineNo, message: `The second endpoint must be a node from 1 to ${limit.max}.` });
    if (w === null) errors.push({ line: lineNo, message: `The weight must be an integer between ${LIMITS.w.min} and ${LIMITS.w.max}.` });
    if (errors.length === before && u !== null && v !== null && w !== null) edges.push({ u, v, w });
  });
  if (errors.length > 0 || n === null) return { ok: false as const, errors: byLine(errors) };
  return { ok: true as const, value: { n, edges } };
}

type NodeState = GraphView['nodes'][number]['state'];

function trace(input: BellmanFordInput): Step<GraphView>[] {
  const { n, edges } = input;
  const pos = layoutGraph(n, edges.map((e) => [e.u - 1, e.v - 1] as [number, number]));
  const dist: number[] = Array<number>(n + 1).fill(Infinity);
  const bestEdge: number[] = Array<number>(n + 1).fill(-1);
  const steps: Step<GraphView>[] = [];
  const show = (d: number): string | number => (d === Infinity ? '∞' : d);

  const push = (
    line: number[],
    narration: string,
    extra: Step<GraphView>['vars'],
    current: number | null,
    opts: { active?: number | null; changed?: number | null; allSettled?: boolean } = {},
  ) => {
    const { active = null, changed = null, allSettled = false } = opts;
    const stateOf = (v: number): NodeState =>
      v === current ? 'current' : dist[v] === Infinity ? 'idle' : allSettled ? 'settled' : 'frontier';
    const tree = new Set(bestEdge.filter((e) => e >= 0));
    steps.push({
      line,
      narration,
      vars: {
        ...extra,
        // Index 0 is unused (nodes are 1-indexed); u and v point at their cells, the relaxed v is tinted.
        dist: arrayVar([null, ...Array.from({ length: n }, (_, i) => show(dist[i + 1]))], {
          highlight: changed === null ? [] : [changed],
          marks: { u: typeof extra.u === 'number' ? extra.u : null, v: typeof extra.v === 'number' ? extra.v : null },
        }),
      },
      view: {
        directed: true,
        nodes: Array.from({ length: n }, (_, i) => ({
          id: i + 1,
          x: pos[i].x,
          y: pos[i].y,
          label: String(show(dist[i + 1])),
          state: stateOf(i + 1),
        })),
        edges: edges.map((e, i) => ({ ...e, state: i === active ? 'active' : tree.has(i) ? 'tree' : 'idle' })),
      },
    });
  };

  dist[1] = 0;
  let changed = false;
  push(
    [L.readEdges, L.distDecl, L.distSource, L.changedDecl],
    'เริ่มต้น: อ่านเส้นเชื่อมเก็บไว้ใน edges ตั้ง dist ทุกจุดเป็น INF (ในรูปคือ ∞) ยกเว้นจุดเริ่ม 1 ที่ dist = 0 เส้นสีเขียวคือเส้นที่ทำให้ dist ของจุดนั้นดีขึ้นล่าสุด',
    { changed },
    null,
  );

  for (let round = 1; round <= n; round++) {
    changed = false;
    push(
      [L.roundLoop, L.changedFalse],
      round === n
        ? `รอบที่ ${round} (รอบที่ N): ตั้ง changed = false แล้ว relax ทุกเส้นอีกรอบ ถ้ารอบนี้ยังลดได้อีก แปลว่ามีวงจรลบ`
        : `รอบที่ ${round}: ตั้ง changed = false แล้ว relax ทุกเส้นตามลำดับใน edges หลังรอบนี้ dist จะดีอย่างน้อยเท่าทางที่ใช้ไม่เกิน ${round} เส้น`,
      { round, changed },
      null,
    );
    edges.forEach(({ u, v, w }, edge) => {
      const vars = { round, u, v, w, changed };
      if (dist[u] === Infinity) {
        push(
          [L.edgeLoop, L.ifRelax],
          `เส้น ${u} -> ${v} (น้ำหนัก ${w}): ยังไปไม่ถึง ${u} (dist[${u}] เป็น INF) จึงยังไม่ใช้เส้นนี้ ไม่งั้น INF + ${w} จะดูเหมือนไปถึงได้`,
          vars,
          u,
          { active: edge },
        );
        return;
      }
      const via = dist[u] + w;
      if (via < dist[v]) {
        const old = dist[v] === Infinity ? '∞' : String(dist[v]);
        dist[v] = via;
        bestEdge[v] = edge;
        changed = true;
        push(
          [L.edgeLoop, L.ifRelax, L.setDist, L.setChanged],
          `relax เส้น ${u} -> ${v} (น้ำหนัก ${w}): ${dist[u]} + ${w} = ${via} น้อยกว่า dist[${v}] เดิมที่เป็น ${old} จึงตั้ง dist[${v}] = ${via} และ changed = true`,
          { ...vars, 'dist[u] + w': via, changed },
          u,
          { active: edge, changed: v },
        );
      } else {
        push(
          [L.edgeLoop, L.ifRelax],
          `ลอง relax เส้น ${u} -> ${v} (น้ำหนัก ${w}): ${dist[u]} + ${w} = ${via} ไม่น้อยกว่า dist[${v}] = ${show(dist[v])} จึงไม่เปลี่ยนอะไร`,
          { ...vars, 'dist[u] + w': via },
          u,
          { active: edge },
        );
      }
    });
    push(
      [L.breakIf],
      changed
        ? `จบรอบ ${round} ยังมี dist ที่เปลี่ยน (changed = true) จึงไม่ break`
        : `จบรอบ ${round} ไม่มี dist ไหนเปลี่ยนเลย (changed = false) แปลว่านิ่งแล้ว break ออกจากลูปก่อนเวลา`,
      { round, changed },
      null,
    );
    if (!changed) break;
  }

  if (changed) {
    push(
      [L.tail, L.printCycle],
      'ออกจากลูปด้วย changed = true: รอบที่ N ยังลดได้อีก แปลว่ามีวงจรลบที่ไปถึงได้จากจุด 1 โปรแกรมพิมพ์ NEGATIVE CYCLE (ค่า dist ด้านบนจึงใช้ไม่ได้)',
      { changed, negativeCycle: true },
      null,
    );
  } else {
    push(
      [L.tail, L.printLoop, L.printInf, L.printDist],
      `changed = false: ไม่มีวงจรลบ dist คือระยะสั้นที่สุดจากจุด 1 โปรแกรมพิมพ์ dist ทุกจุด (จุดที่ยังเป็น INF คือไปไม่ถึง) เส้นสีเขียวคือเส้นทางที่ได้`,
      { changed, negativeCycle: false },
      null,
      { allSettled: true },
    );
  }
  return steps;
}

const bellmanFord: AlgorithmModule<BellmanFordInput, GraphView> = {
  code,
  inputFormat: INPUT_FORMAT,
  options: [],
  examples: [
    { name: 'Negative edge, no cycle', input: '4 5\n1 2 2\n1 3 5\n3 2 -4\n2 4 3\n3 4 7' },
    { name: 'Lesson: the cycle sums to 0', input: '4 4\n1 2 4\n2 3 -2\n3 4 3\n4 2 -1' },
    { name: 'Lesson: a negative cycle', input: '4 4\n1 2 4\n2 3 -2\n3 4 3\n4 2 -2' },
  ],
  parse,
  trace,
  Renderer: GraphRenderer,
};

export default bellmanFord;
