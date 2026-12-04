import type { AlgorithmModule, Options, ParseError, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { pairsVar } from '../../varShapes';
import { byLine, lineCountError, parseIntStrict, splitLines, tokens } from '../../parseUtil';
import IntervalsRenderer, { type IntervalRow, type IntervalsView } from '../../renderers/foundations/IntervalsRenderer';

export interface SortClashInput {
  meetings: { s: number; e: number }[];
}

const LIMITS = { n: { min: 1, max: 12 }, time: { min: 0, max: 99 } };

// Copied from CP-Author/lessons/foundations/02-stl/containers-sorting.md ("เรียงก่อน แล้วโจทย์จะง่ายลง", the meeting-clash program).
// Nothing changed. The lesson only calls std::sort, so the sort statement is drawn as one step (the rows jump to
// their sorted places) and no comparison inside std::sort is invented.
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

int main() {
  int n;
  cin >> n;
  vector<pair<int, int>> m(n);              // (s, e)
  for (auto &[s, e] : m) cin >> s >> e;
  sort(m.begin(), m.end());                 // pair เรียงตาม s ก่อน
  bool clash = false;
  for (int i = 0; i + 1 < n; i++)
    if (m[i + 1].first < m[i].second) clash = true;  // นัดถัดไปเริ่มก่อนนัดนี้จบ
  cout << (clash ? "CLASH" : "OK") << '\n';
}`;

const lineOf = lineFinder(code, 'sortClash');
const L = {
  decl: lineOf('vector<pair<int, int>> m(n);'),
  read: lineOf('for (auto &[s, e] : m) cin >> s >> e;'),
  sort: lineOf('sort(m.begin(), m.end());'),
  clash0: lineOf('bool clash = false;'),
  loop: lineOf('for (int i = 0; i + 1 < n; i++)'),
  cmp: lineOf('if (m[i + 1].first < m[i].second) clash = true;'),
  out: lineOf('cout << (clash ? "CLASH" : "OK")'),
};

function parse(text: string, _options: Options) {
  const lines = splitLines(text);
  const errors: ParseError[] = [];
  const head = lines.length > 0 ? tokens(lines[0]) : [];
  let n: number | null = null;
  if (head.length !== 1) {
    errors.push({ line: 1, message: 'Line 1 must be n, the number of meetings (one integer).' });
  } else {
    n = parseIntStrict(head[0], LIMITS.n);
    if (n === null) errors.push({ line: 1, message: `n must be an integer between ${LIMITS.n.min} and ${LIMITS.n.max}.` });
  }

  const rows = lines.slice(1);
  if (n !== null) {
    const countError = lineCountError(n, rows.length, 'meeting');
    if (countError) errors.push(countError);
  }
  const meetings: SortClashInput['meetings'] = [];
  rows.forEach((row, k) => {
    const lineNo = k + 2;
    const t = tokens(row);
    if (t.length !== 2) {
      errors.push({ line: lineNo, message: 'A meeting line must be "s e" (two integers).' });
      return;
    }
    const s = parseIntStrict(t[0], LIMITS.time);
    const e = parseIntStrict(t[1], LIMITS.time);
    if (s === null || e === null) {
      errors.push({ line: lineNo, message: `s and e must be integers between ${LIMITS.time.min} and ${LIMITS.time.max}.` });
    } else if (s >= e) {
      errors.push({ line: lineNo, message: `A meeting is [s, e), so s must be less than e (got ${s} and ${e}).` });
    } else {
      meetings.push({ s, e });
    }
  });

  if (errors.length > 0) return { ok: false as const, errors: byLine(errors) };
  return { ok: true as const, value: { meetings } };
}

function trace({ meetings }: SortClashInput): Step<IntervalsView>[] {
  const n = meetings.length;
  const steps: Step<IntervalsView>[] = [];
  const axisMax = Math.max(10, ...meetings.map((q) => q.e));
  let rows: IntervalRow[] = meetings.map((q, k) => ({ id: k + 1, s: q.s, e: q.e }));
  let sorted = false;
  let clash = false;
  let i: number | null = null;
  const clashAt: number[] = [];

  const view = (readout: string, active: number | null = null): IntervalsView => ({
    rows: rows.map((r) => ({ ...r })),
    axisMax,
    sorted,
    active,
    clashAt: [...clashAt],
    readout,
  });
  const push = (line: number[], narration: string, v: IntervalsView, started = true) =>
    steps.push({
      line,
      narration,
      vars: { n, m: pairsVar(rows.map((r) => [r.s, r.e] as const)), clash: started ? clash : null, i },
      view: v,
    });

  push(
    [L.decl, L.read],
    `อ่านนัดประชุม ${n} นัดเก็บใน m เป็นคู่ (s, e) ตามลำดับที่รับเข้ามา ตัวเลข #k คือนัดที่ k ในอินพุต`,
    view('m in input order'),
    false,
  );
  rows = [...rows].sort((p, q) => p.s - q.s || p.e - q.e || p.id - q.id);
  sorted = true;
  push(
    [L.sort],
    'sort เรียง pair ตาม s ก่อน ถ้า s เท่ากันค่อยตัดสินด้วย e ตอนนี้นัดที่เริ่มเร็วสุดอยู่บนสุด ถ้ามีนัดชนกันสักคู่ ก็ต้องมีคู่ที่ติดกันชนกันด้วย',
    view('sorted by (s, e)'),
    false,
  );
  push([L.clash0], 'ตั้ง clash = false แล้วจะเช็กแค่ n - 1 คู่ที่อยู่ติดกัน', view('clash = false'));
  for (let k = 0; k + 1 < n; k++) {
    i = k;
    const next = rows[k + 1];
    const cur = rows[k];
    const hit = next.s < cur.e;
    if (hit) {
      clash = true;
      clashAt.push(k);
    }
    push(
      [L.loop, L.cmp],
      hit
        ? `i = ${k}: m[${k + 1}].first = ${next.s} น้อยกว่า m[${k}].second = ${cur.e} นัดถัดไปเริ่มก่อนนัดนี้จบ จึงชนกัน clash = true`
        : `i = ${k}: m[${k + 1}].first = ${next.s} ไม่น้อยกว่า m[${k}].second = ${cur.e} นัดนี้จบก่อนหรือพอดีกับที่นัดถัดไปเริ่ม ไม่ชนกัน${clash ? ' (clash ยังเป็น true จากคู่ก่อนหน้า)' : ''}`,
      view(`${next.s} < ${cur.e} ? ${hit ? 'yes: clash' : 'no'}`, k),
    );
  }
  i = null;
  push([L.loop], `i + 1 = ${n} ไม่น้อยกว่า n แล้ว ออกจากลูป ลูปไม่มี break จึงเช็กครบทุกคู่ที่ติดกัน`, view(`clash = ${clash}`));
  push([L.out], `พิมพ์ ${clash ? 'CLASH' : 'OK'}`, view(clash ? 'CLASH' : 'OK'));
  return steps;
}

const sortClash: AlgorithmModule<SortClashInput, IntervalsView> = {
  code,
  inputFormat: 'Line 1: n, the number of meetings (1 to 12). Then n lines "s e": a meeting occupying [s, e), with 0 <= s < e <= 99.',
  options: [],
  examples: [
    { name: 'Ten meetings, one clash', input: '10\n30 40\n5 12\n60 75\n14 20\n42 55\n24 31\n80 90\n57 59\n77 79\n20 22' },
    { name: 'Nothing overlaps', input: '5\n20 30\n0 10\n30 45\n10 20\n50 60' },
    { name: 'Meetings that only touch', input: '4\n10 20\n1 10\n20 30\n35 40' },
  ],
  parse,
  trace,
  Renderer: IntervalsRenderer,
};

export default sortClash;
