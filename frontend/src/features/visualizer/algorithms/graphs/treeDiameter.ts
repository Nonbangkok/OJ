import type { AlgorithmModule, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { arrayVar, queueVar } from '../../varShapes';
import RootedTreeRenderer, { type RootedNodeState, type RootedTreeView } from '../../renderers/graphs/RootedTreeRenderer';
import { TREE_INPUT_FORMAT, parseTreeText, parentsOf, treeAdj, treeView, withUnusedZero, type TreeEdge } from './treeInput';

export interface TreeDiameterInput {
  n: number;
  edges: TreeEdge[];
}

// Copied verbatim from CP-Author/lessons/intermediate/07-trees/tree-basics.md, "Diameter: เส้นทางที่ยาวที่สุด". No change.
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

int n;
vector<vector<int>> adj;

// BFS จาก s: เติม dist ให้ทุกจุด แล้วคืนจุดที่ไกลจาก s ที่สุด
int farthest(int s, vector<int> &dist) {
  dist.assign(n + 1, -1);
  dist[s] = 0;
  queue<int> q;
  q.push(s);
  int best = s;
  while (!q.empty()) {
    int u = q.front();
    q.pop();
    if (dist[u] > dist[best]) best = u;
    for (int v : adj[u])
      if (dist[v] < 0) {
        dist[v] = dist[u] + 1;
        q.push(v);
      }
  }
  return best;
}

int main() {
  ios::sync_with_stdio(false);
  cin.tie(nullptr);
  cin >> n;
  adj.resize(n + 1);
  for (int i = 0; i < n - 1; i++) {
    int u, v;
    cin >> u >> v;
    adj[u].push_back(v);
    adj[v].push_back(u);
  }
  vector<int> dist;
  int a = farthest(1, dist);   // รอบที่ 1: จากจุดไหนก็ได้ ไปจุดที่ไกลที่สุด
  int b = farthest(a, dist);   // รอบที่ 2: จาก a ไปจุดที่ไกลที่สุด
  cout << "diameter " << dist[b] << " edges, from " << a << " to " << b << '\n';
}`;

const at = lineFinder(code, 'tree diameter');
const fn = at('int farthest(int s, vector<int> &dist) {');
const loop = at('while (!q.empty())', fn);
const forAdj = at('for (int v : adj[u])', loop);
const ifNew = at('if (dist[v] < 0) {', forAdj);
const mainFn = at('int main() {');
const L = {
  fn,
  assign: at('dist.assign(n + 1, -1);', fn),
  distSource: at('dist[s] = 0;', fn),
  qDecl: at('queue<int> q;', fn),
  pushS: at('q.push(s);', fn),
  bestDecl: at('int best = s;', fn),
  loop,
  front: at('int u = q.front();', loop),
  pop: at('q.pop();', loop),
  ifBest: at('if (dist[u] > dist[best]) best = u;', loop),
  forAdj,
  ifNew,
  setDist: at('dist[v] = dist[u] + 1;', ifNew),
  pushV: at('q.push(v);', ifNew),
  ret: at('return best;', fn),
  distDecl: at('vector<int> dist;', mainFn),
  callA: at('int a = farthest(1, dist);', mainFn),
  callB: at('int b = farthest(a, dist);', mainFn),
  print: at('cout << "diameter "', mainFn),
};

function trace(input: TreeDiameterInput): Step<RootedTreeView>[] {
  const { n, edges } = input;
  const adj = treeAdj(n, edges);
  const parent = parentsOf(n, adj);
  const steps: Step<RootedTreeView>[] = [];
  /** The drawing names an edge by its child; the child of {x, y} is the one whose parent is the other. */
  const childOf = (x: number, y: number): number => (parent[y] === x ? y : x);

  let dist: number[] = [];
  let source = 0;
  let best = 0;
  let queue: number[] = [];
  const done = new Set<number>();
  let treeEdges = new Set<number>();
  let pathEdges = new Set<number>();
  let result: number[] = [];

  const push = (line: number[], narration: string, extra: Step<RootedTreeView>['vars'], current: number | null, active: number | null, caption: string) => {
    steps.push({
      line,
      narration,
      vars: {
        ...extra,
        ...(dist.length > 0 ? { dist: arrayVar(withUnusedZero(dist), { highlight: best > 0 ? [best] : [] }) } : {}),
        q: queueVar(queue),
      },
      view: treeView(n, {
        parent,
        state: (v): RootedNodeState =>
          result.includes(v) ? 'result' : v === current ? 'current' : done.has(v) ? 'settled' : dist[v] >= 0 ? 'frontier' : 'idle',
        label: (v) => (dist.length > 0 && dist[v] >= 0 ? String(dist[v]) : ''),
        tag: (v) => (result.length > 0 ? (v === result[0] ? 'a' : v === result[1] ? 'b' : '') : [v === source ? 's' : '', v === best && best !== source ? 'best' : ''].filter(Boolean).join(', ')),
        edge: (child) => (child === active ? 'active' : pathEdges.has(child) || treeEdges.has(child) ? 'tree' : 'idle'),
        caption,
      }),
    });
  };

  const farthest = (s: number, callLine: number, who: string): number => {
    source = s;
    dist = Array<number>(n + 1).fill(-1);
    dist[s] = 0;
    queue = [s];
    best = s;
    done.clear();
    treeEdges = new Set();
    const cap = `number under a node = dist from s = ${s}`;
    push(
      [callLine, L.fn, L.assign, L.distSource, L.qDecl, L.pushS, L.bestDecl],
      `เรียก farthest(${s}, dist) ${who}: BFS จาก s = ${s} ตั้ง dist ทุกจุดเป็น -1 แล้ว dist[${s}] = 0, ใส่ ${s} ลง queue และ best = ${s} ตัวเลขใต้จุดคือ dist จาก s`,
      { s },
      null,
      null,
      cap,
    );
    while (queue.length > 0) {
      const u = queue.shift() as number;
      const improved = dist[u] > dist[best];
      if (improved) best = u;
      push(
        [L.loop, L.front, L.pop, L.ifBest],
        `หยิบ ${u} ออกจาก queue (dist = ${dist[u]})${improved ? ` ไกลกว่า best เดิม จึงตั้ง best = ${u}` : ` ไม่ไกลกว่า dist[best] = ${dist[best]} best ยังเป็น ${best}`}`,
        { u },
        u,
        null,
        cap,
      );
      for (const v of adj[u]) {
        if (dist[v] < 0) {
          dist[v] = dist[u] + 1;
          queue.push(v);
          treeEdges.add(childOf(u, v));
          push(
            [L.forAdj, L.ifNew, L.setDist, L.pushV],
            `เพื่อนบ้าน ${v} ยังเป็น -1 (เจอครั้งแรก) ตั้ง dist[${v}] = dist[${u}] + 1 = ${dist[v]} แล้วใส่ ${v} ต่อท้าย queue`,
            { u, v },
            u,
            childOf(u, v),
            cap,
          );
        } else {
          push(
            [L.forAdj, L.ifNew],
            `เพื่อนบ้าน ${v} มี dist = ${dist[v]} แล้ว (มันคือทางที่มาถึง ${u}) ข้ามไป`,
            { u, v },
            u,
            childOf(u, v),
            cap,
          );
        }
      }
      done.add(u);
    }
    push([L.ret], `queue ว่างแล้ว return best = ${best}: จุดที่ไกลจาก ${s} ที่สุด (dist = ${dist[best]})`, {}, null, null, cap);
    return best;
  };

  const a = farthest(1, L.callA, 'รอบที่ 1 (จากจุดไหนก็ได้ ที่นี่คือ 1)');
  push([L.callA], `a = ${a}: ปลายข้างหนึ่งของ diameter อยู่ที่ ${a} (จุดที่ไกลจาก 1 ที่สุด)`, { a }, null, null, `a = ${a}`);
  const b = farthest(a, L.callB, `รอบที่ 2 (จาก a = ${a})`);
  const diameter = dist[b];
  // The path a -> b is the BFS tree path from a: follow parents of the last BFS by distance.
  const walk = (x: number, y: number): number[] => {
    const path: number[] = [];
    let cur = y;
    while (cur !== x) {
      const prev = adj[cur].find((w) => dist[w] === dist[cur] - 1) as number;
      path.push(childOf(cur, prev));
      cur = prev;
    }
    return path;
  };
  pathEdges = new Set(walk(a, b));
  treeEdges = new Set();
  result = a === b ? [a] : [a, b];
  push(
    [L.print],
    `พิมพ์ diameter ${diameter} edges, from ${a} to ${b}: dist[b] = ${diameter} คือระยะที่ไกลที่สุดระหว่างสองจุดในต้นไม้ (เส้นสีเขียวคือทางจาก a ไป b)`,
    { a, b, diameter },
    null,
    null,
    `diameter = ${diameter} edges, from ${a} to ${b}`,
  );
  return steps;
}

const treeDiameter: AlgorithmModule<TreeDiameterInput, RootedTreeView> = {
  code,
  inputFormat: TREE_INPUT_FORMAT,
  options: [],
  examples: [
    { name: 'Lesson tree (7 nodes)', input: '7\n1 2\n1 3\n3 4\n3 5\n5 6\n2 7' },
    { name: 'A path (the answer is the whole path)', input: '6\n1 2\n2 3\n3 4\n4 5\n5 6' },
    { name: 'A star with one long arm', input: '8\n1 2\n1 3\n1 4\n4 5\n5 6\n6 7\n7 8' },
  ],
  parse: parseTreeText,
  trace,
  Renderer: RootedTreeRenderer,
};

export default treeDiameter;
