import type { AlgorithmModule, ParseError, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { byLine, parseIntStrict, splitLines, tokens } from '../../parseUtil';
import IntervalsRenderer, { type IntervalsView, type IntervalState } from '../../renderers/intermediate/IntervalsRenderer';
import { pairsVar } from '../../varShapes';

export interface ActivitySelectionInput {
  /** [start, end) in input order. */
  acts: [number, number][];
}

const LIMITS = { n: { min: 1, max: 12 }, time: { min: 0, max: 99 } };

// Copied verbatim from CP-Author/lessons/intermediate/01-greedy/greedy.md ("Template: activity selection").
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

int main() {
  ios::sync_with_stdio(false);
  cin.tie(nullptr);
  int n;
  cin >> n;
  vector<pair<long long, long long>> act(n);  // เก็บเป็น (end, start) เพื่อให้ sort เรียงตาม end
  for (auto &[e, s] : act) cin >> s >> e;     // กิจกรรมใช้ช่วงเวลา [s, e)
  sort(act.begin(), act.end());

  int taken = 0;
  long long lastEnd = LLONG_MIN;              // เวลาที่กิจกรรมล่าสุดที่เลือกจบ
  for (auto &[e, s] : act) {
    if (s >= lastEnd) {                       // ไม่ทับกับอันล่าสุด -> เลือกเลย
      taken++;
      lastEnd = e;
    }
  }
  cout << taken << '\n';
}`;

const lineOf = lineFinder(code, 'activitySelection');
const L = (() => {
  const read = lineOf('cin >> s >> e');
  const sort = lineOf('sort(act.begin(), act.end());');
  const takenInit = lineOf('int taken = 0;');
  const lastInit = lineOf('long long lastEnd = LLONG_MIN;');
  const loop = lineOf('for (auto &[e, s] : act) {', lastInit);
  const check = lineOf('if (s >= lastEnd)', loop);
  return {
    read, sort, takenInit, lastInit, loop, check,
    take: lineOf('taken++;', check),
    last: lineOf('lastEnd = e;', check),
    out: lineOf('cout << taken'),
  };
})();

const letter = (i: number): string => String.fromCharCode(65 + i);

function parse(text: string) {
  const lines = splitLines(text);
  const errors: ParseError[] = [];
  const n = lines.length === 0 ? null : (() => {
    const t = tokens(lines[0]);
    return t.length === 1 ? parseIntStrict(t[0], LIMITS.n) : null;
  })();
  if (n === null) {
    errors.push({ line: lines.length === 0 ? 0 : 1, message: `Enter the number of activities on the first line, an integer from ${LIMITS.n.min} to ${LIMITS.n.max}.` });
    return { ok: false as const, errors: byLine(errors) };
  }
  const acts: [number, number][] = [];
  for (let i = 1; i < lines.length; i++) {
    if (i > n) {
      errors.push({ line: i + 1, message: `Expected ${n} activity ${n === 1 ? 'line' : 'lines'}, found more.` });
      break;
    }
    const t = tokens(lines[i]);
    const s = t.length === 2 ? parseIntStrict(t[0], LIMITS.time) : null;
    const e = t.length === 2 ? parseIntStrict(t[1], LIMITS.time) : null;
    if (s === null || e === null) {
      errors.push({ line: i + 1, message: `Each activity is two integers "start end", each from ${LIMITS.time.min} to ${LIMITS.time.max}.` });
    } else if (s >= e) {
      errors.push({ line: i + 1, message: `The start must be smaller than the end (the activity is [${s}, ${e})).` });
    } else {
      acts.push([s, e]);
    }
  }
  if (lines.length - 1 < n) {
    errors.push({ line: lines.length + 1, message: `Expected ${n} activity lines, found ${lines.length - 1}.` });
  }
  if (errors.length > 0) return { ok: false as const, errors: byLine(errors) };
  return { ok: true as const, value: { acts } };
}

function trace({ acts }: ActivitySelectionInput): Step<IntervalsView>[] {
  const axisMax = Math.max(10, ...acts.map(([, e]) => e));
  const labelled = acts.map(([s, e], idx) => ({ label: letter(idx), s, e, idx }));
  const sorted = [...labelled].sort((p, q) => p.e - q.e || p.s - q.s || p.idx - q.idx);
  const steps: Step<IntervalsView>[] = [];

  let order = labelled;
  let taken = 0;
  let lastEnd: number | null = null;
  let inited = false;
  const states = new Map<string, IntervalState>();
  const view = (): IntervalsView => ({
    items: order.map(({ label, s, e }) => ({ label, s, e, state: states.get(label) ?? 'pending' })),
    lastEnd,
    axisMax,
  });
  const vars = (cur?: { s: number; e: number }) => ({
    n: acts.length,
    act: pairsVar(order.map(({ s, e }) => [e, s] as const)),
    ...(inited ? { taken, lastEnd: lastEnd === null ? -Infinity : lastEnd } : {}),
    ...(cur ? { e: cur.e, s: cur.s } : {}),
  });
  const push = (line: number[], narration: string, cur?: { s: number; e: number }) =>
    steps.push({ line, narration, vars: vars(cur), view: view() });

  push([L.read], `อ่านกิจกรรม ${acts.length} อย่าง เก็บเป็นคู่ (end, start) ไว้ใน act ตามลำดับที่ใส่มา (เราตั้งชื่อ ${letter(0)}${acts.length > 1 ? `-${letter(acts.length - 1)}` : ''} ให้ดูง่าย)`);
  order = sorted;
  push([L.sort], 'sort เรียงตามเวลาจบ (end) เพราะ end อยู่ตัวแรกของคู่ ตอนนี้ไล่จากซ้ายไปขวาได้เลย อันที่จบเร็วสุดมาก่อน');
  inited = true;
  push([L.takenInit, L.lastInit], 'taken = 0 ยังไม่ได้เลือกกิจกรรมไหน lastEnd = LLONG_MIN (ใช้ -∞ แทน) จะได้เลือกอันแรกได้เสมอ');

  for (const it of sorted) {
    const cur = { s: it.s, e: it.e };
    const lastText = lastEnd === null ? '-∞' : String(lastEnd);
    if (lastEnd === null || it.s >= lastEnd) {
      states.set(it.label, 'current');
      push([L.loop, L.check], `${it.label} [${it.s},${it.e}): s = ${it.s} >= lastEnd = ${lastText} จริง ไม่ทับกับอันล่าสุด เลือกเลย`, cur);
      taken++;
      lastEnd = it.e;
      states.set(it.label, 'taken');
      push([L.take, L.last], `เลือก ${it.label}: taken = ${taken}, lastEnd = ${it.e}`, cur);
    } else {
      states.set(it.label, 'skipped');
      push([L.loop, L.check], `${it.label} [${it.s},${it.e}): s = ${it.s} >= lastEnd = ${lastText} ไม่จริง ทับกับอันที่เลือกไว้ ข้ามไป`, cur);
    }
  }
  push([L.out], `ไล่ครบแล้ว ตอบ taken = ${taken}`);
  return steps;
}

const activitySelection: AlgorithmModule<ActivitySelectionInput, IntervalsView> = {
  code,
  inputFormat:
    'Line 1: n, the number of activities (1 to 12). Then n lines "start end" with 0 <= start < end <= 99 (the activity uses the time [start, end)).',
  options: [],
  examples: [
    { name: 'The lesson example (A, D, G)', input: '7\n1 4\n3 5\n0 6\n5 7\n3 9\n6 10\n8 11' },
    { name: 'The shortest one is a trap', input: '3\n0 5\n6 11\n4 7' },
    { name: 'Everything overlaps', input: '5\n0 10\n2 9\n3 8\n1 7\n4 6' },
  ],
  parse,
  trace,
  Renderer: IntervalsRenderer,
};

export default activitySelection;
