import type { AlgorithmModule, ParseError, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { arrayVar, queueVar } from '../../varShapes';
import { byLine, lineCountError, parseIntStrict, splitLines, tokens } from '../../parseUtil';
import GraphRenderer, { type GraphView } from '../../renderers/GraphRenderer';
import { GRAPH_LIMITS, buildAdj, graphView, layoutOf, oneIndexed, type GraphInput } from './graphInput';

export type BipartiteInput = Omit<GraphInput, 's'>;

// Copied verbatim from CP-Author/lessons/intermediate/05-graphs/graphs-bfs-dfs.md, "พรีวิว: แบ่งเป็นสองฝั่งได้ไหม (bipartite)". No change.
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

int main() {
  ios::sync_with_stdio(false);
  cin.tie(nullptr);
  int n, m;
  cin >> n >> m;
  vector<vector<int>> adj(n + 1);
  for (int i = 0; i < m; i++) {
    int u, v;
    cin >> u >> v;
    adj[u].push_back(v);
    adj[v].push_back(u);
  }
  vector<int> color(n + 1, -1);
  bool ok = true;
  for (int s = 1; s <= n && ok; s++) {
    if (color[s] != -1) continue;    // ก้อนใหม่ เริ่มระบายที่ s
    color[s] = 0;
    queue<int> q;
    q.push(s);
    while (!q.empty() && ok) {
      int u = q.front();
      q.pop();
      for (int v : adj[u]) {
        if (color[v] == -1) {
          color[v] = 1 - color[u];   // สีตรงข้าม
          q.push(v);
        } else if (color[v] == color[u]) {
          ok = false;                // สองฝั่งของเส้นสีเดียวกัน
        }
      }
    }
  }
  cout << (ok ? "YES" : "NO") << '\n';
}`;

const at = lineFinder(code, 'bipartite');
const outer = at('for (int s = 1; s <= n && ok; s++) {');
const loop = at('while (!q.empty() && ok) {', outer);
const forAdj = at('for (int v : adj[u]) {', loop);
const ifNew = at('if (color[v] == -1) {', forAdj);
const L = {
  colorDecl: at('vector<int> color(n + 1, -1);'),
  okDecl: at('bool ok = true;'),
  outer,
  skip: at('if (color[s] != -1) continue;', outer),
  colorS: at('color[s] = 0;', outer),
  qDecl: at('queue<int> q;', outer),
  pushS: at('q.push(s);', outer),
  loop,
  front: at('int u = q.front();', loop),
  pop: at('q.pop();', loop),
  forAdj,
  ifNew,
  paint: at('color[v] = 1 - color[u];', ifNew),
  pushV: at('q.push(v);', ifNew),
  elseIf: at('} else if (color[v] == color[u]) {', ifNew),
  fail: at('ok = false;', ifNew),
  print: at('cout << (ok ? "YES" : "NO")'),
};

const LIMITS = { n: GRAPH_LIMITS.n, m: GRAPH_LIMITS.m };
const INPUT_FORMAT =
  'First line "n m" (1 to 12 nodes, 0 to 30 edges), then m lines "u v" (undirected, nodes 1-indexed). Self-loops and parallel edges are allowed.';

function parse(text: string) {
  const lines = splitLines(text);
  if (lines.length === 0) return { ok: false as const, errors: [{ line: 1, message: 'Enter "n m" on the first line, then m lines of "u v".' }] };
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
  const edges: BipartiteInput['edges'] = [];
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
    const limit = { min: 1, max: n ?? LIMITS.n.max };
    const u = parseIntStrict(t[0], limit);
    const v = parseIntStrict(t[1], limit);
    const before = errors.length;
    if (u === null) errors.push({ line: lineNo, message: `The first endpoint must be a node from 1 to ${limit.max}.` });
    if (v === null) errors.push({ line: lineNo, message: `The second endpoint must be a node from 1 to ${limit.max}.` });
    if (errors.length === before && u !== null && v !== null) edges.push({ u, v });
  });
  if (errors.length > 0 || n === null) return { ok: false as const, errors: byLine(errors) };
  return { ok: true as const, value: { n, directed: false, edges } };
}

type NodeState = GraphView['nodes'][number]['state'];

function trace(input: BipartiteInput): Step<GraphView>[] {
  const { n } = input;
  const full: GraphInput = { ...input, s: 1 };
  const pos = layoutOf(full);
  const adj = buildAdj(full);
  const color: number[] = Array<number>(n + 1).fill(-1);
  const parentEdge: number[] = Array<number>(n + 1).fill(-1);
  const queue: number[] = [];
  const done = new Set<number>();
  let ok = true;
  const steps: Step<GraphView>[] = [];

  const push = (
    line: number[],
    narration: string,
    extra: Step<GraphView>['vars'],
    current: number | null,
    active: number | null = null,
    changed: number | null = null,
  ) => {
    const stateOf = (v: number): NodeState =>
      v === current ? 'current' : done.has(v) ? 'settled' : color[v] !== -1 ? 'frontier' : 'idle';
    const tree = new Set(parentEdge.filter((e) => e >= 0));
    steps.push({
      line,
      narration,
      vars: {
        ...extra,
        color: arrayVar(oneIndexed(color), { highlight: changed === null ? [] : [changed] }),
        q: queueVar(queue),
        ok,
      },
      view: graphView(
        full,
        pos,
        (id) => ({ state: stateOf(id), label: color[id] === -1 ? '' : String(color[id]) }),
        (i) => (i === active ? 'active' : tree.has(i) ? 'tree' : 'idle'),
      ),
    });
  };

  push(
    [L.colorDecl, L.okDecl],
    'เริ่มต้น: color ทุกจุดเป็น -1 (ยังไม่ระบาย) และ ok = true ตัวเลขใต้จุดคือสีที่ระบายแล้ว (0 หรือ 1)',
    {},
    null,
  );

  for (let s = 1; s <= n && ok; s++) {
    if (color[s] !== -1) {
      push([L.outer, L.skip], `s = ${s}: color[${s}] ระบายแล้ว (อยู่ในก้อนที่เคยทำไปแล้ว) ข้ามไป`, { s }, null);
      continue;
    }
    color[s] = 0;
    queue.push(s);
    push(
      [L.outer, L.skip, L.colorS, L.qDecl, L.pushS],
      `s = ${s} ยังไม่เคยระบาย แปลว่าเจอก้อนใหม่ จึงระบาย color[${s}] = 0 แล้วเริ่ม BFS จาก ${s} (ใส่ ${s} ลง queue)`,
      { s },
      null,
      null,
      s,
    );
    while (queue.length > 0 && ok) {
      const u = queue.shift() as number;
      push(
        [L.loop, L.front, L.pop],
        `หยิบ ${u} ออกจากหัว queue (color = ${color[u]}) ต่อไปไล่ดูเพื่อนบ้านของ ${u}`,
        { s, u },
        u,
      );
      for (const { to: v, edge } of adj[u]) {
        if (color[v] === -1) {
          color[v] = 1 - color[u];
          parentEdge[v] = edge;
          queue.push(v);
          push(
            [L.forAdj, L.ifNew, L.paint, L.pushV],
            `เพื่อนบ้าน ${v} ยังไม่ระบาย จึงระบายสีตรงข้ามกับ ${u}: color[${v}] = 1 - ${color[u]} = ${color[v]} แล้วใส่ ${v} ลง queue`,
            { s, u, v },
            u,
            edge,
            v,
          );
        } else if (color[v] === color[u]) {
          ok = false;
          push(
            [L.forAdj, L.ifNew, L.elseIf, L.fail],
            `เพื่อนบ้าน ${v} ระบายแล้วและสี ${color[v]} เท่ากับ ${u} เส้น ${u}-${v} มีสองฝั่งสีเดียวกัน จึงแบ่งสองฝั่งไม่ได้ ตั้ง ok = false`,
            { s, u, v },
            u,
            edge,
          );
        } else {
          push(
            [L.forAdj, L.ifNew, L.elseIf],
            `เพื่อนบ้าน ${v} ระบายแล้วและเป็นสี ${color[v]} คนละสีกับ ${u} (${color[u]}) ไม่มีปัญหา`,
            { s, u, v },
            u,
            edge,
          );
        }
      }
      done.add(u);
    }
  }

  push(
    [L.print],
    ok
      ? 'ทุกก้อนระบายสองสีได้โดยไม่มีเส้นไหนที่สองฝั่งสีเดียวกัน โปรแกรมพิมพ์ YES (กราฟเป็น bipartite = ไม่มีวงคี่)'
      : 'เจอเส้นที่สองฝั่งสีเดียวกัน โปรแกรมพิมพ์ NO (มีวงที่ยาวเป็นจำนวนคี่ แบ่งสองฝั่งไม่ได้)',
    { answer: ok ? 'YES' : 'NO' },
    null,
  );
  return steps;
}

const graphBipartite: AlgorithmModule<BipartiteInput, GraphView> = {
  code,
  inputFormat: INPUT_FORMAT,
  options: [],
  examples: [
    { name: 'Lesson: a 4-cycle (YES)', input: '4 4\n1 2\n2 3\n3 4\n4 1' },
    { name: 'Lesson: a triangle (NO)', input: '3 3\n1 2\n2 3\n3 1' },
    { name: 'Two components, one odd cycle', input: '7 7\n1 2\n2 3\n3 4\n4 1\n5 6\n6 7\n7 5' },
  ],
  parse,
  trace,
  Renderer: GraphRenderer,
};

export default graphBipartite;
