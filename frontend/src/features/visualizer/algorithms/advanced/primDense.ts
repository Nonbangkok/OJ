import type { AlgorithmModule, ParseError, ParseResult, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { arrayVar } from '../../varShapes';
import { byLine, lineCountError, parseIntStrict, splitLines, tokens } from '../../parseUtil';
import GraphRenderer, { type GraphView } from '../../renderers/GraphRenderer';
import { LAYOUT_HI, LAYOUT_LO } from '../../renderers/graphLayout';

export interface PrimDenseInput {
  points: { x: number; y: number }[];
}

const LIMITS = { n: { min: 1, max: 10 }, coord: { min: 0, max: 99 } };

// Copied verbatim from CP-Author/lessons/advanced/01-mst/mst.md ("Prim แบบ O(N^2) สำหรับกราฟหนาแน่น"). No changes.
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

int main() {
  ios::sync_with_stdio(false);
  cin.tie(nullptr);
  int n;
  cin >> n;
  vector<long long> x(n), y(n);
  for (int i = 0; i < n; i++) cin >> x[i] >> y[i];
  auto cost = [&](int a, int b) { return llabs(x[a] - x[b]) + llabs(y[a] - y[b]); };

  const long long INF = LLONG_MAX;
  vector<long long> key(n, INF);                 // key[v] = เส้นที่ถูกที่สุดจากต้นไม้ไป v
  vector<char> inTree(n, 0);
  key[0] = 0;
  long long total = 0;
  for (int step = 0; step < n; step++) {
    int u = -1;
    for (int v = 0; v < n; v++)                  // หาจุดนอกต้นไม้ที่ key น้อยที่สุด: O(N)
      if (!inTree[v] && (u == -1 || key[v] < key[u])) u = v;
    inTree[u] = 1;
    total += key[u];
    for (int v = 0; v < n; v++)                  // อัปเดต key ของทุกจุดที่เหลือ: O(N)
      if (!inTree[v]) key[v] = min(key[v], cost(u, v));
  }
  cout << total << '\n';
}`;

const at = lineFinder(code, 'prim O(N^2)');
const L = (() => {
  const main = at('int main() {');
  const stepLoop = at('for (int step = 0; step < n; step++) {', main);
  return {
    declN: at('int n;', main),
    readN: at('cin >> n;', main),
    declXY: at('vector<long long> x(n), y(n);', main),
    readPoints: at('for (int i = 0; i < n; i++) cin >> x[i] >> y[i];', main),
    cost: at('auto cost = [&](int a, int b)', main),
    inf: at('const long long INF = LLONG_MAX;', main),
    keyDecl: at('vector<long long> key(n, INF);', main),
    inTreeDecl: at('vector<char> inTree(n, 0);', main),
    key0: at('key[0] = 0;', main),
    totalDecl: at('long long total = 0;', main),
    stepLoop,
    uDecl: at('int u = -1;', stepLoop),
    pickLoop: at('for (int v = 0; v < n; v++)', stepLoop),
    pickIf: at('if (!inTree[v] && (u == -1 || key[v] < key[u])) u = v;', stepLoop),
    mark: at('inTree[u] = 1;', stepLoop),
    addTotal: at('total += key[u];', stepLoop),
    relaxLoop: at('for (int v = 0; v < n; v++)', at('total += key[u];', stepLoop)),
    relaxIf: at('if (!inTree[v]) key[v] = min(key[v], cost(u, v));', stepLoop),
    print: at("cout << total << '\\n';", stepLoop),
  };
})();

/** Points -> layout box, x right and y up, one scale for both axes so distances look like distances; crowded pairs are nudged apart. */
function placePoints(points: PrimDenseInput['points']): { x: number; y: number }[] {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const span = Math.max(x1 - x0, y1 - y0, 1);
  const k = (LAYOUT_HI - LAYOUT_LO) / span;
  const pos = points.map((p) => ({
    x: 0.5 + (p.x - (x0 + x1) / 2) * k,
    y: 0.5 - (p.y - (y0 + y1) / 2) * k,
  }));
  const MIN_GAP = 0.13;
  for (let pass = 0; pass < 60; pass++) {
    let moved = false;
    for (let i = 0; i < pos.length; i++) {
      for (let j = i + 1; j < pos.length; j++) {
        let ex = pos[i].x - pos[j].x;
        let ey = pos[i].y - pos[j].y;
        const d = Math.hypot(ex, ey);
        if (d >= MIN_GAP) continue;
        if (d < 1e-9) {
          ex = Math.cos(i + j);
          ey = Math.sin(i + j);
        }
        const len = Math.hypot(ex, ey);
        const push = (MIN_GAP - d) / 2 + 1e-4;
        pos[i].x += (ex / len) * push;
        pos[i].y += (ey / len) * push;
        pos[j].x -= (ex / len) * push;
        pos[j].y -= (ey / len) * push;
        moved = true;
      }
    }
    for (const p of pos) {
      p.x = Math.min(LAYOUT_HI, Math.max(LAYOUT_LO, p.x));
      p.y = Math.min(LAYOUT_HI, Math.max(LAYOUT_LO, p.y));
    }
    if (!moved) break;
  }
  return pos;
}

function parse(text: string): ParseResult<PrimDenseInput> {
  const lines = splitLines(text);
  if (lines.length === 0) return { ok: false, errors: [{ line: 1, message: 'Enter n on the first line, then n lines of "x y".' }] };
  const errors: ParseError[] = [];
  const head = tokens(lines[0]);
  const n = head.length === 1 ? parseIntStrict(head[0], LIMITS.n) : null;
  if (n === null) errors.push({ line: 1, message: `The first line must be n, one integer between ${LIMITS.n.min} and ${LIMITS.n.max}.` });
  const rows = lines.slice(1);
  const countError = n === null ? null : lineCountError(n, rows.length, 'point');
  if (countError) errors.push(countError);
  const points: PrimDenseInput['points'] = [];
  const seen = new Map<string, number>();
  rows.forEach((row, i) => {
    const lineNo = i + 2;
    const t = tokens(row);
    if (t.length !== 2) {
      errors.push({ line: lineNo, message: 'A point line must be "x y" (two integers).' });
      return;
    }
    const x = parseIntStrict(t[0], LIMITS.coord);
    const y = parseIntStrict(t[1], LIMITS.coord);
    const before = errors.length;
    if (x === null) errors.push({ line: lineNo, message: `x must be an integer between ${LIMITS.coord.min} and ${LIMITS.coord.max}.` });
    if (y === null) errors.push({ line: lineNo, message: `y must be an integer between ${LIMITS.coord.min} and ${LIMITS.coord.max}.` });
    if (errors.length > before || x === null || y === null) return;
    const key = `${x},${y}`;
    if (seen.has(key)) {
      errors.push({ line: lineNo, message: `Points must be distinct (this one repeats line ${seen.get(key)}).` });
      return;
    }
    seen.set(key, lineNo);
    points.push({ x, y });
  });
  if (errors.length > 0) return { ok: false, errors: byLine(errors) };
  return { ok: true, value: { points } };
}

function trace(input: PrimDenseInput): Step<GraphView>[] {
  const { points } = input;
  const n = points.length;
  const pos = placePoints(points);
  const cost = (a: number, b: number) => Math.abs(points[a].x - points[b].x) + Math.abs(points[a].y - points[b].y);
  const key: number[] = Array<number>(n).fill(Infinity);
  const inTree: number[] = Array<number>(n).fill(0);
  const from: number[] = Array<number>(n).fill(-1);
  let total = 0;
  const steps: Step<GraphView>[] = [];

  const push = (
    line: number[],
    narration: string,
    extra: Step<GraphView>['vars'],
    current: number | null,
    active: [number, number] | null = null,
    marks: { u?: number | null; v?: number | null } = {},
    updated: number[] = [],
  ) => {
    const edges: GraphView['edges'] = [];
    for (let v = 0; v < n; v++) if (inTree[v] && from[v] >= 0) edges.push({ u: from[v], v, w: cost(from[v], v), state: 'tree' });
    if (active) edges.push({ u: active[0], v: active[1], w: cost(active[0], active[1]), state: 'active' });
    steps.push({
      line,
      narration,
      vars: {
        ...extra,
        key: arrayVar(key.map((k) => (k === Infinity ? '∞' : k)), { highlight: updated, marks }),
        inTree: arrayVar(inTree),
        total,
      },
      view: {
        directed: false,
        nodes: points.map((_, i) => ({
          id: i,
          x: pos[i].x,
          y: pos[i].y,
          label: key[i] === Infinity ? '∞' : String(key[i]),
          state: i === current ? 'current' : inTree[i] ? 'settled' : key[i] !== Infinity ? 'frontier' : 'idle',
        })),
        edges,
      },
    });
  };

  push(
    [L.declN, L.readN, L.declXY, L.readPoints, L.cost],
    `อ่านจุด ${n} จุดเก็บใน x[], y[] (นับจาก 0) ราคาระหว่างสองจุดคือระยะ Manhattan |x1 - x2| + |y1 - y2| คำนวณสด ๆ ด้วย cost(a, b) ไม่ต้องเก็บเส้นไว้เลย`,
    { n },
    null,
  );
  key[0] = 0;
  push(
    [L.inf, L.keyDecl, L.inTreeDecl, L.key0, L.totalDecl],
    'key[v] = ราคาเส้นที่ถูกที่สุดจากต้นไม้ไป v เริ่มเป็น INF (แสดงเป็น ∞) ทุกจุด ยกเว้น key[0] = 0 จึงเริ่มสร้างต้นไม้จากจุด 0 ตั้ง inTree เป็น 0 และ total = 0',
    {},
    null,
  );

  for (let step = 0; step < n; step++) {
    let u = -1;
    for (let v = 0; v < n; v++) if (!inTree[v] && (u === -1 || key[v] < key[u])) u = v;
    push(
      [L.stepLoop, L.uDecl, L.pickLoop, L.pickIf],
      `รอบที่ ${step + 1} จาก ${n}: ไล่หาจุดนอกต้นไม้ที่ key น้อยที่สุด (O(N)) ได้ u = ${u} ที่ key[${u}] = ${key[u]}`,
      { step, u },
      u,
      null,
      { u },
    );
    inTree[u] = 1;
    total += key[u];
    push(
      [L.mark, L.addTotal],
      `เพิ่มจุด ${u} เข้าต้นไม้: inTree[${u}] = 1 และ total += key[${u}] ได้ total = ${total}`
        + (from[u] >= 0 ? ` (เส้นสีเขียวคือเส้น ${from[u]}-${u} ราคา ${key[u]})` : ' (จุดเริ่ม ราคา 0)'),
      { step, u },
      u,
      null,
      { u },
    );
    for (let v = 0; v < n; v++) {
      if (inTree[v]) continue;
      const c = cost(u, v);
      const old = key[v];
      const better = c < old;
      if (better) {
        key[v] = c;
        from[v] = u;
      }
      push(
        [L.relaxLoop, L.relaxIf],
        better
          ? `ลองจุด ${v}: cost(${u}, ${v}) = ${c} น้อยกว่า key[${v}] เดิม (${old === Infinity ? '∞' : old}) จึงอัปเดต key[${v}] = ${c}`
          : `ลองจุด ${v}: cost(${u}, ${v}) = ${c} ไม่น้อยกว่า key[${v}] = ${old} จึงคง key[${v}] เดิม`,
        { step, u, v, 'cost(u, v)': c },
        u,
        [u, v],
        { u, v },
        better ? [v] : [],
      );
    }
  }
  push(
    [L.print],
    `ครบ ${n} รอบ ทุกจุดอยู่ในต้นไม้แล้ว พิมพ์ total = ${total}`,
    { answer: total },
    null,
  );
  return steps;
}

const primDense: AlgorithmModule<PrimDenseInput, GraphView> = {
  code,
  inputFormat:
    'First line n (1 to 10 points), then n lines "x y" (integers 0 to 99, all points distinct). The cost between two points is the Manhattan distance, so the graph is complete and no edge list is stored.',
  options: [],
  examples: [
    { name: 'The lesson points (prints 16)', input: '4\n0 0\n2 2\n3 10\n5 2' },
    { name: 'Eight points', input: '8\n10 10\n14 12\n30 8\n33 20\n12 30\n40 40\n25 25\n5 22' },
    { name: 'Two clusters', input: '6\n0 0\n2 1\n1 3\n40 40\n42 41\n43 38' },
  ],
  parse: (text) => parse(text),
  trace,
  Renderer: GraphRenderer,
};

export default primDense;
