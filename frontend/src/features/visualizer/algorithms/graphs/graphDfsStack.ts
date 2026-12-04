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

// Copied verbatim from CP-Author/lessons/intermediate/05-graphs/graphs-bfs-dfs.md, "Template: แบบ iterative ด้วย stack ของเราเอง".
// No change; the directed variant only swaps the `adj[v].push_back(u);` line for a comment (see codeFor).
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
  vector<char> seen(n + 1, 0);
  vector<int> st = {s};      // stack ของเราเอง อยู่บน heap ไม่มีปัญหาเรื่องความลึก
  seen[s] = 1;               // mark ตอนใส่ลง stack แต่ละจุดเลยเข้า stack แค่ครั้งเดียว
  int count = 0;
  while (!st.empty()) {
    int u = st.back();
    st.pop_back();
    count++;
    for (int v : adj[u]) {
      if (!seen[v]) {
        seen[v] = 1;
        st.push_back(v);
      }
    }
  }
  cout << count << '\n';
}`;

const at = lineFinder(code, 'graph DFS stack');
const loop = at('while (!st.empty())');
const forAdj = at('for (int v : adj[u])', loop);
const ifNew = at('if (!seen[v]) {', forAdj);
const L = {
  seenDecl: at('vector<char> seen(n + 1, 0);'),
  stDecl: at('vector<int> st = {s};'),
  seenSource: at('seen[s] = 1;'),
  countDecl: at('int count = 0;'),
  loop,
  back: at('int u = st.back();', loop),
  popBack: at('st.pop_back();', loop),
  count: at('count++;', loop),
  forAdj,
  ifNew,
  seenSet: at('seen[v] = 1;', ifNew),
  pushV: at('st.push_back(v);', ifNew),
  print: at("cout << count << '\\n';"),
};

type NodeState = GraphView['nodes'][number]['state'];

function trace(input: GraphInput): Step<GraphView>[] {
  const { n, s } = input;
  const pos = layoutOf(input);
  const adj = buildAdj(input);
  const seen: number[] = Array<number>(n + 1).fill(0);
  const popNo: number[] = Array<number>(n + 1).fill(0);
  const parentEdge: number[] = Array<number>(n + 1).fill(-1);
  const st: number[] = [];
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
      v === current ? 'current' : done.has(v) ? 'settled' : seen[v] === 1 ? 'frontier' : 'idle';
    const tree = new Set(parentEdge.filter((e) => e >= 0));
    steps.push({
      line,
      narration,
      vars: {
        ...extra,
        seen: arrayVar(oneIndexed(seen), { highlight: changed === null ? [] : [changed] }),
        st: stackVar(st),
        order: arrayVar(order),
      },
      view: graphView(
        input,
        pos,
        (id) => ({ state: stateOf(id), label: popNo[id] === 0 ? '' : String(popNo[id]) }),
        (i) => (i === active ? 'active' : tree.has(i) ? 'tree' : 'idle'),
      ),
    });
  };

  st.push(s);
  seen[s] = 1;
  push(
    [L.seenDecl, L.stDecl, L.seenSource, L.countDecl],
    `เริ่มต้น: ใส่จุดเริ่ม ${s} ลง stack ที่เราถือเอง (st) และ mark seen[${s}] = 1 ตั้งแต่ตอนใส่ ตัวเลขใต้จุดคือลำดับที่หยิบออกจาก stack`,
    { s, count: 0 },
    null,
    null,
    s,
  );

  let count = 0;
  while (st.length > 0) {
    const u = st.pop() as number;
    count++;
    order.push(u);
    popNo[u] = count;
    push(
      [L.loop, L.back, L.popBack, L.count],
      `หยิบ ${u} จากบนสุดของ stack (ตัวที่ใส่ทีหลังสุดออกก่อน) นับเป็นจุดที่ ${count} ต่อไปไล่ดูเพื่อนบ้านของ ${u}`,
      { u, count },
      u,
    );
    for (const { to: v, edge } of adj[u]) {
      if (seen[v] === 0) {
        seen[v] = 1;
        parentEdge[v] = edge;
        st.push(v);
        push(
          [L.forAdj, L.ifNew, L.seenSet, L.pushV],
          `เพื่อนบ้าน ${v} ยังไม่ seen จึง mark seen[${v}] = 1 แล้วดัน ${v} ลงบนสุดของ stack`,
          { u, v, count },
          u,
          edge,
          v,
        );
      } else {
        push(
          [L.forAdj, L.ifNew],
          `เพื่อนบ้าน ${v} มี seen[${v}] = 1 แล้ว (เคยใส่ลง stack ไปแล้ว) ข้ามไป`,
          { u, v, count },
          u,
          edge,
        );
      }
    }
    done.add(u);
  }

  push(
    [L.loop, L.print],
    `stack ว่างแล้ว จบการทำงาน โปรแกรมพิมพ์ count = ${count} จุดที่ไปถึงได้จาก ${s} ลำดับที่หยิบอาจไม่ตรงกับแบบ recursive เป๊ะ ๆ แต่ชุดของจุดที่ไปถึงเหมือนกัน`,
    { answer: count },
    null,
  );
  return steps;
}

const graphDfsStack: AlgorithmModule<GraphInput, GraphView> = {
  code,
  codeFor: (options) => withDirection(code, options.graph === 'directed'),
  inputFormat: GRAPH_INPUT_FORMAT,
  options: GRAPH_OPTIONS,
  examples: [
    { name: 'Lesson graph, start at 1', input: '7 6 1\n1 2\n1 3\n2 4\n3 4\n4 5\n6 7' },
    { name: 'A hub with a long tail', input: '8 8 1\n1 2\n1 3\n1 4\n4 5\n5 6\n6 7\n7 8\n2 3' },
    { name: 'Directed, one way only', input: '6 6 1\n1 2\n2 3\n3 1\n3 4\n5 4\n5 6', options: { graph: 'directed' } },
  ],
  parse: parseGraph,
  trace,
  Renderer: GraphRenderer,
};

export default graphDfsStack;
