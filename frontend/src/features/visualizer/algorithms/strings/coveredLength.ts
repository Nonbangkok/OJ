import type { AlgorithmModule, ParseError, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { splitLines } from '../../parseUtil';
import { pairsVar } from '../../varShapes';
import SweepRenderer, { withSweepReserve, type SweepEvent, type SweepView } from '../../renderers/strings/SweepRenderer';
import { extraLines, parseCount, parseIntervalLines } from './common';

export interface CoveredLengthInput {
  intervals: { l: number; r: number }[];
}

export const MAX_N = 8;
export const MAX_X = 20;

// Copied verbatim from CP-Author/lessons/intermediate/09-sweep-line/sweep-line.md ("Template: ความยาวรวมที่มีช่วงคลุมอยู่").
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

int main() {
  ios::sync_with_stdio(false);
  cin.tie(nullptr);
  int n;
  cin >> n;
  vector<pair<long long, int>> ev;  // (ตำแหน่ง, +1 หรือ -1)
  for (int i = 0; i < n; i++) {
    long long l, r;
    cin >> l >> r;
    ev.push_back({l, +1});
    ev.push_back({r, -1});
  }
  sort(ev.begin(), ev.end());

  long long covered = 0;
  int cur = 0;
  for (size_t i = 0; i < ev.size(); i++) {
    // ระหว่างเหตุการณ์ก่อนหน้ากับอันนี้ cur ยังเป็นค่าเดิม: บวกก่อน แล้วค่อยอัปเดต
    if (i > 0 && cur > 0) covered += ev[i].first - ev[i - 1].first;
    cur += ev[i].second;
  }
  cout << covered << '\n';
}`;

const at = lineFinder(code, 'coveredLength');
const L = (() => {
  const readLoop = at('for (int i = 0; i < n; i++) {');
  const sweepLoop = at('for (size_t i = 0; i < ev.size(); i++) {');
  return {
    readLoop,
    readLR: at('cin >> l >> r;', readLoop),
    pushStart: at('ev.push_back({l, +1});'),
    pushEnd: at('ev.push_back({r, -1});'),
    sort: at('sort(ev.begin(), ev.end());'),
    init: at('long long covered = 0;'),
    curInit: at('int cur = 0;'),
    sweepLoop,
    add: at('if (i > 0 && cur > 0) covered += ev[i].first - ev[i - 1].first;', sweepLoop),
    update: at('cur += ev[i].second;', sweepLoop),
    print: at("cout << covered << '\\n';"),
  };
})();

function parse(text: string) {
  const lines = splitLines(text);
  const errors: ParseError[] = [];
  const n = parseCount(lines, 1, 'n (the number of intervals)', 1, MAX_N, errors);
  const intervals = n === null ? [] : parseIntervalLines(lines, 2, n, MAX_X, true, errors);
  if (n !== null) extraLines(lines, 1 + n, errors);
  if (errors.length > 0 || n === null) return { ok: false as const, errors };
  return { ok: true as const, value: { intervals } };
}

const sign = (d: number) => (d > 0 ? '+1' : '-1');

function trace({ intervals }: CoveredLengthInput): Step<SweepView>[] {
  const steps: Step<SweepView>[] = [];
  let ev: { x: number; d: number }[] = [];
  let shown = 0;
  let sorted = false;
  let processed = -1;
  let sweepX: number | null = null;
  let cur = 0;
  let covered = 0;
  let started = false;
  let gap: [number, number] | null = null;
  const states: ('future' | 'active' | 'done')[] = intervals.map(() => 'future');
  const events = (): SweepEvent[] => ev.map((e) => ({ x: e.x, type: e.d > 0 ? 0 : 1, label: `(${e.x},${sign(e.d)})` }));
  const view = (): SweepView => ({
    intervals, shown, events: events(), sorted, processed, sweepX, cur, best: covered,
    states: [...states], counters: [{ label: 'covered', value: covered }, { label: 'cur', value: cur }], gap,
  });
  const vars = () => ({
    ev: pairsVar(ev.map((e) => [e.x, e.d] as const)),
    ...(started ? { covered, cur } : {}),
    ...(processed >= 0 ? { i: processed } : {}),
  });
  const push = (line: number[], narration: string) => steps.push({ line, narration, vars: vars(), view: view() });

  intervals.forEach((p, i) => {
    ev = [...ev, { x: p.l, d: 1 }, { x: p.r, d: -1 }];
    shown = i + 1;
    push([L.readLoop, L.readLR, L.pushStart, L.pushEnd], `อ่านช่วง [${p.l}, ${p.r}] แล้วแตกเป็นเหตุการณ์ (${p.l}, +1) และ (${p.r}, -1)`);
  });
  ev = [...ev].sort((a, b) => a.x - b.x || a.d - b.d);
  sorted = true;
  push([L.sort], `เรียง ${ev.length} เหตุการณ์ตามตำแหน่ง (เท่ากันให้ -1 ก่อน +1 ตามที่ pair เรียง แต่ไม่มีผล เพราะห่างกัน 0)`);
  started = true;
  push([L.init, L.curInit], 'ตั้ง covered = 0 (ความยาวรวมที่มีช่วงคลุม) และ cur = 0 (จำนวนช่วงที่เส้นกวาดตัดอยู่)');
  ev.forEach((e, i) => {
    processed = i;
    sweepX = e.x;
    const prev = i > 0 ? ev[i - 1].x : null;
    let note: string;
    if (i > 0 && cur > 0) {
      covered += e.x - (prev as number);
      gap = [prev as number, e.x];
      note = `ระหว่างเหตุการณ์ก่อนหน้า (${prev}) กับอันนี้ (${e.x}) cur = ${cur} > 0 จึงบวกความยาว ${e.x - (prev as number)} ได้ covered = ${covered}`;
    } else {
      gap = null;
      note = i === 0 ? 'นี่คือเหตุการณ์แรก ยังไม่มีช่องว่างให้บวก' : `cur = ${cur} จึงไม่บวกช่องว่าง ${prev} ถึง ${e.x} (ไม่มีช่วงไหนคลุม)`;
    }
    cur += e.d;
    if (e.d > 0) states[intervals.findIndex((p, k) => states[k] === 'future' && p.l === e.x)] = 'active';
    else {
      const k = intervals.findIndex((p, j) => states[j] === 'active' && p.r === e.x);
      if (k >= 0) states[k] = 'done';
    }
    push([L.sweepLoop, L.add, L.update], `${note} แล้ว cur += ${sign(e.d)} เป็น ${cur}`);
  });
  gap = null;
  push([L.print], `เดินครบแล้ว พิมพ์ covered = ${covered} คือความยาวรวมที่มีช่วงคลุมอยู่อย่างน้อยหนึ่งช่วง`);
  return steps;
}

const coveredLength: AlgorithmModule<CoveredLengthInput, SweepView> = {
  code,
  inputFormat: `Line 1: n (1 to ${MAX_N}). Then n lines "l r" with 0 <= l < r <= ${MAX_X}. Prints the total length covered by at least one interval.`,
  options: [],
  examples: [
    { name: 'The lesson example', input: '3\n1 4\n2 6\n8 9' },
    { name: 'Overlaps and a gap', input: '5\n0 5\n3 9\n12 15\n14 20\n6 7' },
    { name: 'Nested intervals', input: '4\n0 20\n2 5\n4 9\n10 11' },
    { name: 'Touching intervals', input: '3\n1 3\n3 6\n6 8' },
  ],
  parse,
  trace: (input) => withSweepReserve(trace(input)),
  Renderer: SweepRenderer,
};

export default coveredLength;
