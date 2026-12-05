import type { AlgorithmModule, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { arrayVar, stackVar } from '../../varShapes';
import RootedTreeRenderer, { type RootedNodeState, type RootedTreeView } from '../../renderers/graphs/RootedTreeRenderer';
import { TREE_INPUT_FORMAT, parseTreeText, parentsOf, treeAdj, treeView, withUnusedZero, type TreeEdge } from './treeInput';

export interface TreeDpInput {
  n: number;
  edges: TreeEdge[];
}

// Copied verbatim from CP-Author/lessons/intermediate/07-trees/tree-basics.md, "Tree DP: ลูกตอบก่อน แล้วพ่อค่อยรวม" (the guard problem). No change.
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

  vector<int> parent(n + 1, 0), order;
  vector<int> st = {1};
  while (!st.empty()) {
    int u = st.back();
    st.pop_back();
    order.push_back(u);
    for (int v : adj[u])
      if (v != parent[u]) {
        parent[v] = u;
        st.push_back(v);
      }
  }

  // in[v]  = ยามน้อยสุดในซับทรีของ v เมื่อ v มียาม
  // out[v] = ยามน้อยสุดในซับทรีของ v เมื่อ v ไม่มียาม (ลูกทุกคนจึงต้องมียาม)
  vector<long long> in(n + 1, 1), out(n + 1, 0);
  for (int i = n - 1; i >= 0; i--) {
    int v = order[i];                // ลูกของ v คิดเสร็จหมดแล้ว
    int p = parent[v];
    if (p != 0) {
      in[p] += min(in[v], out[v]);   // p มียาม: ถนน p-v ปลอดภัยแล้ว v จะมีหรือไม่มีก็ได้
      out[p] += in[v];               // p ไม่มียาม: v ต้องมี
    }
  }
  cout << min(in[1], out[1]) << '\n';
}`;

const at = lineFinder(code, 'tree DP');
const loop = at('while (!st.empty())');
const forAdj = at('for (int v : adj[u])', loop);
const ifChild = at('if (v != parent[u]) {', forAdj);
const dpLoop = at('for (int i = n - 1; i >= 0; i--) {');
const L = {
  vectors: at('vector<int> parent(n + 1, 0), order;'),
  stDecl: at('vector<int> st = {1};'),
  loop,
  back: at('int u = st.back();', loop),
  popBack: at('st.pop_back();', loop),
  orderPush: at('order.push_back(u);', loop),
  forAdj,
  ifChild,
  setParent: at('parent[v] = u;', ifChild),
  pushV: at('st.push_back(v);', ifChild),
  inOutDecl: at('vector<long long> in(n + 1, 1), out(n + 1, 0);'),
  dpLoop,
  pickV: at('int v = order[i];', dpLoop),
  pickP: at('int p = parent[v];', dpLoop),
  ifP: at('if (p != 0) {', dpLoop),
  inFold: at('in[p] += min(in[v], out[v]);', dpLoop),
  outFold: at('out[p] += in[v];', dpLoop),
  print: at('cout << min(in[1], out[1])'),
};

function trace(input: TreeDpInput): Step<RootedTreeView>[] {
  const { n, edges } = input;
  const adj = treeAdj(n, edges);
  const finalParent = parentsOf(n, adj);
  const parent = Array<number>(n + 1).fill(0);
  const inn = Array<number>(n + 1).fill(1);
  const out = Array<number>(n + 1).fill(0);
  const found = new Set<number>([1]);
  const popped = new Set<number>();
  const finalNode = new Set<number>();
  const st: number[] = [1];
  const order: number[] = [];
  const steps: Step<RootedTreeView>[] = [];

  type Mark = { current?: number | null; target?: number | null; edge?: number | null; phase: 1 | 2 };
  const push = (line: number[], narration: string, extra: Step<RootedTreeView>['vars'], mark: Mark) => {
    const { current = null, target = null, edge = null, phase } = mark;
    steps.push({
      line,
      narration,
      vars: {
        ...extra,
        parent: arrayVar(withUnusedZero(parent)),
        st: stackVar(st),
        order: arrayVar(order),
        ...(phase === 2
          ? { in: arrayVar(withUnusedZero(inn), { highlight: target === null ? [] : [target] }), out: arrayVar(withUnusedZero(out), { highlight: target === null ? [] : [target] }) }
          : {}),
      },
      view: treeView(n, {
        parent: finalParent,
        state: (v): RootedNodeState => {
          if (v === current) return 'current';
          if (v === target) return 'target';
          if (phase === 2) return finalNode.has(v) ? 'settled' : 'idle';
          return popped.has(v) ? 'settled' : found.has(v) ? 'frontier' : 'idle';
        },
        label: (v) => (phase === 2 ? `${inn[v]}/${out[v]}` : found.has(v) && v !== 1 ? `p${parent[v]}` : ''),
        edge: (child) => (child === edge ? 'active' : phase === 1 ? (found.has(child) ? 'tree' : 'idle') : finalNode.has(child) ? 'tree' : 'idle'),
        caption: phase === 1 ? 'under a node: p = its parent' : 'under a node: in / out, the fewest guards in its subtree with / without a guard on it',
      }),
    });
  };

  push(
    [L.vectors, L.stDecl],
    'ขั้นที่ 1: ตั้งรากที่ 1 ด้วย stack ของเราเอง (เหมือนบท tree basics) เพื่อได้ parent และ order ที่ parent มาก่อนลูกเสมอ ตัวเลข p ใต้จุดคือ parent',
    {},
    { phase: 1 },
  );
  while (st.length > 0) {
    const u = st.pop() as number;
    order.push(u);
    popped.add(u);
    push(
      [L.loop, L.back, L.popBack, L.orderPush],
      `หยิบ ${u} จากบนสุดของ stack แล้วจดลง order (ลำดับที่ ${order.length}) ต่อไปดันลูกของ ${u} ลง stack`,
      { u },
      { current: u, phase: 1 },
    );
    for (const v of adj[u]) {
      if (v === parent[u]) {
        push([L.forAdj, L.ifChild], `เพื่อนบ้าน ${v} คือ parent[${u}] ไม่ใช่ลูก ข้ามไป`, { u, v }, { current: u, edge: u, phase: 1 });
        continue;
      }
      parent[v] = u;
      st.push(v);
      found.add(v);
      push(
        [L.forAdj, L.ifChild, L.setParent, L.pushV],
        `${v} คือลูกของ ${u}: ตั้ง parent[${v}] = ${u} แล้วดัน ${v} ลง stack`,
        { u, v },
        { current: u, edge: v, phase: 1 },
      );
    }
  }

  const left = Array<number>(n + 1).fill(0);
  for (let v = 2; v <= n; v++) left[parent[v]]++;
  for (let v = 1; v <= n; v++) if (left[v] === 0) finalNode.add(v);
  push(
    [L.inOutDecl],
    'ขั้นที่ 2: in[v] = ยามน้อยสุดในซับทรีของ v เมื่อ v มียาม (เริ่มที่ 1 คือตัว v เอง) out[v] = เมื่อ v ไม่มียาม (เริ่มที่ 0) ตัวเลขใต้จุดคือ in/out ใบ (leaf) ได้ค่าสุดท้ายแล้ว',
    {},
    { phase: 2 },
  );

  for (let i = n - 1; i >= 0; i--) {
    const v = order[i];
    const p = parent[v];
    if (p === 0) {
      push(
        [L.dpLoop, L.pickV, L.pickP, L.ifP],
        `i = ${i}: v = order[${i}] = ${v} เป็นราก p = parent[${v}] = 0 ไม่มีพ่อให้ส่งค่าขึ้นไป`,
        { i, v, p },
        { current: v, phase: 2 },
      );
      continue;
    }
    const before = [inn[p], out[p]];
    inn[p] += Math.min(inn[v], out[v]);
    out[p] += inn[v];
    left[p]--;
    if (left[p] === 0) finalNode.add(p);
    push(
      [L.dpLoop, L.pickV, L.pickP, L.ifP, L.inFold, L.outFold],
      `i = ${i}: v = ${v}, p = ${p} (ลูกของ ${p} คิดเสร็จแล้ว) ถ้า ${p} มียาม ${v} จะมีหรือไม่มีก็ได้: in[${p}] ${before[0]} + min(${inn[v]}, ${out[v]}) = ${inn[p]} ถ้า ${p} ไม่มียาม ${v} ต้องมี: out[${p}] ${before[1]} + in[${v}] = ${out[p]}`,
      { i, v, p },
      { current: v, target: p, edge: v, phase: 2 },
    );
  }

  const answer = Math.min(inn[1], out[1]);
  push(
    [L.print],
    `ราก 1 ได้ in = ${inn[1]}, out = ${out[1]} คำตอบคือ min = ${answer} ยามที่น้อยที่สุดที่ทำให้ทุกถนนมียามอย่างน้อยหนึ่งปลาย โปรแกรมพิมพ์ ${answer}`,
    { answer },
    { phase: 2 },
  );
  return steps;
}

const treeDp: AlgorithmModule<TreeDpInput, RootedTreeView> = {
  code,
  inputFormat: TREE_INPUT_FORMAT,
  options: [],
  examples: [
    { name: 'Lesson tree (7 nodes): 3 guards', input: '7\n1 2\n1 3\n3 4\n3 5\n5 6\n2 7' },
    { name: 'A path of five: 2 guards', input: '5\n1 2\n2 3\n3 4\n4 5' },
    { name: 'A star: one guard in the middle', input: '6\n1 2\n1 3\n1 4\n1 5\n1 6' },
  ],
  parse: parseTreeText,
  trace,
  Renderer: RootedTreeRenderer,
};

export default treeDp;
