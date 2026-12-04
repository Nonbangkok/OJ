import type { AlgorithmModule, Options, ParseError, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { arrayVar } from '../../varShapes';
import { byLine, parseIntStrict, splitLines, tokens } from '../../parseUtil';
import PointerRowRenderer, { withPointerRowReserve, type PointerRowView } from '../../renderers/foundations/PointerRowRenderer';
import { parseRow } from './shared';

export interface LowerBoundInput {
  v: number[];
  queries: number[];
}

const LIMITS = { n: { min: 1, max: 12 }, q: { min: 1, max: 4 }, value: { min: -9, max: 99 } };

// Copied from CP-Author/lessons/foundations/02-stl/containers-sorting.md ("lower_bound: ค้นในข้อมูลที่เรียงแล้ว", the full program).
// Nothing changed. sort, erase(unique(...)) and lower_bound are library calls the lesson does not open up, so each is drawn
// as ONE step (the row after the call, and `it` where lower_bound lands); no inner comparison is invented.
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

int main() {
  ios::sync_with_stdio(false);
  cin.tie(nullptr);
  int n, q;
  cin >> n >> q;
  vector<long long> v(n);
  for (auto &x : v) cin >> x;
  sort(v.begin(), v.end());
  v.erase(unique(v.begin(), v.end()), v.end());   // v = ค่าที่ต่างกัน เรียงแล้ว

  while (q--) {
    long long x;
    cin >> x;
    auto it = lower_bound(v.begin(), v.end(), x);  // ตัวแรกที่ >= x
    int smaller = it - v.begin();                  // จำนวนค่าที่ต่างกันที่ < x
    bool found = (it != v.end() && *it == x);      // เช็ก end() ก่อนเสมอ
    cout << (found ? "YES" : "NO") << ' ' << smaller << '\n';
  }
}`;

const lineOf = lineFinder(code, 'sortUniqueLowerBound');
const L = (() => {
  const loop = lineOf('while (q--) {');
  return {
    vec: lineOf('vector<long long> v(n);'),
    read: lineOf('for (auto &x : v) cin >> x;'),
    sort: lineOf('sort(v.begin(), v.end());'),
    erase: lineOf('v.erase(unique(v.begin(), v.end()), v.end());'),
    loop,
    x: lineOf('long long x;', loop),
    cin: lineOf('cin >> x;', loop),
    it: lineOf('auto it = lower_bound(v.begin(), v.end(), x);', loop),
    smaller: lineOf('int smaller = it - v.begin();', loop),
    found: lineOf('bool found = (it != v.end() && *it == x);', loop),
    out: lineOf('cout << (found ? "YES" : "NO")', loop),
  };
})();

function parse(text: string, _options: Options) {
  const lines = splitLines(text);
  const errors: ParseError[] = [];
  const head = lines.length > 0 ? tokens(lines[0]) : [];
  let n: number | null = null;
  let q: number | null = null;
  if (head.length !== 2) {
    errors.push({ line: 1, message: 'Must be "n q" (two integers).' });
  } else {
    n = parseIntStrict(head[0], LIMITS.n);
    q = parseIntStrict(head[1], LIMITS.q);
    if (n === null) errors.push({ line: 1, message: `n must be an integer between ${LIMITS.n.min} and ${LIMITS.n.max}.` });
    if (q === null) errors.push({ line: 1, message: `q must be an integer between ${LIMITS.q.min} and ${LIMITS.q.max}.` });
  }
  const rows = ([[2, 'the array', n, 'n', LIMITS.n], [3, 'the queries', q, 'q', LIMITS.q]] as const).map(([lineNo, noun, expected, name, len]) => {
    const row = parseRow(lines[lineNo - 1], lineNo, { noun, minLen: len.min, maxLen: len.max, min: LIMITS.value.min, max: LIMITS.value.max });
    if (row.error) {
      errors.push(row.error);
    } else if (row.values && expected !== null && row.values.length !== expected) {
      errors.push({ line: lineNo, message: `Must hold exactly ${name} = ${expected} integers; it has ${row.values.length}.` });
    }
    return row.values;
  });
  if (lines.length > 3) errors.push({ line: 4, message: 'Only three lines are expected: "n q", the array, then the queries.' });
  if (errors.length > 0) return { ok: false as const, errors: byLine(errors) };
  return { ok: true as const, value: { v: rows[0] as number[], queries: rows[1] as number[] } };
}

function trace({ v: input, queries }: LowerBoundInput): Step<PointerRowView>[] {
  const steps: Step<PointerRowView>[] = [];
  let v = [...input];
  let x: number | null = null;
  let it: number | null = null;
  let smaller: number | null = null;
  let found: boolean | null = null;
  const n = input.length;
  let q: number = queries.length;

  const view = (readout: string, extra: { highlight?: number[]; result?: number[] } = {}): PointerRowView => ({
    values: [...v],
    pointers: it === null ? [] : [{ name: 'it', index: it }],
    window: null,
    dimmed: it === null ? [] : v.map((_, k) => k).filter((k) => k < (it as number)),
    highlight: extra.highlight ?? [],
    result: extra.result ?? [],
    badges: [],
    readout,
  });
  const push = (line: number[], narration: string, vw: PointerRowView) =>
    steps.push({
      line,
      narration,
      vars: { n, q, v: arrayVar(v, { highlight: vw.highlight.concat(vw.result), marks: { it } }), x, it, smaller, found },
      view: vw,
    });

  push([L.vec, L.read], `อ่านค่ามา ${n} ตัวเก็บใน v ตามลำดับที่รับเข้ามา ยังไม่เรียง`, view('v in input order'));
  v = [...v].sort((p, q) => p - q);
  push([L.sort], 'sort เรียง v จากน้อยไปมาก ค่าที่ซ้ำจะมาอยู่ติดกัน (วาดเป็นก้าวเดียว เพราะบทเรียนเรียก sort ตรง ๆ)', view('sorted'));
  v = [...new Set(v)];
  push(
    [L.erase],
    `unique ยุบตัวที่ติดกันและเท่ากัน แล้ว erase ทิ้งส่วนท้ายที่เป็นขยะ เหลือ ${v.length} ค่าที่ต่างกัน เรียงแล้ว`,
    view('v = distinct values, sorted'),
  );
  queries.forEach((qx) => {
    q--;
    x = qx;
    it = null;
    smaller = null;
    found = null;
    push([L.loop, L.x, L.cin], `while (q--) ตรวจ q ที่เหลือแล้วลดลง ตอนนี้ q = ${q} รับคำถามถัดไป x = ${qx}`, view(`x = ${qx}`));
    it = v.findIndex((d) => d >= qx);
    if (it === -1) it = v.length;
    push(
      [L.it],
      it === v.length
        ? `lower_bound หาตัวแรกที่ >= ${qx} ไม่มี จึงคืน v.end() it ชี้ถัดจากตัวสุดท้าย (ดัชนี ${it})`
        : `lower_bound คืนตัวแรกที่ >= ${qx} คือ v[${it}] = ${v[it]}`,
      view(`first value >= ${qx}`, { highlight: it < v.length ? [it] : [] }),
    );
    smaller = it;
    push([L.smaller], `smaller = it - v.begin() = ${it} มีค่าที่ต่างกัน ${it} ค่าที่น้อยกว่า ${qx}`, view(`smaller = ${smaller}`, { highlight: it < v.length ? [it] : [] }));
    found = it < v.length && v[it] === qx;
    push(
      [L.found],
      it === v.length
        ? `it == v.end() จึงไม่อ่าน *it (เช็ก end() ก่อนเสมอ) found = false`
        : found
          ? `it != v.end() และ *it = ${v[it]} เท่ากับ x จึง found = true`
          : `it != v.end() แต่ *it = ${v[it]} ไม่เท่ากับ x = ${qx} จึง found = false`,
      view(`found = ${found}`, { result: found ? [it] : [] }),
    );
    push([L.out], `พิมพ์ ${found ? 'YES' : 'NO'} ${smaller}`, view(`${found ? 'YES' : 'NO'} ${smaller}`, { result: found ? [it] : [] }));
  });
  return steps;
}

const sortUniqueLowerBound: AlgorithmModule<LowerBoundInput, PointerRowView> = {
  code,
  inputFormat: 'Line 1: n and q (n from 1 to 12, q from 1 to 4). Line 2: the n array values (any order), Line 3: the q values x to look up. All values are from -9 to 99.',
  options: [],
  examples: [
    { name: 'Repeats, three queries', input: '10 3\n7 3 7 1 9 3 7 5 1 9\n5 8 0' },
    { name: 'A query past the end', input: '5 2\n20 10 40 10 30\n40 50' },
    { name: 'One value', input: '1 2\n4\n4 3' },
  ],
  parse,
  trace: (input) => withPointerRowReserve(trace(input)),
  Renderer: PointerRowRenderer,
};

export default sortUniqueLowerBound;
