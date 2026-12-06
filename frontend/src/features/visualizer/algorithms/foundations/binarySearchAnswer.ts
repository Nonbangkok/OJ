import type { AlgorithmModule, Options, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { arrayVar } from '../../varShapes';
import { splitLines } from '../../parseUtil';
import AnswerSearchRenderer, { type AnswerSearchView, type CheckRow } from '../../renderers/foundations/AnswerSearchRenderer';
import { parseArrayProblem } from './shared';

export interface AnswerSearchInput {
  /** Seconds each machine needs for one item. */
  t: number[];
  /** Items wanted. */
  m: number;
}

const LIMITS = { n: { min: 1, max: 8 }, t: { min: 1, max: 30 }, m: { min: 1, max: 60 } };

// Copied from CP-Author/lessons/foundations/04-binary-search/binary-search-answer.md ("Template", the machines problem).
// Nothing changed.
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

int n;
long long m;
vector<long long> t;

// ภายใน T วินาที ผลิตได้ครบ M ชิ้นไหม   (F F ... F T T ... T)
bool ok(long long T) {
  long long made = 0;
  for (long long ti : t) {
    made += T / ti;
    if (made >= m) return true;        // หยุดทันที กันผลรวมล้น
  }
  return false;
}

int main() {
  ios::sync_with_stdio(false);
  cin.tie(nullptr);
  cin >> n >> m;
  t.resize(n);
  for (long long &v : t) cin >> v;

  long long lo = 0;                                // 0 วินาทีผลิตไม่ได้เลย: ok(lo) เท็จ
  long long hi = *min_element(t.begin(), t.end()) * m;  // เครื่องที่เร็วสุดทำคนเดียวก็ทัน: ok(hi) จริง
  while (hi - lo > 1) {
    long long mid = lo + (hi - lo) / 2;
    if (ok(mid)) hi = mid;
    else lo = mid;
  }
  cout << hi << '\n';                              // ค่าแรกที่ ok เป็นจริง
}`;

const lineOf = lineFinder(code, 'binarySearchAnswer');
const L = (() => {
  const okFn = lineOf('bool ok(long long T) {');
  const mainFn = lineOf('int main() {');
  const loop = lineOf('while (hi - lo > 1) {', mainFn);
  return {
    okFn,
    made0: lineOf('long long made = 0;', okFn),
    each: lineOf('for (long long ti : t) {', okFn),
    add: lineOf('made += T / ti;', okFn),
    early: lineOf('if (made >= m) return true;', okFn),
    no: lineOf('return false;', okFn),
    lo0: lineOf('long long lo = 0;', mainFn),
    hi0: lineOf('long long hi = *min_element', mainFn),
    loop,
    mid: lineOf('long long mid = lo + (hi - lo) / 2;', loop),
    yes: lineOf('if (ok(mid)) hi = mid;', loop),
    else: lineOf('else lo = mid;', loop),
    out: lineOf('cout << hi', mainFn),
  };
})();

function parse(text: string, _options: Options) {
  const r = parseArrayProblem(splitLines(text), {
    head: 'n M',
    extras: [{ name: 'M', ...LIMITS.m }],
    n: LIMITS.n,
    value: LIMITS.t,
    sorted: false,
  });
  if ('errors' in r) return r;
  return { ok: true as const, value: { t: r.a, m: r.extras[0] } };
}

function trace({ t, m }: AnswerSearchInput): Step<AnswerSearchView>[] {
  const n = t.length;
  const steps: Step<AnswerSearchView>[] = [];
  const history: { value: number; ok: boolean }[] = [];
  let lo = 0;
  let hi = 0;
  let max = 1;
  let mid: number | null = null;
  let check: AnswerSearchView['check'] = null;
  let answer: number | null = null;
  let T: number | null = null;
  let made: number | null = null;
  let ti: number | null = null;
  let at: number | null = null;

  const view = (): AnswerSearchView => ({
    max,
    lo,
    hi,
    mid,
    history: history.map((p) => ({ ...p })),
    check: check ? { ...check, rows: check.rows.map((row) => ({ ...row })) } : null,
    answer,
    machines: n,
  });
  const push = (line: number[], narration: string) =>
    steps.push({
      line,
      narration,
      vars: { n, m, t: arrayVar(t, { highlight: at === null ? [] : [at] }), lo, hi, mid, T, made, ti },
      view: view(),
    });
  const rowsFor = (upTo: number, state: CheckRow['state'], T0: number, skippedFrom: number | null): CheckRow[] =>
    t.map((q, i) => ({
      t: q,
      made: i <= upTo ? Math.floor(T0 / q) : null,
      state: skippedFrom !== null && i >= skippedFrom ? 'skipped' : i === upTo ? state : i < upTo ? 'done' : 'pending',
    }));

  push([L.lo0], 'ตั้ง lo = 0 เพราะ 0 วินาทีผลิตไม่ได้เลย ok(lo) เท็จแน่นอน');
  hi = Math.min(...t) * m;
  max = hi;
  push([L.hi0], `ตั้ง hi = เครื่องที่เร็วสุด (t = ${Math.min(...t)}) × M = ${hi} ให้เครื่องที่เร็วสุดทำคนเดียวก็ทัน ok(hi) จริงแน่นอน คำตอบอยู่ระหว่าง lo กับ hi`);
  while (hi - lo > 1) {
    mid = lo + Math.floor((hi - lo) / 2);
    push([L.loop, L.mid], `hi - lo = ${hi - lo} มากกว่า 1 จึงยังวนต่อ mid = ${lo} + (${hi} - ${lo}) / 2 = ${mid}`);
    T = mid;
    made = 0;
    check = { T: mid, rows: rowsFor(-1, 'pending', mid, null), total: 0, goal: m, verdict: null };
    push([L.okFn, L.made0, L.yes], `เรียก ok(${mid}) ถามว่า ${mid} วินาทีผลิตได้ครบ ${m} ชิ้นไหม เริ่มนับ made = 0`);
    let verdict = false;
    for (let i = 0; i < n; i++) {
      ti = t[i];
      at = i;
      made += Math.floor(mid / ti);
      const early = made >= m;
      check = {
        T: mid,
        rows: rowsFor(i, 'current', mid, early && i + 1 < n ? i + 1 : null),
        total: made,
        goal: m,
        verdict: early ? true : null,
      };
      push(
        [L.each, L.add, L.early],
        early
          ? `เครื่องที่ ${i + 1} (t = ${ti}) ทำได้ ${mid} / ${ti} = ${Math.floor(mid / ti)} ชิ้น made = ${made} ถึง M = ${m} แล้ว return true ทันที${i + 1 < n ? ' ไม่ต้องดูเครื่องที่เหลือ' : ''}`
          : `เครื่องที่ ${i + 1} (t = ${ti}) ทำได้ ${mid} / ${ti} = ${Math.floor(mid / ti)} ชิ้น made = ${made} ยังไม่ถึง M = ${m}`,
      );
      if (early) {
        verdict = true;
        break;
      }
    }
    ti = null;
    at = null;
    if (!verdict) {
      check = { T: mid, rows: rowsFor(n - 1, 'done', mid, null), total: made, goal: m, verdict: false };
      push([L.no], `ดูครบทุกเครื่องแล้ว made = ${made} ยังน้อยกว่า M = ${m} จึง return false`);
    }
    history.push({ value: mid, ok: verdict });
    if (verdict) {
      hi = mid;
      push([L.yes], `ok(${mid}) เป็นจริง ${mid} วินาทีก็พอ คำตอบไม่เกิน ${mid} จึงตั้ง hi = mid = ${hi}`);
    } else {
      lo = mid;
      push([L.yes, L.else], `ok(${mid}) เป็นเท็จ ${mid} วินาทียังไม่พอ จึงตั้ง lo = mid = ${lo}`);
    }
    check = null;
    T = null;
    made = null;
    mid = null;
  }
  push([L.loop], `hi - lo = ${hi - lo} ไม่มากกว่า 1 แล้ว lo กับ hi ติดกัน ออกจากลูป ok(lo) เท็จ ok(hi) จริง`);
  answer = hi;
  push([L.out], `พิมพ์ hi = ${hi} ค่าแรกที่ ok เป็นจริง คือเวลาน้อยที่สุดที่ผลิตได้ครบ ${m} ชิ้น`);
  return steps;
}

const binarySearchAnswer: AlgorithmModule<AnswerSearchInput, AnswerSearchView> = {
  code,
  inputFormat: 'Line 1: n (machines, 1 to 8) and M (items wanted, 1 to 60). Line 2: t for each machine, the seconds it needs per item (each 1 to 30).',
  options: [],
  examples: [
    { name: "The lesson's walk-through", input: '3 10\n2 3 7' },
    { name: 'Five machines, M = 40', input: '5 40\n4 5 9 12 20' },
    { name: 'One fast machine among slow ones', input: '4 30\n3 3 3 25' },
  ],
  parse,
  trace,
  Renderer: AnswerSearchRenderer,
};

export default binarySearchAnswer;
