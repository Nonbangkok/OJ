import type { AlgorithmModule, ParseError, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { arrayVar, stackVar } from '../../varShapes';
import { byLine, lineCountError, parseIntStrict, splitLines, tokens } from '../../parseUtil';
import RootedTreeRenderer, { type RootedNodeState, type RootedTreeView } from '../../renderers/graphs/RootedTreeRenderer';
import { TREE_MAX_N, parentsOf, readTreeEdges, treeAdj, treeView, withUnusedZero, type TreeEdge } from './treeInput';

export interface TreeDfsInput {
  n: number;
  edges: TreeEdge[];
}

// Copied verbatim from CP-Author/lessons/intermediate/07-trees/tree-basics.md, "Template: ตั้งรากแบบไม่ใช้ recursion". No change.
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

int main() {
  ios::sync_with_stdio(false);
  cin.tie(nullptr);
  int n;
  cin >> n;
  vector<vector<int>> adj(n + 1);
  for (int i = 0; i < n - 1; i++) {
    int u, v;
    cin >> u >> v;
    adj[u].push_back(v);
    adj[v].push_back(u);
  }

  // 1) ให้ 1 เป็นราก: หา parent, depth และลำดับที่เจอ (order) ด้วย DFS ที่ใช้ stack เอง
  vector<int> parent(n + 1, 0), depth(n + 1, 0), order;
  order.reserve(n);
  vector<int> st = {1};              // parent[1] = 0 แปลว่าไม่มีพ่อ (ไม่มีจุดยอดหมายเลข 0)
  while (!st.empty()) {
    int u = st.back();
    st.pop_back();
    order.push_back(u);
    for (int v : adj[u]) {
      if (v == parent[u]) continue;  // อย่าเดินย้อนกลับไปหาพ่อ
      parent[v] = u;
      depth[v] = depth[u] + 1;
      st.push_back(v);
    }
  }

  // 2) เดิน order จากท้ายมาหัว: ลูกทุกตัวคิดเสร็จก่อนพ่อเสมอ
  vector<int> sz(n + 1, 1);
  for (int i = n - 1; i >= 1; i--) {
    int v = order[i];
    sz[parent[v]] += sz[v];
  }

  for (int v = 1; v <= n; v++)
    cout << v << ": parent " << parent[v] << ", depth " << depth[v] << ", size " << sz[v] << '\n';
}`;

const at = lineFinder(code, 'tree DFS');
const loop = at('while (!st.empty())');
const forAdj = at('for (int v : adj[u])', loop);
const foldLoop = at('for (int i = n - 1; i >= 1; i--)');
const L = {
  vectors: at('vector<int> parent(n + 1, 0), depth(n + 1, 0), order;'),
  reserve: at('order.reserve(n);'),
  stDecl: at('vector<int> st = {1};'),
  loop,
  back: at('int u = st.back();', loop),
  popBack: at('st.pop_back();', loop),
  orderPush: at('order.push_back(u);', loop),
  forAdj,
  skipParent: at('if (v == parent[u]) continue;', forAdj),
  setParent: at('parent[v] = u;', forAdj),
  setDepth: at('depth[v] = depth[u] + 1;', forAdj),
  pushV: at('st.push_back(v);', forAdj),
  szDecl: at('vector<int> sz(n + 1, 1);'),
  foldLoop,
  pickV: at('int v = order[i];', foldLoop),
  fold: at('sz[parent[v]] += sz[v];', foldLoop),
  printLoop: at('for (int v = 1; v <= n; v++)', foldLoop),
  print: at('cout << v << ": parent "', foldLoop),
};

const INPUT_FORMAT =
  `First line "n" (1 to ${TREE_MAX_N} nodes), then n - 1 lines "u v": the edges of a tree (connected, no cycle). The root is node 1.`;

function parse(text: string) {
  const lines = splitLines(text);
  if (lines.length === 0) return { ok: false as const, errors: [{ line: 1, message: 'Enter "n" on the first line, then n - 1 lines of "u v".' }] };
  const errors: ParseError[] = [];
  const head = tokens(lines[0]);
  const n = head.length === 1 ? parseIntStrict(head[0], { min: 1, max: TREE_MAX_N }) : null;
  if (head.length !== 1) errors.push({ line: 1, message: 'The first line must be "n" (one integer).' });
  else if (n === null) errors.push({ line: 1, message: `n must be an integer between 1 and ${TREE_MAX_N}.` });
  const rows = lines.slice(1);
  const countError = n === null ? null : lineCountError(n - 1, rows.length, 'edge');
  if (countError) errors.push(countError);
  const edges = readTreeEdges(n === null ? [] : rows.slice(0, n - 1), 2, n ?? 1, errors);
  if (errors.length > 0 || n === null) return { ok: false as const, errors: byLine(errors) };
  return { ok: true as const, value: { n, edges } };
}

function trace(input: TreeDfsInput): Step<RootedTreeView>[] {
  const { n, edges } = input;
  const adj = treeAdj(n, edges);
  const finalParent = parentsOf(n, adj);
  const parent = Array<number>(n + 1).fill(0);
  const depth = Array<number>(n + 1).fill(0);
  const sz = Array<number>(n + 1).fill(1);
  const found = new Set<number>([1]);
  const popped = new Set<number>();
  const finalSz = new Set<number>();
  const st: number[] = [1];
  const order: number[] = [];
  const steps: Step<RootedTreeView>[] = [];

  type Mark = { current?: number | null; target?: number | null; edge?: number | null; phase: 1 | 2 };
  const push = (line: number[], narration: string, extra: Step<RootedTreeView>['vars'], mark: Mark) => {
    const { current = null, target = null, edge = null, phase } = mark;
    const nodeState = (v: number): RootedNodeState => {
      if (v === current) return 'current';
      if (v === target) return 'target';
      if (phase === 2) return finalSz.has(v) ? 'settled' : 'idle';
      return popped.has(v) ? 'settled' : found.has(v) ? 'frontier' : 'idle';
    };
    steps.push({
      line,
      narration,
      vars: {
        ...extra,
        parent: arrayVar(withUnusedZero(parent)),
        depth: arrayVar(withUnusedZero(depth)),
        st: stackVar(st),
        order: arrayVar(order),
        ...(phase === 2 ? { sz: arrayVar(withUnusedZero(sz), { highlight: target === null ? [] : [target] }) } : {}),
      },
      view: treeView(n, {
        parent: finalParent,
        state: nodeState,
        label: (v) => (phase === 2 ? String(sz[v]) : found.has(v) ? String(depth[v]) : ''),
        edge: (child) => (child === edge ? 'active' : phase === 1 ? (found.has(child) ? 'tree' : 'idle') : finalSz.has(child) ? 'tree' : 'idle'),
        caption: phase === 1 ? 'number under a node = depth[v]' : 'number under a node = sz[v], the size of its subtree',
      }),
    });
  };

  push(
    [L.vectors, L.reserve, L.stDecl],
    'ขั้นที่ 1: ให้ 1 เป็นราก (parent[1] = 0 คือไม่มีพ่อ) แล้วใส่ 1 ลง stack ที่เราถือเอง (st) ตัวเลขใต้จุดคือ depth เส้นสีเขียวคือเส้นที่ตั้งรากแล้ว',
    {},
    { phase: 1 },
  );

  while (st.length > 0) {
    const u = st.pop() as number;
    order.push(u);
    popped.add(u);
    push(
      [L.loop, L.back, L.popBack, L.orderPush],
      `หยิบ ${u} จากบนสุดของ stack แล้วจดลง order (ลำดับที่ ${order.length}) ต่อไปดันลูกของ ${u} (เพื่อนบ้านที่ไม่ใช่ parent) ลง stack`,
      { u },
      { current: u, phase: 1 },
    );
    for (const v of adj[u]) {
      if (v === parent[u]) {
        push(
          [L.forAdj, L.skipParent],
          `เพื่อนบ้าน ${v} คือ parent[${u}] อย่าเดินย้อนกลับไปหาพ่อ ข้ามไป (ต้นไม้ไม่มีวง จึงไม่ต้องมี seen)`,
          { u, v },
          { current: u, edge: u, phase: 1 },
        );
        continue;
      }
      parent[v] = u;
      depth[v] = depth[u] + 1;
      st.push(v);
      found.add(v);
      push(
        [L.forAdj, L.skipParent, L.setParent, L.setDepth, L.pushV],
        `${v} คือลูกของ ${u}: ตั้ง parent[${v}] = ${u}, depth[${v}] = depth[${u}] + 1 = ${depth[v]} แล้วดัน ${v} ลง stack`,
        { u, v },
        { current: u, edge: v, phase: 1 },
      );
    }
  }

  // Leaves have their final size from the start; a node is final once every child has been folded in.
  const left = Array<number>(n + 1).fill(0);
  for (let v = 2; v <= n; v++) left[parent[v]]++;
  for (let v = 1; v <= n; v++) if (left[v] === 0) finalSz.add(v);
  push(
    [L.szDecl],
    'ขั้นที่ 2: ตั้ง sz ทุกจุดเป็น 1 (นับตัวเอง) แล้วจะเดิน order จากท้ายมาหัว ลูกทุกตัวคิดเสร็จก่อนพ่อเสมอ ใบ (leaf) ได้ค่าสุดท้ายแล้วตั้งแต่ตอนนี้ ตัวเลขใต้จุดเปลี่ยนเป็น sz',
    {},
    { phase: 2 },
  );

  for (let i = n - 1; i >= 1; i--) {
    const v = order[i];
    const p = parent[v];
    sz[p] += sz[v];
    left[p]--;
    if (left[p] === 0) finalSz.add(p);
    push(
      [L.foldLoop, L.pickV, L.fold],
      `i = ${i}: v = order[${i}] = ${v} บวกขนาดซับทรีของ ${v} เข้า parent ${p}: sz[${p}] += sz[${v}] ได้ sz[${p}] = ${sz[p]}${left[p] === 0 ? ` (ลูกของ ${p} ครบแล้ว ค่านี้เป็นค่าสุดท้าย)` : ''}`,
      { i, v, 'parent[v]': p },
      { current: v, target: p, edge: v, phase: 2 },
    );
  }

  push(
    [L.printLoop, L.print],
    `เสร็จทั้งสองขั้นใน O(N): โปรแกรมพิมพ์ parent, depth และ size ของทุกจุด ซับทรีของราก 1 มีขนาด ${sz[1]} = N เสมอ`,
    { answer: sz[1] },
    { phase: 2 },
  );
  return steps;
}

const treeDfs: AlgorithmModule<TreeDfsInput, RootedTreeView> = {
  code,
  inputFormat: INPUT_FORMAT,
  options: [],
  examples: [
    { name: 'Lesson tree (7 nodes)', input: '7\n1 2\n1 3\n3 4\n3 5\n5 6\n2 7' },
    { name: 'A long path', input: '6\n1 2\n2 3\n3 4\n4 5\n5 6' },
    { name: 'A wide tree (edges in any order)', input: '9\n4 1\n1 2\n3 1\n5 2\n6 2\n7 3\n8 3\n9 8' },
  ],
  parse,
  trace,
  Renderer: RootedTreeRenderer,
};

export default treeDfs;
