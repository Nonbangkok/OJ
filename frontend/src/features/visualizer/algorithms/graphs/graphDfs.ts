import type { AlgorithmModule, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { arrayVar, stackVar } from '../../varShapes';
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

// Copied verbatim from CP-Author/lessons/intermediate/05-graphs/graphs-bfs-dfs.md, "Template: นับจำนวนจุดที่ไปถึงได้จากจุด
// s (recursive)". No change; the directed variant only swaps the `adj[v].push_back(u);` line for a comment (see codeFor).
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

vector<vector<int>> adj;
vector<char> seen;

int dfs(int u) {           // คืนจำนวนจุดที่เพิ่งได้ไปเยือนจาก u
  seen[u] = 1;
  int count = 1;
  for (int v : adj[u])
    if (!seen[v]) count += dfs(v);
  return count;
}

int main() {
  ios::sync_with_stdio(false);
  cin.tie(nullptr);
  int n, m, s;
  cin >> n >> m >> s;
  adj.assign(n + 1, {});
  seen.assign(n + 1, 0);
  for (int i = 0; i < m; i++) {
    int u, v;
    cin >> u >> v;
    adj[u].push_back(v);
    adj[v].push_back(u);
  }
  cout << dfs(s) << '\n';
}`;

const at = lineFinder(code, 'graph DFS');
const fnDef = at('int dfs(int u) {');
const L = {
  fnDef,
  seenSet: at('seen[u] = 1;', fnDef),
  countInit: at('int count = 1;', fnDef),
  forAdj: at('for (int v : adj[u])', fnDef),
  ifRec: at('if (!seen[v]) count += dfs(v);', fnDef),
  ret: at('return count;', fnDef),
  seenAssign: at('seen.assign(n + 1, 0);'),
  call: at("cout << dfs(s) << '\\n';"),
};

type NodeState = GraphView['nodes'][number]['state'];

function trace(input: GraphInput): Step<GraphView>[] {
  const { n, s } = input;
  const pos = layoutOf(input);
  const adj = buildAdj(input);
  const seen: number[] = Array<number>(n + 1).fill(0);
  const visitNo: number[] = Array<number>(n + 1).fill(0);
  const parentEdge: number[] = Array<number>(n + 1).fill(-1);
  const callStack: number[] = [];
  const finished = new Set<number>();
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
      v === current ? 'current' : callStack.includes(v) ? 'frontier' : finished.has(v) ? 'settled' : 'idle';
    const tree = new Set(parentEdge.filter((e) => e >= 0));
    steps.push({
      line,
      narration,
      vars: {
        ...extra,
        seen: arrayVar(oneIndexed(seen), { highlight: changed === null ? [] : [changed] }),
        callStack: stackVar(callStack),
        order: arrayVar(order),
      },
      view: graphView(
        input,
        pos,
        (id) => ({ state: stateOf(id), label: visitNo[id] === 0 ? '' : String(visitNo[id]) }),
        (i) => (i === active ? 'active' : tree.has(i) ? 'tree' : 'idle'),
      ),
    });
  };

  push(
    [L.seenAssign, L.call],
    `main อ่านกราฟเสร็จแล้ว (seen ทุกจุดเป็น 0) แล้วเรียก dfs(${s}) จุดเริ่มคือ ${s} ตัวเลขใต้จุดคือลำดับที่ DFS ไปเจอ`,
    { s },
    null,
  );

  const dfs = (u: number): number => {
    seen[u] = 1;
    order.push(u);
    visitNo[u] = order.length;
    callStack.push(u);
    let count = 1;
    push(
      [L.fnDef, L.seenSet, L.countInit],
      `เข้า dfs(${u}): ตั้ง seen[${u}] = 1 แล้วเริ่มนับ count = 1 (นับตัวมันเอง) ตอนนี้ stack ของ recursion ลึก ${callStack.length} ชั้น`,
      { u, count },
      u,
      null,
      u,
    );
    for (const { to: v, edge } of adj[u]) {
      if (seen[v] === 1) {
        push(
          [L.forAdj, L.ifRec],
          `เพื่อนบ้าน ${v} มี seen[${v}] = 1 แล้ว (ไปมาแล้ว) ข้ามไป ไม่เรียก dfs(${v}) ซ้ำ`,
          { u, v, count },
          u,
          edge,
        );
        continue;
      }
      parentEdge[v] = edge;
      push(
        [L.forAdj, L.ifRec],
        `เพื่อนบ้าน ${v} ยังไม่เคยไป (seen[${v}] = 0) เรียก dfs(${v}) ลุยลึกลงไปทันที โดยที่ dfs(${u}) ยังค้างรอใน stack`,
        { u, v, count },
        u,
        edge,
      );
      const got = dfs(v);
      count += got;
      push(
        [L.forAdj, L.ifRec],
        `dfs(${v}) คืนค่า ${got} กลับมาที่ dfs(${u}) ซึ่งเอามาบวก count += ${got} ได้ count = ${count}`,
        { u, v, count },
        u,
        edge,
      );
    }
    push(
      [L.ret],
      `ไล่เพื่อนบ้านของ ${u} ครบแล้ว return count = ${count} ออกจาก dfs(${u}) แล้วถอยกลับไปจุดที่เรียกมา (pop ออกจาก stack)`,
      { u, count },
      u,
    );
    callStack.pop();
    finished.add(u);
    return count;
  };

  const total = dfs(s);
  push(
    [L.call],
    `dfs(${s}) คืน ${total} โปรแกรมพิมพ์ ${total} นั่นคือจำนวนจุดที่ไปถึงได้จาก ${s} (เส้นสีเขียวคือเส้นที่ DFS เดินลงไปจริง)`,
    { answer: total },
    null,
  );
  return steps;
}

const graphDfs: AlgorithmModule<GraphInput, GraphView> = {
  code,
  codeFor: (options) => withDirection(code, options.graph === 'directed'),
  inputFormat: GRAPH_INPUT_FORMAT,
  options: GRAPH_OPTIONS,
  examples: [
    { name: 'Lesson graph, start at 1', input: '7 6 1\n1 2\n1 3\n2 4\n3 4\n4 5\n6 7' },
    { name: 'A long path, deep recursion', input: '8 8 1\n1 2\n2 3\n3 4\n4 5\n5 6\n6 7\n7 8\n8 3' },
    { name: 'Directed, one way only', input: '6 6 1\n1 2\n2 3\n3 1\n3 4\n5 4\n5 6', options: { graph: 'directed' } },
  ],
  parse: parseGraph,
  trace,
  Renderer: GraphRenderer,
};

export default graphDfs;
