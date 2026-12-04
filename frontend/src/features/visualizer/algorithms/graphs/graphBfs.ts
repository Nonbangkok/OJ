import type { AlgorithmModule, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { arrayVar, queueVar } from '../../varShapes';
import GraphRenderer, { type GraphView } from '../../renderers/GraphRenderer';
import {
  GRAPH_INPUT_FORMAT,
  GRAPH_OPTIONS,
  buildAdj,
  graphView,
  layoutOf,
  oneIndexed,
  parseGraph,
  withDirection,
  type GraphInput,
} from './graphInput';

// Copied verbatim from CP-Author/lessons/intermediate/05-graphs/graphs-bfs-dfs.md, "Template: ระยะทาง (จำนวนเส้น) จาก s
// ไปทุกจุด". No change; the directed variant only swaps the `adj[v].push_back(u);` line for a comment (see codeFor).
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

int main() {
  ios::sync_with_stdio(false);
  cin.tie(nullptr);
  int n, m, s;
  cin >> n >> m >> s;
  vector<vector<int>> adj(n + 1);
  for (int i = 0; i < m; i++) {
    int u, v;
    cin >> u >> v;
    adj[u].push_back(v);
    adj[v].push_back(u);
  }
  vector<int> dist(n + 1, -1);     // -1 = ยังไปไม่ถึง (ใช้แทน seen ได้ด้วย)
  queue<int> q;
  dist[s] = 0;
  q.push(s);
  while (!q.empty()) {
    int u = q.front();
    q.pop();
    for (int v : adj[u]) {
      if (dist[v] == -1) {         // เจอครั้งแรก = ทางที่สั้นที่สุด
        dist[v] = dist[u] + 1;
        q.push(v);
      }
    }
  }
  for (int v = 1; v <= n; v++) cout << dist[v] << " \n"[v == n];
}`;

const at = lineFinder(code, 'graph BFS');
const loop = at('while (!q.empty())');
const forNeighbour = at('for (int v : adj[u])', loop);
const ifNew = at('if (dist[v] == -1)', forNeighbour);
const L = {
  distDecl: at('vector<int> dist(n + 1, -1);'),
  qDecl: at('queue<int> q;'),
  distSource: at('dist[s] = 0;'),
  pushSource: at('q.push(s);'),
  loop,
  front: at('int u = q.front();', loop),
  pop: at('q.pop();', loop),
  forNeighbour,
  ifNew,
  setDist: at('dist[v] = dist[u] + 1;', ifNew),
  pushV: at('q.push(v);', ifNew),
  print: at('for (int v = 1; v <= n; v++) cout', loop),
};

type NodeState = GraphView['nodes'][number]['state'];

function trace(input: GraphInput): Step<GraphView>[] {
  const { n, s } = input;
  const pos = layoutOf(input);
  const adj = buildAdj(input);
  const dist: number[] = Array<number>(n + 1).fill(-1);
  const parentEdge: number[] = Array<number>(n + 1).fill(-1);
  const queue: number[] = [];
  const done = new Set<number>();
  const order: number[] = [];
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
      v === current ? 'current' : done.has(v) ? 'settled' : dist[v] !== -1 ? 'frontier' : 'idle';
    const tree = new Set(parentEdge.filter((e) => e >= 0));
    steps.push({
      line,
      narration,
      vars: {
        ...extra,
        dist: arrayVar(oneIndexed(dist), {
          highlight: changed === null ? [] : [changed],
          marks: { u: typeof extra.u === 'number' ? extra.u : null, v: typeof extra.v === 'number' ? extra.v : null },
        }),
        q: queueVar(queue),
        order: arrayVar(order),
      },
      view: graphView(
        input,
        pos,
        (id) => ({ state: stateOf(id), label: String(dist[id]) }),
        (i) => (i === active ? 'active' : tree.has(i) ? 'tree' : 'idle'),
      ),
    });
  };

  dist[s] = 0;
  queue.push(s);
  push(
    [L.distDecl, L.qDecl, L.distSource, L.pushSource],
    `เริ่มต้น: dist ทุกจุดเป็น -1 (ยังไปไม่ถึง) ยกเว้นจุดเริ่ม ${s} ที่ dist = 0 แล้วใส่ ${s} ลง queue`,
    { s },
    null,
  );

  while (queue.length > 0) {
    const u = queue.shift() as number;
    order.push(u);
    push(
      [L.loop, L.front, L.pop],
      `หยิบ ${u} ออกจากหัว queue (dist[${u}] = ${dist[u]}) จุดที่ออกจาก queue ก่อนคือชั้นที่ตื้นกว่าเสมอ ต่อไปไล่ดูเพื่อนบ้านของ ${u}`,
      { u },
      u,
    );
    for (const { to: v, edge } of adj[u]) {
      const vars = { u, v };
      if (dist[v] === -1) {
        dist[v] = dist[u] + 1;
        parentEdge[v] = edge;
        queue.push(v);
        push(
          [L.forNeighbour, L.ifNew, L.setDist, L.pushV],
          `เพื่อนบ้าน ${v} ยังเป็น -1 แปลว่าเจอครั้งแรก (ทางที่สั้นที่สุด) จึงตั้ง dist[${v}] = dist[${u}] + 1 = ${dist[v]} แล้วใส่ ${v} ต่อท้าย queue`,
          vars,
          u,
          edge,
          v,
        );
      } else {
        push(
          [L.forNeighbour, L.ifNew],
          `เพื่อนบ้าน ${v} มี dist = ${dist[v]} แล้ว (เจอไปก่อนหน้านี้) ไม่ต้องทำอะไรเพิ่ม`,
          vars,
          u,
          edge,
        );
      }
    }
    done.add(u);
  }

  const reached = order.length;
  push(
    [L.loop, L.print],
    `queue ว่างแล้ว จบการทำงาน dist[v] คือจำนวนเส้นที่น้อยที่สุดจากจุด ${s} ส่วนจุดที่ยังเป็น -1 คือไปไม่ถึง (ไปถึง ${reached} จาก ${n} จุด) เส้นสีเขียวคือเส้นที่พาเข้ามาเจอแต่ละจุดครั้งแรก`,
    { answer: oneIndexed(dist).slice(1).join(' ') },
    null,
  );
  return steps;
}

const graphBfs: AlgorithmModule<GraphInput, GraphView> = {
  code,
  codeFor: (options) => withDirection(code, options.graph === 'directed'),
  inputFormat: GRAPH_INPUT_FORMAT,
  options: GRAPH_OPTIONS,
  examples: [
    { name: 'Lesson graph, start at 1', input: '7 6 1\n1 2\n1 3\n2 4\n3 4\n4 5\n6 7' },
    { name: 'Two ways to the same node', input: '6 7 1\n1 2\n1 3\n2 4\n3 4\n4 5\n3 6\n5 6' },
    { name: 'Directed, a node nobody reaches', input: '6 6 1\n1 2\n1 3\n2 4\n3 4\n4 5\n6 3', options: { graph: 'directed' } },
  ],
  parse: parseGraph,
  trace,
  Renderer: GraphRenderer,
};

export default graphBfs;
