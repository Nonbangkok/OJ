import type { AlgorithmModule, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { arrayVar } from '../../varShapes';
import { layoutGraph } from '../../renderers/graphLayout';
import type { GraphView } from '../../renderers/GraphRenderer';
import { depthOfForest } from '../../renderers/advanced/DsuForest';
import KruskalRenderer, { type KruskalView, type SortedEdgeState } from '../../renderers/advanced/KruskalRenderer';
import { LESSON_GRAPH, MST_INPUT_FORMAT, parseMst, type MstInput } from './mstParse';

// Copied verbatim from CP-Author/lessons/advanced/01-mst/mst.md ("Template: Kruskal + DSU พิมพ์ราคารวมและหมายเลขเส้นที่เลือก"). No changes.
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

struct DSU {
  vector<int> parent, sz;
  DSU(int n) : parent(n + 1), sz(n + 1, 1) {
    iota(parent.begin(), parent.end(), 0);       // ตอนแรกทุกจุดเป็นหัวหน้าของตัวเอง
  }
  int find(int x) {
    if (parent[x] == x) return x;
    return parent[x] = find(parent[x]);          // path compression: ชี้ตรงไปหาหัวหน้าเลย
  }
  bool unite(int a, int b) {
    a = find(a);
    b = find(b);
    if (a == b) return false;                    // อยู่กลุ่มเดียวกันแล้ว (ต่อแล้วจะเกิดวง)
    if (sz[a] < sz[b]) swap(a, b);               // union by size: กลุ่มเล็กไปเกาะกลุ่มใหญ่
    parent[b] = a;
    sz[a] += sz[b];
    return true;
  }
};

int main() {
  ios::sync_with_stdio(false);
  cin.tie(nullptr);
  int n, m;
  cin >> n >> m;
  vector<array<int, 4>> edges(m);                // {w, u, v, หมายเลขเส้น}
  for (int i = 0; i < m; i++) {
    cin >> edges[i][1] >> edges[i][2] >> edges[i][0];
    edges[i][3] = i + 1;
  }
  sort(edges.begin(), edges.end());              // เรียงจากถูกไปแพง (เทียบ w ก่อน)

  DSU dsu(n);
  long long total = 0;
  vector<int> chosen;
  for (auto [w, u, v, id] : edges) {
    if (dsu.unite(u, v)) {                       // คนละกลุ่ม: หยิบเส้นนี้
      total += w;
      chosen.push_back(id);
      if ((int)chosen.size() == n - 1) break;    // ครบ N - 1 เส้นแล้ว หยุดได้
    }
  }
  sort(chosen.begin(), chosen.end());
  cout << total << '\n';
  for (int id : chosen) cout << id << ' ';
  cout << '\n';
}`;

const at = lineFinder(code, 'kruskal');
const L = (() => {
  const ctor = at('DSU(int n) : parent(n + 1), sz(n + 1, 1) {');
  const findFn = at('int find(int x) {');
  const uniteFn = at('bool unite(int a, int b) {');
  const main = at('int main() {');
  const loop = at('for (auto [w, u, v, id] : edges)', main);
  const tail = at('sort(chosen.begin(), chosen.end());', loop);
  return {
    ctor,
    iota: at('iota(parent.begin(), parent.end(), 0);', ctor),
    findFn,
    findBase: at('if (parent[x] == x) return x;', findFn),
    findCompress: at('return parent[x] = find(parent[x]);', findFn),
    uniteFn,
    findA: at('a = find(a);', uniteFn),
    findB: at('b = find(b);', uniteFn),
    sameGroup: at('if (a == b) return false;', uniteFn),
    swap: at('if (sz[a] < sz[b]) swap(a, b);', uniteFn),
    setParent: at('parent[b] = a;', uniteFn),
    addSize: at('sz[a] += sz[b];', uniteFn),
    retTrue: at('return true;', uniteFn),
    readNM: at('cin >> n >> m;', main),
    edgesDecl: at('vector<array<int, 4>> edges(m);', main),
    readLoop: at('for (int i = 0; i < m; i++) {', main),
    readEdge: at('cin >> edges[i][1] >> edges[i][2] >> edges[i][0];', main),
    setId: at('edges[i][3] = i + 1;', main),
    sort: at('sort(edges.begin(), edges.end());', main),
    dsuDecl: at('DSU dsu(n);', main),
    totalDecl: at('long long total = 0;', main),
    chosenDecl: at('vector<int> chosen;', main),
    loop,
    unite: at('if (dsu.unite(u, v)) {', loop),
    addTotal: at('total += w;', loop),
    push: at('chosen.push_back(id);', loop),
    stop: at('if ((int)chosen.size() == n - 1) break;', loop),
    tail,
    printTotal: at("cout << total << '\\n';", tail),
    printIds: at('for (int id : chosen) cout << id << \' \';', tail),
  };
})();

type EdgeRow = { w: number; u: number; v: number; id: number };

function trace(input: MstInput): Step<KruskalView>[] {
  const { n, edges } = input;
  const pos = layoutGraph(n, edges.map((e) => [e.u - 1, e.v - 1]));
  // std::sort on array<int, 4> {w, u, v, id}: lexicographic.
  const rows: EdgeRow[] = edges.map((e, i) => ({ w: e.w, u: e.u, v: e.v, id: i + 1 }));
  const sortedRows = [...rows].sort((a, b) => a.w - b.w || a.u - b.u || a.v - b.v || a.id - b.id);

  const parent: number[] = Array.from({ length: n + 1 }, (_, i) => i);
  const sz: number[] = Array<number>(n + 1).fill(1);
  const edgeState: SortedEdgeState[] = Array<SortedEdgeState>(edges.length).fill('pending');
  let total = 0;
  const chosen: number[] = [];
  const steps: Step<KruskalView>[] = [];

  // The root of x without touching the tree (for drawing only).
  const rootOf = (x: number): number => {
    let y = x;
    while (parent[y] !== y) y = parent[y];
    return y;
  };
  const sizeOfGroup = (x: number): number => sz[rootOf(x)];

  /** find(x) as the C++ runs it: returns the root and the nodes it walked through, rewriting parent[] for path compression. */
  const find = (x: number): { root: number; path: number[]; rewired: number[] } => {
    const path = [x];
    while (parent[path[path.length - 1]] !== path[path.length - 1]) path.push(parent[path[path.length - 1]]);
    const root = path[path.length - 1];
    const rewired: number[] = [];
    for (const node of path) {
      if (node !== root && parent[node] !== root) {
        parent[node] = root;
        rewired.push(node);
      }
    }
    return { root, path, rewired };
  };

  interface Focus {
    current: EdgeRow | null;
    path?: number[];
    root?: number | null;
    hot?: number[];
    a?: number;
    b?: number;
  }
  const push = (line: number[], narration: string, extra: Step<KruskalView>['vars'], focus: Focus) => {
    const cur = focus.current;
    const endpoints = cur ? [cur.u, cur.v] : [];
    const graph: GraphView = {
      directed: false,
      nodes: Array.from({ length: n }, (_, i) => {
        const id = i + 1;
        return {
          id,
          x: pos[i].x,
          y: pos[i].y,
          label: `r${rootOf(id)}`,
          state: endpoints.includes(id) ? 'current' : sizeOfGroup(id) > 1 ? 'settled' : 'idle',
        };
      }),
      edges: edges.map((e, i) => ({
        ...e,
        state: cur && cur.id === i + 1 ? 'active' : edgeState[i] === 'accepted' ? 'tree' : 'idle',
      })),
    };
    steps.push({
      line,
      narration,
      vars: {
        ...extra,
        parent: arrayVar(parent, { highlight: focus.hot ?? [], marks: { a: focus.a, b: focus.b } }),
        sz: arrayVar(sz),
        total,
        chosen: arrayVar(chosen),
      },
      view: {
        graph,
        sorted: sortedRows.map((r) => ({
          id: r.id,
          u: r.u,
          v: r.v,
          w: r.w,
          state: cur && cur.id === r.id ? 'current' : edgeState[r.id - 1],
        })),
        forest: {
          parent: [...parent],
          path: focus.path ?? [],
          root: focus.root ?? null,
          hot: focus.hot ?? [],
        },
      },
    });
  };

  push(
    [L.readNM, L.edgesDecl, L.readLoop, L.readEdge, L.setId],
    `อ่านกราฟ n = ${n}, m = ${edges.length} แล้วเก็บแต่ละเส้นใน edges เป็น {w, u, v, หมายเลขเส้น} (หมายเลขนับจาก 1 ตามลำดับใน input)`,
    { n, m: edges.length },
    { current: null },
  );
  push(
    [L.sort],
    `sort(edges) เรียงจากถูกไปแพง (เทียบ w ก่อน): ${sortedRows.map((r) => `#${r.id}(${r.w})`).join(' ') || 'ไม่มีเส้นเลย'}`,
    {},
    { current: null },
  );
  push(
    [L.dsuDecl, L.ctor, L.iota, L.totalDecl, L.chosenDecl],
    `สร้าง DSU ${n} จุด: parent[i] = i (iota) ทุกจุดเป็นหัวหน้าของตัวเอง และ sz[i] = 1 แล้วตั้ง total = 0 กับ chosen ว่าง`,
    {},
    { current: null },
  );

  let stopped = false;
  for (const cur of sortedRows) {
    const { w, u, v, id } = cur;
    const edgeVars = { w, u, v, id };
    push(
      [L.loop, L.unite, L.uniteFn],
      `หยิบเส้น #${id} (${u}-${v}, w = ${w}) ตามลำดับที่เรียงแล้ว แล้วเรียก dsu.unite(${u}, ${v}) เพื่อถามว่าสองจุดนี้อยู่คนละกลุ่มไหม`,
      edgeVars,
      { current: cur },
    );

    const fa = find(u);
    const aLines = fa.path.length > 1 ? [L.findA, L.findFn, L.findBase, L.findCompress] : [L.findA, L.findFn, L.findBase];
    push(
      aLines,
      `a = find(${u}): ${
        fa.path.length === 1
          ? `${u} เป็นหัวหน้าของกลุ่มอยู่แล้ว`
          : `เดินจาก ${fa.path.join(' -> ')} ไปถึงหัวหน้า ${fa.root}`
      }${
        fa.rewired.length > 0
          ? ` และทำ path compression: ให้ ${fa.rewired.join(', ')} ชี้ตรงไปหา ${fa.root} เลย`
          : fa.path.length > 1 ? ' (ทุกจุดบนทางชี้หาหัวหน้าตรง ๆ อยู่แล้ว path compression เลยไม่ต้องแก้อะไร)' : ''
      }`,
      { ...edgeVars, a: fa.root },
      { current: cur, path: fa.path, root: fa.root, hot: fa.rewired, a: fa.root },
    );

    const fb = find(v);
    const bLines = fb.path.length > 1 ? [L.findB, L.findFn, L.findBase, L.findCompress] : [L.findB, L.findFn, L.findBase];
    push(
      bLines,
      `b = find(${v}): ${
        fb.path.length === 1
          ? `${v} เป็นหัวหน้าของกลุ่มอยู่แล้ว`
          : `เดินจาก ${fb.path.join(' -> ')} ไปถึงหัวหน้า ${fb.root}`
      }${
        fb.rewired.length > 0
          ? ` และทำ path compression: ให้ ${fb.rewired.join(', ')} ชี้ตรงไปหา ${fb.root} เลย`
          : fb.path.length > 1 ? ' (ทุกจุดบนทางชี้หาหัวหน้าตรง ๆ อยู่แล้ว path compression เลยไม่ต้องแก้อะไร)' : ''
      }`,
      { ...edgeVars, a: fa.root, b: fb.root },
      { current: cur, path: fb.path, root: fb.root, hot: fb.rewired, a: fa.root, b: fb.root },
    );

    let a = fa.root;
    let b = fb.root;
    if (a === b) {
      edgeState[id - 1] = 'rejected';
      push(
        [L.sameGroup],
        `a == b == ${a}: ${u} กับ ${v} อยู่กลุ่มเดียวกันแล้ว ถ้าต่อเส้น #${id} จะเกิดวง unite คืน false ข้ามเส้นนี้`,
        { ...edgeVars, a, b },
        { current: cur, root: a, a, b },
      );
      continue;
    }

    const swapped = sz[a] < sz[b];
    const sizeA = sz[a];
    const sizeB = sz[b];
    if (swapped) [a, b] = [b, a];
    parent[b] = a;
    sz[a] += sz[b];
    edgeState[id - 1] = 'accepted';
    push(
      [L.swap, L.setParent, L.addSize, L.retTrue],
      `a = ${fa.root}, b = ${fb.root} คนละกลุ่ม: sz[${fa.root}] = ${sizeA}, sz[${fb.root}] = ${sizeB} `
        + (swapped ? `กลุ่มของ ${fa.root} เล็กกว่า จึง swap` : 'ไม่ต้อง swap')
        + ` (union by size: กลุ่มเล็กไปเกาะกลุ่มใหญ่) แล้ว parent[${b}] = ${a}, sz[${a}] = ${sz[a]} unite คืน true`,
      { ...edgeVars, a, b },
      { current: cur, root: a, hot: [b], a, b },
    );

    total += w;
    chosen.push(id);
    const done = chosen.length === n - 1;
    push(
      [L.unite, L.addTotal, L.push, L.stop],
      `หยิบเส้น #${id}: total = ${total}, chosen = [${chosen.join(', ')}]`
        + (done ? ` ครบ n - 1 = ${n - 1} เส้นแล้ว break ออกจากลูป` : ` ยังไม่ครบ n - 1 = ${n - 1} เส้น ไปเส้นถัดไป`),
      edgeVars,
      { current: cur },
    );
    if (done) {
      stopped = true;
      break;
    }
  }

  const complete = chosen.length === n - 1;
  const sortedIds = [...chosen].sort((x, y) => x - y);
  push(
    [L.tail, L.printTotal, L.printIds],
    `${stopped ? 'หยุดเพราะครบแล้ว' : 'ไล่ครบทุกเส้นแล้ว'} sort(chosen) แล้วพิมพ์ total = ${total} ตามด้วยหมายเลขเส้น: ${sortedIds.join(' ') || '(ไม่มี)'}`
      + (complete ? ' เส้นสีเขียวคือต้นไม้ MST' : ` ได้แค่ ${chosen.length} เส้น ไม่ครบ n - 1 = ${n - 1} เพราะกราฟนี้ไม่เชื่อมกัน เส้นสีเขียวคือป่าที่หาเจอ`),
    { answer: total },
    { current: null },
  );
  // View-only: the forest keeps the room of its deepest step all trace long (DsuForest's depth reserve).
  const depth = Math.max(0, ...steps.map((st) => depthOfForest(st.view.forest.parent)));
  return steps.map((st) => ({ ...st, view: { ...st.view, forest: { ...st.view.forest, depth } } }));
}

const kruskalDsu: AlgorithmModule<MstInput, KruskalView> = {
  code,
  inputFormat: MST_INPUT_FORMAT,
  options: [],
  examples: [
    { name: 'The lesson graph (5 nodes, 7 edges)', input: LESSON_GRAPH },
    { name: 'A self-loop, then a path compression', input: '6 8\n1 2 1\n3 4 1\n1 3 2\n2 2 1\n4 5 3\n1 4 5\n1 2 7\n5 6 6' },
    { name: 'Not connected: two groups', input: '6 5\n1 2 2\n2 3 4\n1 3 1\n4 5 7\n5 6 3' },
  ],
  parse: (text) => parseMst(text),
  trace,
  Renderer: KruskalRenderer,
};

export default kruskalDsu;
