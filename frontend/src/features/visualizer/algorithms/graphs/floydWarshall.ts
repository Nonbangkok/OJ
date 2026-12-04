import type { AlgorithmModule, ParseError, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { matrixVar } from '../../varShapes';
import { byLine, lineCountError, parseIntStrict, splitLines, tokens } from '../../parseUtil';
import DistMatrixRenderer, { type DistMatrixView } from '../../renderers/graphs/DistMatrixRenderer';

export interface FloydInput {
  n: number;
  edges: { u: number; v: number; w: number }[];
}

const LIMITS = {
  n: { min: 1, max: 8 },
  m: { min: 0, max: 16 },
  w: { min: 0, max: 99 },
};

// Copied verbatim from CP-Author/lessons/intermediate/06-shortest-paths/shortest-paths.md, "Template: เลือกเมืองสร้างโรงพยาบาล".
// No change. The lesson assumes the graph is connected, so parse rejects a disconnected input.
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

int main() {
  ios::sync_with_stdio(false);
  cin.tie(nullptr);
  int n, m;
  cin >> n >> m;
  const long long INF = LLONG_MAX / 4;          // บวกกันสองตัวก็ยังไม่ล้น
  vector<vector<long long>> d(n + 1, vector<long long>(n + 1, INF));
  for (int i = 1; i <= n; i++) d[i][i] = 0;
  for (int i = 0; i < m; i++) {
    int u, v;
    long long w;
    cin >> u >> v >> w;
    d[u][v] = min(d[u][v], w);                  // ถนนซ้ำ เก็บเส้นที่สั้นกว่า
    d[v][u] = min(d[v][u], w);                  // ถนนสองทาง
  }

  for (int k = 1; k <= n; k++)                  // k ต้องอยู่นอกสุด!
    for (int i = 1; i <= n; i++)
      for (int j = 1; j <= n; j++)
        d[i][j] = min(d[i][j], d[i][k] + d[k][j]);

  int best = 0;
  long long bestFar = INF;
  for (int i = 1; i <= n; i++) {
    long long far = 0;                          // เมืองที่ไกลที่สุดจาก i
    for (int j = 1; j <= n; j++) far = max(far, d[i][j]);
    if (far < bestFar) {
      bestFar = far;
      best = i;
    }
  }
  cout << best << ' ' << bestFar << '\n';
}`;

const at = lineFinder(code, 'Floyd-Warshall');
const kLoop = at('for (int k = 1; k <= n; k++)');
const scanLoop = at('for (int i = 1; i <= n; i++) {');
const ifFar = at('if (far < bestFar) {', scanLoop);
const L = {
  inf: at('const long long INF = LLONG_MAX / 4;'),
  dDecl: at('vector<vector<long long>> d(n + 1'),
  diag: at('for (int i = 1; i <= n; i++) d[i][i] = 0;'),
  readLoop: at('for (int i = 0; i < m; i++) {'),
  setUV: at('d[u][v] = min(d[u][v], w);'),
  setVU: at('d[v][u] = min(d[v][u], w);'),
  kLoop,
  iLoop: at('for (int i = 1; i <= n; i++)', kLoop + 1),
  jLoop: at('for (int j = 1; j <= n; j++)', kLoop + 1),
  update: at('d[i][j] = min(d[i][j], d[i][k] + d[k][j]);', kLoop),
  bestDecl: at('int best = 0;'),
  bestFarDecl: at('long long bestFar = INF;'),
  scanLoop,
  farDecl: at('long long far = 0;', scanLoop),
  farMax: at('far = max(far, d[i][j])', scanLoop),
  ifFar,
  bestFarSet: at('bestFar = far;', ifFar),
  bestSet: at('best = i;', ifFar),
  print: at("cout << best << ' ' << bestFar << '\\n';"),
};

const INPUT_FORMAT =
  'First line "n m" (1 to 8 cities, 0 to 16 roads), then m lines "u v w": a two-way road of length w (0 to 99). The graph must be connected, as the lesson assumes.';

function connected(n: number, edges: FloydInput['edges']): boolean {
  const root = Array.from({ length: n + 1 }, (_, i) => i);
  const find = (x: number): number => (root[x] === x ? x : (root[x] = find(root[x])));
  for (const { u, v } of edges) root[find(u)] = find(v);
  return Array.from({ length: n }, (_, i) => find(i + 1)).every((r) => r === find(1));
}

function parse(text: string) {
  const lines = splitLines(text);
  if (lines.length === 0) return { ok: false as const, errors: [{ line: 1, message: 'Enter "n m" on the first line, then m lines of "u v w".' }] };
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
  const edges: FloydInput['edges'] = [];
  const rows = lines.slice(1);
  const countError = m === null ? null : lineCountError(m, rows.length, 'road');
  if (countError) errors.push(countError);
  rows.forEach((row, i) => {
    const t = tokens(row);
    const lineNo = i + 2;
    if (t.length !== 3) {
      errors.push({ line: lineNo, message: 'A road line must be "u v w" (three integers).' });
      return;
    }
    const limit = { min: 1, max: n ?? LIMITS.n.max };
    const u = parseIntStrict(t[0], limit);
    const v = parseIntStrict(t[1], limit);
    const w = parseIntStrict(t[2], LIMITS.w);
    const before = errors.length;
    if (u === null) errors.push({ line: lineNo, message: `The first endpoint must be a city from 1 to ${limit.max}.` });
    if (v === null) errors.push({ line: lineNo, message: `The second endpoint must be a city from 1 to ${limit.max}.` });
    if (w === null) errors.push({ line: lineNo, message: `The length must be an integer between ${LIMITS.w.min} and ${LIMITS.w.max}.` });
    if (errors.length === before && u !== null && v !== null && w !== null) edges.push({ u, v, w });
  });
  if (errors.length === 0 && n !== null && !connected(n, edges)) {
    errors.push({ line: 0, message: 'The graph must be connected: the lesson\'s code assumes every city can reach every other.' });
  }
  if (errors.length > 0 || n === null) return { ok: false as const, errors: byLine(errors) };
  return { ok: true as const, value: { n, edges } };
}

const INF = Infinity;
const show = (x: number): string => (x === INF ? '∞' : String(x));

function trace(input: FloydInput): Step<DistMatrixView>[] {
  const { n, edges } = input;
  const d: number[][] = Array.from({ length: n + 1 }, () => Array<number>(n + 1).fill(INF));
  const steps: Step<DistMatrixView>[] = [];
  const labels = Array.from({ length: n }, (_, i) => String(i + 1));
  let best = 0;
  let bestFar = INF;

  const cells = (): (number | null)[][] =>
    Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => (d[r + 1][c + 1] === INF ? null : d[r + 1][c + 1])));
  const push = (
    line: number[],
    narration: string,
    extra: Step<DistMatrixView>['vars'],
    view: Partial<Omit<DistMatrixView, 'labels' | 'cells'>>,
  ) => {
    const current = view.current ?? null;
    steps.push({
      line,
      narration,
      vars: {
        ...extra,
        d: matrixVar(
          Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => d[r + 1][c + 1])),
          current === null ? [] : [[current[0], current[1]]],
        ),
      },
      view: { labels, cells: cells(), k: null, current: null, improved: false, scanRow: null, caption: '', ...view },
    });
  };

  for (let i = 1; i <= n; i++) d[i][i] = 0;
  for (const { u, v, w } of edges) {
    d[u][v] = Math.min(d[u][v], w);
    d[v][u] = Math.min(d[v][u], w);
  }
  push(
    [L.inf, L.dDecl, L.diag, L.readLoop, L.setUV, L.setVU],
    `เริ่มต้น: d ทุกช่องเป็น INF (∞) ยกเว้น d[i][i] = 0 แล้วใส่ถนนแต่ละเส้นลงทั้งสองฝั่ง (d[u][v] และ d[v][u]) ถ้ามีถนนซ้ำเก็บเส้นที่สั้นกว่า ตอนนี้ d มีแค่เส้นตรง (k = 0)`,
    {},
    { caption: 'k = 0: only direct roads' },
  );

  for (let k = 1; k <= n; k++) {
    push(
      [L.kLoop],
      `เริ่มรอบ k = ${k}: ยอมให้ใช้จุด ${k} เป็นจุดกลางทางเพิ่ม (ตอนนี้ใช้จุดกลางทาง 1..${k} ได้) แถวที่ ${k} กับคอลัมน์ที่ ${k} คือสองตัวที่จะถูกอ่านทุกช่องในรอบนี้`,
      { k },
      { k: k - 1, caption: `k = ${k}: d[i][j] = min(d[i][j], d[i][${k}] + d[${k}][j])` },
    );
    for (let i = 1; i <= n; i++) {
      for (let j = 1; j <= n; j++) {
        const left = d[i][k];
        const right = d[k][j];
        const via = left + right;
        const old = d[i][j];
        const improved = via < old;
        if (improved) d[i][j] = via;
        const formula = `d[${i}][${j}] = min(${show(old)}, ${show(left)} + ${show(right)}) = ${show(d[i][j])}`;
        push(
          [L.kLoop, L.iLoop, L.jLoop, L.update],
          improved
            ? `ลอง i = ${i}, j = ${j}: ผ่านจุดกลางทาง ${k} ได้ d[i][k] + d[k][j] = ${show(left)} + ${show(right)} = ${show(via)} น้อยกว่า d[${i}][${j}] เดิมที่เป็น ${show(old)} จึงอัปเดตเป็น ${show(via)}`
            : `ลอง i = ${i}, j = ${j}: ผ่านจุดกลางทาง ${k} ได้ d[i][k] + d[k][j] = ${show(left)} + ${show(right)} = ${show(via)}${via === INF ? ' (ยังไปไม่ถึง)' : ''} ไม่น้อยกว่า d[${i}][${j}] = ${show(old)} จึงคงเดิม`,
          { k, i, j, 'd[i][k] + d[k][j]': via },
          { k: k - 1, current: [i - 1, j - 1], improved, caption: formula },
        );
      }
    }
  }

  for (let i = 1; i <= n; i++) {
    let far = 0;
    for (let j = 1; j <= n; j++) far = Math.max(far, d[i][j]);
    const better = far < bestFar;
    if (better) {
      bestFar = far;
      best = i;
    }
    push(
      better
        ? [L.scanLoop, L.farDecl, L.farMax, L.ifFar, L.bestFarSet, L.bestSet]
        : [L.scanLoop, L.farDecl, L.farMax, L.ifFar],
      better
        ? `เมือง ${i}: เมืองที่ไกลที่สุดจาก ${i} อยู่ห่าง far = ${show(far)} ซึ่งน้อยกว่า bestFar จึงอัปเดต bestFar = ${show(far)}, best = ${i}`
        : `เมือง ${i}: เมืองที่ไกลที่สุดจาก ${i} อยู่ห่าง far = ${show(far)} ไม่น้อยกว่า bestFar = ${show(bestFar)} จึงไม่เปลี่ยน`,
      { i, far, best, bestFar },
      { scanRow: i - 1, caption: `far = max of row ${i} = ${show(far)}` },
    );
  }

  push(
    [L.print],
    `d เสร็จแล้ว (ทุกคู่คือระยะสั้นที่สุด) โปรแกรมพิมพ์เมือง ${best} กับระยะ ${show(bestFar)}: สร้างโรงพยาบาลที่เมืองนี้แล้วเมืองที่ไกลที่สุดใกล้ที่สุด`,
    { best, bestFar },
    { caption: `${best} ${show(bestFar)}` },
  );
  return steps;
}

const floydWarshall: AlgorithmModule<FloydInput, DistMatrixView> = {
  code,
  inputFormat: INPUT_FORMAT,
  options: [],
  examples: [
    { name: 'Three cities, a long detour', input: '3 3\n1 2 4\n2 3 1\n1 3 9' },
    { name: 'Lesson: four cities (hospital)', input: '4 4\n1 2 3\n2 3 4\n3 4 2\n1 4 10' },
    { name: 'A ring of five', input: '5 6\n1 2 2\n2 3 2\n3 4 2\n4 5 2\n5 1 7\n2 5 3' },
  ],
  parse,
  trace,
  Renderer: DistMatrixRenderer,
};

export default floydWarshall;
