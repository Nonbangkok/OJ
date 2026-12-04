import type { AlgorithmModule, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { arrayVar, pairsVar } from '../../varShapes';
import GraphRenderer, { type GraphView } from '../../renderers/GraphRenderer';
import { layoutGraph } from '../../renderers/graphLayout';
import { LESSON_GRAPH, MST_INPUT_FORMAT, parseMst, type MstInput } from './mstParse';

// Copied verbatim from CP-Author/lessons/advanced/01-mst/mst.md ("Template: Prim กับ priority_queue"). No changes.
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

int main() {
  ios::sync_with_stdio(false);
  cin.tie(nullptr);
  int n, m;
  cin >> n >> m;
  vector<vector<pair<int, int>>> adj(n + 1);     // adj[u] = {(v, w), ...}
  for (int i = 0; i < m; i++) {
    int u, v, w;
    cin >> u >> v >> w;
    adj[u].push_back({v, w});
    adj[v].push_back({u, w});
  }

  vector<char> inTree(n + 1, 0);
  // min-heap ของ (ราคาเส้นที่จะใช้ต่อ, จุด)
  priority_queue<pair<int, int>, vector<pair<int, int>>, greater<>> pq;
  pq.push({0, 1});                               // เริ่มที่จุด 1 ด้วยราคา 0
  long long total = 0;
  int added = 0;
  while (!pq.empty()) {
    auto [w, u] = pq.top();
    pq.pop();
    if (inTree[u]) continue;                     // อยู่ในต้นไม้แล้ว เป็นของเก่า ข้ามไป
    inTree[u] = 1;
    total += w;
    added++;
    for (auto [v, c] : adj[u])
      if (!inTree[v]) pq.push({c, v});           // เส้นที่ข้ามจากต้นไม้ออกไป
  }
  if (added < n) cout << "DISCONNECTED\n";
  else cout << total << '\n';
}`;

const at = lineFinder(code, 'prim');
const L = (() => {
  const main = at('int main() {');
  const loop = at('while (!pq.empty())', main);
  return {
    readNM: at('cin >> n >> m;', main),
    adjDecl: at('vector<vector<pair<int, int>>> adj(n + 1);', main),
    readLoop: at('for (int i = 0; i < m; i++) {', main),
    readEdge: at('cin >> u >> v >> w;', main),
    pushFwd: at('adj[u].push_back({v, w});', main),
    pushBack: at('adj[v].push_back({u, w});', main),
    inTreeDecl: at('vector<char> inTree(n + 1, 0);', main),
    pqDecl: at('priority_queue<pair<int, int>', main),
    pushStart: at('pq.push({0, 1});', main),
    totalDecl: at('long long total = 0;', main),
    addedDecl: at('int added = 0;', main),
    loop,
    top: at('auto [w, u] = pq.top();', loop),
    pop: at('pq.pop();', loop),
    stale: at('if (inTree[u]) continue;', loop),
    mark: at('inTree[u] = 1;', loop),
    addTotal: at('total += w;', loop),
    addAdded: at('added++;', loop),
    neighbours: at('for (auto [v, c] : adj[u])', loop),
    pushEdge: at('if (!inTree[v]) pq.push({c, v});', loop),
    disconnected: at('if (added < n) cout << "DISCONNECTED', loop),
    printTotal: at("else cout << total << '\\n';", loop),
  };
})();

interface Entry {
  w: number;
  v: number;
  /** Index of the input edge that put it in the heap (-1 for the start entry). */
  edge: number;
}
const byHeap = (a: Entry, b: Entry) => a.w - b.w || a.v - b.v || a.edge - b.edge;

function trace(input: MstInput): Step<GraphView>[] {
  const { n, edges } = input;
  const pos = layoutGraph(n, edges.map((e) => [e.u - 1, e.v - 1]));
  // adj[u] = {(v, w)}, in the order the C++ pushes them; `edge` remembers which input edge it came from.
  const adj: { to: number; w: number; edge: number }[][] = Array.from({ length: n + 1 }, () => []);
  edges.forEach((e, i) => {
    adj[e.u].push({ to: e.v, w: e.w, edge: i });
    adj[e.v].push({ to: e.u, w: e.w, edge: i });
  });

  const inTree: number[] = Array<number>(n + 1).fill(0);
  const cost: number[] = Array<number>(n + 1).fill(0);
  let pq: Entry[] = [];
  let total = 0;
  let added = 0;
  const treeEdges = new Set<number>();
  const steps: Step<GraphView>[] = [];

  const push = (
    line: number[],
    narration: string,
    extra: Step<GraphView>['vars'],
    current: number | null,
    active: number | null = null,
    updated: number[] = [],
  ) => {
    const sorted = [...pq].sort(byHeap);
    const pending = (v: number): number | null => {
      const best = sorted.find((e) => e.v === v);
      return best ? best.w : null;
    };
    steps.push({
      line,
      narration,
      vars: {
        ...extra,
        inTree: arrayVar(inTree, { highlight: updated }),
        pq: pairsVar(sorted.map((e) => [e.w, e.v] as const)),
        total,
        added,
      },
      view: {
        directed: false,
        nodes: Array.from({ length: n }, (_, i) => {
          const id = i + 1;
          const wait = pending(id);
          return {
            id,
            x: pos[i].x,
            y: pos[i].y,
            // The cost that brought a node into the tree, or the cheapest edge waiting in the heap for it.
            label: inTree[id] ? String(cost[id]) : wait === null ? '' : String(wait),
            state: id === current ? 'current' : inTree[id] ? 'settled' : wait !== null ? 'frontier' : 'idle',
          };
        }),
        edges: edges.map((e, i) => ({ ...e, state: i === active ? 'active' : treeEdges.has(i) ? 'tree' : 'idle' })),
      },
    });
  };

  push(
    [L.readNM, L.adjDecl, L.readLoop, L.readEdge, L.pushFwd, L.pushBack],
    `อ่านกราฟ n = ${n}, m = ${edges.length} แล้วเก็บเป็น adj ทั้งสองทิศ (กราฟไม่มีทิศ จึง push ทั้ง adj[u] และ adj[v])`,
    { n, m: edges.length },
    null,
  );
  pq = [{ w: 0, v: 1, edge: -1 }];
  push(
    [L.inTreeDecl, L.pqDecl, L.pushStart, L.totalDecl, L.addedDecl],
    'ตั้ง inTree ทุกจุดเป็น 0 แล้วเริ่มที่จุด 1 ด้วยราคา 0: ใส่ (0, 1) ลง min-heap pq, total = 0, added = 0',
    {},
    null,
  );

  while (pq.length > 0) {
    pq.sort(byHeap);
    const top = pq.shift() as Entry;
    const { w, v: u, edge } = top;
    if (inTree[u]) {
      push(
        [L.loop, L.top, L.pop, L.stale],
        `หยิบ (${w}, ${u}) ออกจาก heap แต่จุด ${u} อยู่ในต้นไม้แล้ว เป็นของเก่า (เส้นราคา ${w} นี้ไปหาจุดที่ต่อไว้แล้ว) ข้ามไป`,
        { w, u },
        null,
        edge >= 0 ? edge : null,
      );
      continue;
    }
    push(
      [L.loop, L.top, L.pop, L.stale],
      `หยิบ (${w}, ${u}) ที่ราคาถูกที่สุดออกจาก heap จุด ${u} ยังไม่อยู่ในต้นไม้ จึงเอาเข้ามาได้`,
      { w, u },
      u,
      edge >= 0 ? edge : null,
    );
    inTree[u] = 1;
    cost[u] = w;
    if (edge >= 0) treeEdges.add(edge);
    total += w;
    added++;
    push(
      [L.mark, L.addTotal, L.addAdded],
      `เพิ่มจุด ${u} เข้าต้นไม้: inTree[${u}] = 1, total = ${total} (บวก ${w}), added = ${added}`
        + (edge >= 0 ? ' เส้นสีเขียวคือเส้นที่ใช้ต่อจุดนี้เข้ามา' : ' จุดเริ่มไม่ต้องใช้เส้น'),
      { w, u },
      u,
      null,
      [u],
    );
    for (const { to: v, w: c, edge: e } of adj[u]) {
      if (!inTree[v]) {
        pq.push({ w: c, v, edge: e });
        push(
          [L.neighbours, L.pushEdge],
          `ดูเส้น ${u}-${v} (ราคา ${c}): จุด ${v} ยังไม่อยู่ในต้นไม้ จึง push (${c}, ${v}) ลง heap (เป็นเส้นที่ข้ามจากต้นไม้ออกไป)`,
          { w, u, v, c },
          u,
          e,
        );
      } else {
        push(
          [L.neighbours, L.pushEdge],
          `ดูเส้น ${u}-${v} (ราคา ${c}): จุด ${v} อยู่ในต้นไม้แล้ว ไม่ push`,
          { w, u, v, c },
          u,
          e,
        );
      }
    }
  }

  if (added < n) {
    push(
      [L.loop, L.disconnected],
      `heap ว่างแล้ว แต่ added = ${added} น้อยกว่า n = ${n} จึงพิมพ์ DISCONNECTED เพราะจากจุด 1 ไปไม่ถึงทุกจุด (เส้นสีเขียวคือต้นไม้ของกลุ่มที่จุด 1 อยู่)`,
      { answer: 'DISCONNECTED' },
      null,
    );
  } else {
    push(
      [L.loop, L.disconnected, L.printTotal],
      `heap ว่างแล้ว added = ${added} = n จึงพิมพ์ total = ${total} เส้นสีเขียวคือต้นไม้ MST`,
      { answer: total },
      null,
    );
  }
  return steps;
}

const prim: AlgorithmModule<MstInput, GraphView> = {
  code,
  inputFormat: MST_INPUT_FORMAT,
  options: [],
  examples: [
    { name: 'The lesson graph (5 nodes, 7 edges)', input: LESSON_GRAPH },
    { name: 'Parallel edges and a self-loop', input: '6 9\n1 2 5\n1 2 2\n2 3 4\n3 3 1\n2 4 7\n3 4 3\n4 5 6\n5 6 1\n4 6 8' },
    { name: 'Not connected: DISCONNECTED', input: '5 4\n1 2 3\n2 3 1\n1 3 2\n4 5 6' },
  ],
  parse: (text) => parseMst(text),
  trace,
  Renderer: GraphRenderer,
};

export default prim;
