import type { AlgorithmModule, ParseError, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { parseIntStrict, splitLines, tokens } from '../../parseUtil';
import { arrayVar } from '../../varShapes';
import SweepRenderer, { withSweepReserve, type SweepEvent, type SweepView } from '../../renderers/strings/SweepRenderer';
import { parseIntervalLines } from './common';

export interface OfflineQueriesInput {
  intervals: { l: number; r: number }[];
  points: number[];
}

export const MAX_N = 6;
export const MAX_Q = 4;
export const MAX_X = 20;

// Copied verbatim from CP-Author/lessons/intermediate/09-sweep-line/sweep-line.md (the offline-queries program under "คำถามก็เป็นเหตุการณ์ได้").
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

int main() {
  ios::sync_with_stdio(false);
  cin.tie(nullptr);
  int n, q;
  cin >> n >> q;
  // (ตำแหน่ง, ชนิด, ดัชนี)  ชนิด 0 = เปิด, 1 = ถาม, 2 = ปิด
  vector<tuple<long long, int, int>> ev;
  for (int i = 0; i < n; i++) {
    long long l, r;
    cin >> l >> r;                  // ช่วงปิด [l, r]
    ev.push_back({l, 0, i});
    ev.push_back({r, 2, i});
  }
  for (int j = 0; j < q; j++) {
    long long p;
    cin >> p;
    ev.push_back({p, 1, j});        // จำไว้ว่าเป็นคำถามข้อที่ j
  }
  sort(ev.begin(), ev.end());

  vector<int> answer(q);
  int cur = 0;
  for (auto [x, type, id] : ev) {
    if (type == 0) cur++;
    else if (type == 2) cur--;
    else answer[id] = cur;          // เขียนลงช่องของคำถามข้อ id
  }
  for (int j = 0; j < q; j++) cout << answer[j] << '\n';
}`;

const at = lineFinder(code, 'offlineQueries');
const L = (() => {
  const readLoop = at('for (int i = 0; i < n; i++) {');
  const queryLoop = at('for (int j = 0; j < q; j++) {');
  const sweepLoop = at('for (auto [x, type, id] : ev) {');
  return {
    readLoop,
    readLR: at('cin >> l >> r;', readLoop),
    pushOpen: at('ev.push_back({l, 0, i});'),
    pushClose: at('ev.push_back({r, 2, i});'),
    queryLoop,
    readP: at('cin >> p;', queryLoop),
    pushQuery: at('ev.push_back({p, 1, j});'),
    sort: at('sort(ev.begin(), ev.end());'),
    initAnswer: at('vector<int> answer(q);'),
    initCur: at('int cur = 0;'),
    sweepLoop,
    open: at('if (type == 0) cur++;', sweepLoop),
    close: at('else if (type == 2) cur--;', sweepLoop),
    ask: at('else answer[id] = cur;', sweepLoop),
    print: at("cout << answer[j] << '\\n';"),
  };
})();

function parse(text: string) {
  const lines = splitLines(text);
  const errors: ParseError[] = [];
  const head = lines.length > 0 ? tokens(lines[0]) : [];
  let n: number | null = null;
  let q: number | null = null;
  if (head.length !== 2) errors.push({ line: 1, message: `Must hold n and q: the number of intervals (1 to ${MAX_N}) and of questions (1 to ${MAX_Q}).` });
  else {
    n = parseIntStrict(head[0], { min: 1, max: MAX_N });
    q = parseIntStrict(head[1], { min: 1, max: MAX_Q });
    if (n === null) errors.push({ line: 1, message: `n must be an integer between 1 and ${MAX_N}, got "${head[0]}".` });
    if (q === null) errors.push({ line: 1, message: `q must be an integer between 1 and ${MAX_Q}, got "${head[1]}".` });
  }
  let intervals: { l: number; r: number }[] = [];
  const points: number[] = [];
  if (n !== null && q !== null) {
    intervals = parseIntervalLines(lines, 2, n, MAX_X, false, errors);
    const pLine = 2 + n;
    const toks = pLine <= lines.length ? tokens(lines[pLine - 1]) : [];
    if (toks.length !== q) errors.push({ line: pLine, message: `Must list the ${q} points p, found ${toks.length}.` });
    else {
      const ps = toks.map((t) => parseIntStrict(t, { min: 0, max: MAX_X }));
      const bad = ps.findIndex((v) => v === null);
      if (bad !== -1) errors.push({ line: pLine, message: `"${toks[bad]}" is not an integer between 0 and ${MAX_X}.` });
      else points.push(...(ps as number[]));
    }
    if (lines.length > pLine) errors.push({ line: pLine + 1, message: `Only ${pLine} lines are expected; remove line ${pLine + 1}.` });
  }
  if (errors.length > 0 || n === null) return { ok: false as const, errors };
  return { ok: true as const, value: { intervals, points } };
}

interface Ev {
  x: number;
  type: 0 | 1 | 2;
  id: number;
}

function trace({ intervals, points }: OfflineQueriesInput): Step<SweepView>[] {
  const steps: Step<SweepView>[] = [];
  let ev: Ev[] = [];
  let shown = 0;
  let sorted = false;
  let processed = -1;
  let sweepX: number | null = null;
  let started = false;
  let cur = 0;
  const answer: (number | null)[] = points.map(() => null);
  let shownQ = 0;
  const states: ('future' | 'active' | 'done')[] = intervals.map(() => 'future');
  const events = (): SweepEvent[] => ev.map((e) => ({ x: e.x, type: e.type === 2 ? 1 : 0, label: `(${e.x},${e.type},${e.id})` }));
  const view = (): SweepView => ({
    intervals, shown, events: events(), sorted, processed, sweepX, cur, best: 0,
    states: [...states],
    counters: [{ label: 'cur', value: cur }],
    queries: points.slice(0, shownQ).map((x, id) => ({ x, id, answer: answer[id] })),
    queryXs: points,
  });
  const vars = () => ({
    ...(started ? { cur, answer: arrayVar(answer.map((v) => v ?? 0)) } : {}),
    ...(processed >= 0 ? { x: ev[processed].x, type: ev[processed].type, id: ev[processed].id } : {}),
  });
  const push = (line: number[], narration: string) => steps.push({ line, narration, vars: vars(), view: view() });

  intervals.forEach((p, i) => {
    ev = [...ev, { x: p.l, type: 0, id: i }, { x: p.r, type: 2, id: i }];
    shown = i + 1;
    push([L.readLoop, L.readLR, L.pushOpen, L.pushClose], `อ่านช่วงปิด [${p.l}, ${p.r}] แล้วแตกเป็นเหตุการณ์ (${p.l}, 0, ${i}) = เปิด และ (${p.r}, 2, ${i}) = ปิด`);
  });
  points.forEach((p, j) => {
    ev = [...ev, { x: p, type: 1, id: j }];
    shownQ = j + 1;
    push([L.queryLoop, L.readP, L.pushQuery], `อ่านคำถามข้อที่ ${j}: จุด p = ${p} มีช่วงคลุมกี่ช่วง ใส่เป็นเหตุการณ์ (${p}, 1, ${j}) จำไว้ว่าเป็นข้อที่ ${j}`);
  });
  ev = [...ev].sort((a, b) => a.x - b.x || a.type - b.type || a.id - b.id);
  sorted = true;
  push([L.sort], `เรียง ${ev.length} เหตุการณ์ ถ้าตำแหน่งเท่ากันเรียง เปิด (0) → ถาม (1) → ปิด (2) จุดที่ถามจึงเห็นทั้งช่วงที่เพิ่งเปิดและช่วงที่กำลังจะปิด`);
  started = true;
  push([L.initAnswer, L.initCur], 'answer เก็บคำตอบของแต่ละข้อ และ cur = 0 คือจำนวนช่วงที่เปิดอยู่');
  ev.forEach((e, k) => {
    processed = k;
    sweepX = e.x;
    if (e.type === 0) {
      cur++;
      states[e.id] = 'active';
      push([L.sweepLoop, L.open], `ที่ ${e.x}: เปิดช่วง #${e.id} จึง cur++ เป็น ${cur}`);
    } else if (e.type === 2) {
      cur--;
      states[e.id] = 'done';
      push([L.sweepLoop, L.close], `ที่ ${e.x}: ปิดช่วง #${e.id} จึง cur-- เป็น ${cur}`);
    } else {
      answer[e.id] = cur;
      push([L.sweepLoop, L.ask], `ที่ ${e.x}: เป็นคำถามข้อที่ ${e.id} จึงเขียน answer[${e.id}] = cur = ${cur}`);
    }
  });
  sweepX = null;
  push([L.print], `พิมพ์คำตอบตามลำดับที่ถาม: ${answer.join(' ')}`);
  return steps;
}

const offlineQueries: AlgorithmModule<OfflineQueriesInput, SweepView> = {
  code,
  inputFormat: `Line 1: n and q (n = 1 to ${MAX_N} closed intervals, q = 1 to ${MAX_Q} questions). Then n lines "l r" with 0 <= l <= r <= ${MAX_X}. Last line: q points p (0 to ${MAX_X}); how many intervals cover each?`,
  options: [],
  examples: [
    { name: 'The lesson example', input: '2 3\n1 3\n3 5\n3 6 0' },
    { name: 'Overlapping intervals', input: '4 4\n1 8\n3 12\n6 9\n15 18\n7 2 16 20' },
    { name: 'Every point on an endpoint', input: '3 3\n2 5\n5 9\n9 9\n5 9 2' },
  ],
  parse,
  trace: (input) => withSweepReserve(trace(input)),
  Renderer: SweepRenderer,
};

export default offlineQueries;
