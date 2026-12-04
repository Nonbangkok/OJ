import type { AlgorithmModule, ParseError, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { parseIntStrict, splitLines, tokens } from '../../parseUtil';
import { pairsVar } from '../../varShapes';
import SweepRenderer, { type SweepEvent, type SweepView } from '../../renderers/strings/SweepRenderer';
import { parseCount } from './common';

export interface SweepLineInput {
  intervals: { l: number; r: number }[];
}

export const MAX_N = 8;
export const MAX_X = 20;

// Copied verbatim from CP-Author/lessons/intermediate/09-sweep-line/sweep-line.md ("Template: จำนวนช่วงปิดที่ซ้อนกันมากที่สุด").
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

int main() {
  ios::sync_with_stdio(false);
  cin.tie(nullptr);
  int n;
  cin >> n;
  vector<pair<long long, int>> ev;  // (ตำแหน่ง, ชนิด) ชนิด 0 = เริ่ม, 1 = จบ
  for (int i = 0; i < n; i++) {
    long long l, r;
    cin >> l >> r;                  // ช่วงปิด [l, r]
    ev.push_back({l, 0});
    ev.push_back({r, 1});
  }
  sort(ev.begin(), ev.end());       // ตำแหน่งเท่ากัน: เริ่ม (0) มาก่อนจบ (1)

  int cur = 0, best = 0;
  for (auto [x, type] : ev) {
    if (type == 0) {
      cur++;
      best = max(best, cur);        // จำนวนเพิ่มได้เฉพาะตอนมีช่วงเริ่ม
    } else {
      states[intervals.findIndex((p, k) => states[k] === 'active' && p.r === e.x)] = 'done';
      cur--;
    }
  }
  cout << best << '\n';
}`;

const at = lineFinder(code, 'sweepLine');
const L = (() => {
  const readLoop = at('for (int i = 0; i < n; i++) {');
  const sweepLoop = at('for (auto [x, type] : ev) {');
  return {
    readLoop,
    readLR: at('cin >> l >> r;', readLoop),
    pushStart: at('ev.push_back({l, 0});'),
    pushEnd: at('ev.push_back({r, 1});'),
    sort: at('sort(ev.begin(), ev.end());'),
    init: at('int cur = 0, best = 0;'),
    sweepLoop,
    isStart: at('if (type == 0) {', sweepLoop),
    inc: at('cur++;', sweepLoop),
    maxLine: at('best = max(best, cur);', sweepLoop),
    elseLine: at('} else {', sweepLoop),
    dec: at('cur--;', sweepLoop),
    print: at("cout << best << '\\n';"),
  };
})();

function parse(text: string) {
  const lines = splitLines(text);
  const errors: ParseError[] = [];
  const n = parseCount(lines, 1, 'n (the number of intervals)', 1, MAX_N, errors);
  const intervals: { l: number; r: number }[] = [];
  if (n !== null) {
    for (let i = 0; i < n; i++) {
      const lineNo = 2 + i;
      if (lineNo > lines.length) {
        errors.push({ line: lineNo, message: `Expected ${n} interval lines, found ${lines.length - 1}.` });
        break;
      }
      const toks = tokens(lines[lineNo - 1]);
      const l = toks.length === 2 ? parseIntStrict(toks[0], { min: 0, max: MAX_X }) : null;
      const r = toks.length === 2 ? parseIntStrict(toks[1], { min: 0, max: MAX_X }) : null;
      if (l === null || r === null) {
        errors.push({ line: lineNo, message: `Line ${lineNo} must be "l r": two integers between 0 and ${MAX_X}.` });
      } else if (l > r) {
        errors.push({ line: lineNo, message: `l = ${l} must not be greater than r = ${r}.` });
      } else {
        intervals.push({ l, r });
      }
    }
    if (lines.length > 1 + n) errors.push({ line: 2 + n, message: `Only ${n} interval lines are expected; remove line ${2 + n}.` });
  }
  if (errors.length > 0 || n === null) return { ok: false as const, errors };
  return { ok: true as const, value: { intervals } };
}

const byEvent = (p: SweepEvent, q: SweepEvent) => p.x - q.x || p.type - q.type;

function trace({ intervals }: SweepLineInput): Step<SweepView>[] {
  const steps: Step<SweepView>[] = [];
  let events: SweepEvent[] = [];
  let shown = 0;
  let sorted = false;
  let processed = -1;
  let sweepX: number | null = null;
  let cur = 0;
  let best = 0;
  let started = false;
  const states: ('future' | 'active' | 'done')[] = intervals.map(() => 'future');
  const view = (): SweepView => ({ intervals, shown, events: [...events], sorted, processed, sweepX, cur, best, states: [...states] });
  const vars = () => ({
    ev: pairsVar(events.map((e) => [e.x, e.type] as const)),
    ...(started ? { cur, best } : {}),
    ...(sweepX !== null ? { x: sweepX, type: events[processed]?.type ?? null } : {}),
  });
  const push = (line: number[], narration: string) => steps.push({ line, narration, vars: vars(), view: view() });

  intervals.forEach((p, i) => {
    events = [...events, { x: p.l, type: 0 }, { x: p.r, type: 1 }];
    shown = i + 1;
    push(
      [L.readLoop, L.readLR, L.pushStart, L.pushEnd],
      `อ่านช่วงปิด [${p.l}, ${p.r}] แล้วแตกเป็นสองเหตุการณ์: (${p.l}, 0) = เริ่ม ที่ ${p.l} และ (${p.r}, 1) = จบ ที่ ${p.r}`,
    );
  });
  events = [...events].sort(byEvent);
  sorted = true;
  push([L.sort], `เรียง ${events.length} เหตุการณ์ตามตำแหน่ง ถ้าตำแหน่งเท่ากัน ชนิด 0 (เริ่ม) มาก่อนชนิด 1 (จบ) เพราะเป็นช่วงปิด`);
  started = true;
  push([L.init], 'ตั้ง cur = 0 (จำนวนช่วงที่เส้นกวาดตัดอยู่ตอนนี้) และ best = 0');
  events.forEach((e, i) => {
    processed = i;
    sweepX = e.x;
    if (e.type === 0) {
      states[intervals.findIndex((p, k) => states[k] === 'future' && p.l === e.x)] = 'active';
      cur++;
      const before = best;
      best = Math.max(best, cur);
      push(
        [L.sweepLoop, L.isStart, L.inc, L.maxLine],
        `เหตุการณ์ (${e.x}, 0) มีช่วงเริ่ม จึง cur++ เป็น ${cur}${best > before ? ` และ best ทำสถิติใหม่เป็น ${best}` : ` (best ยังเป็น ${best})`}`,
      );
    } else {
      states[intervals.findIndex((p, k) => states[k] === 'active' && p.r === e.x)] = 'done';
      cur--;
      push([L.sweepLoop, L.elseLine, L.dec], `เหตุการณ์ (${e.x}, 1) มีช่วงจบ จึง cur-- เป็น ${cur}`);
    }
  });
  push([L.print], `เดินครบทุกเหตุการณ์แล้ว พิมพ์ best = ${best} คือจำนวนช่วงที่ซ้อนกันมากที่สุด`);
  return steps;
}

const sweepLine: AlgorithmModule<SweepLineInput, SweepView> = {
  code,
  inputFormat: `Line 1: n (1 to ${MAX_N}), the number of closed intervals. Then n lines "l r" with 0 <= l <= r <= ${MAX_X}.`,
  options: [],
  examples: [
    { name: 'The lesson example', input: '4\n1 3\n2 4\n3 5\n6 7' },
    { name: 'Nested intervals', input: '5\n0 20\n2 18\n4 10\n6 8\n12 14' },
    { name: 'Touching endpoints count as overlap', input: '3\n1 4\n4 7\n7 10' },
    { name: 'Disjoint', input: '3\n0 2\n5 6\n9 12' },
  ],
  parse,
  trace,
  Renderer: SweepRenderer,
};

export default sweepLine;
