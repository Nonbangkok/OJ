import type { AlgorithmModule, Options, ParseError, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { arrayVar } from '../../varShapes';
import { byLine, parseIntStrict, splitLines, tokens } from '../../parseUtil';
import PointerRowRenderer, { type PointerRowView } from '../../renderers/foundations/PointerRowRenderer';
import { isSorted, num, parseRow } from './shared';

export interface TwoPointersInput {
  a: number[];
  x: number;
}

const LIMITS = { n: { min: 1, max: 12 }, value: { min: -9, max: 99 }, x: { min: -999, max: 999 } };

// Copied from CP-Author/lessons/foundations/05-techniques/two-pointers.md ("Template: หาคู่ที่รวมได้ X ในอาเรย์ที่เรียงแล้ว").
// Nothing changed.
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

int main() {
  ios::sync_with_stdio(false);
  cin.tie(nullptr);
  int n;
  long long x;
  cin >> n >> x;
  vector<long long> a(n);
  for (auto &v : a) cin >> v;
  // ถ้าโจทย์ไม่รับประกันว่าเรียงแล้ว ต้อง sort(a.begin(), a.end()) ก่อน

  int l = 0, r = n - 1;
  bool found = false;
  while (l < r) {              // l < r เพราะต้องเป็นสองตัวคนละตำแหน่ง
    long long sum = a[l] + a[r];
    if (sum == x) {
      found = true;
      break;
    }
    if (sum < x) l++;          // a[l] เล็กเกินไปสำหรับทุกคู่ที่เหลือ
    else r--;                  // a[r] ใหญ่เกินไปสำหรับทุกคู่ที่เหลือ
  }

  if (found) cout << "YES " << l + 1 << ' ' << r + 1 << '\n';
  else cout << "NO\n";
}`;

const lineOf = lineFinder(code, 'twoPointers');
const L = {
  init: lineOf('int l = 0, r = n - 1;'),
  found0: lineOf('bool found = false;'),
  loop: lineOf('while (l < r)'),
  sum: lineOf('long long sum = a[l] + a[r];'),
  eq: lineOf('if (sum == x) {'),
  setFound: lineOf('found = true;'),
  brk: lineOf('break;'),
  lt: lineOf('if (sum < x) l++;'),
  gt: lineOf('else r--;'),
  yes: lineOf('if (found) cout'),
  no: lineOf('else cout << "NO\\n";'),
};

function parse(text: string, _options: Options) {
  const lines = splitLines(text);
  const errors: ParseError[] = [];
  const head = lines.length > 0 ? tokens(lines[0]) : [];
  let n: number | null = null;
  let x = 0;
  if (head.length !== 2) {
    errors.push({ line: 1, message: 'Line 1 must be "n X" (two integers).' });
  } else {
    n = parseIntStrict(head[0], LIMITS.n);
    const xv = parseIntStrict(head[1], LIMITS.x);
    if (n === null) errors.push({ line: 1, message: `n must be an integer between ${LIMITS.n.min} and ${LIMITS.n.max}.` });
    if (xv === null) errors.push({ line: 1, message: `X must be an integer between ${LIMITS.x.min} and ${LIMITS.x.max}.` });
    else x = xv;
  }

  let a: number[] = [];
  let sortable = false;
  const row = parseRow(lines[1], 2, { noun: 'the array', minLen: LIMITS.n.min, maxLen: LIMITS.n.max, min: LIMITS.value.min, max: LIMITS.value.max });
  if (row.error) {
    errors.push(row.error);
  } else if (row.values) {
    a = row.values;
    if (n !== null && a.length !== n) {
      errors.push({ line: 2, message: `Line 2 must hold exactly n = ${n} integers; it has ${a.length}.` });
    } else if (!isSorted(a)) {
      errors.push({ line: 2, message: 'The array must be sorted in non-decreasing order.' });
      sortable = true;
    }
  }
  if (lines.length > 2) errors.push({ line: 3, message: 'Only two lines are expected: "n X", then the array.' });

  if (errors.length > 0) {
    if (sortable && errors.length === 1) {
      return { ok: false as const, errors: byLine(errors), fix: { label: 'Sort it for me', text: `${lines[0]}\n${[...a].sort((p, q) => p - q).join(' ')}` } };
    }
    return { ok: false as const, errors: byLine(errors) };
  }
  return { ok: true as const, value: { a, x } };
}

export interface TwoPointersView extends PointerRowView {
  /** The pair that sums to X, or [] while searching / when none exists. */
  result: number[];
}

function trace({ a, x }: TwoPointersInput): Step<TwoPointersView>[] {
  const n = a.length;
  const steps: Step<TwoPointersView>[] = [];
  let l = 0;
  let r = n - 1;
  let sum: number | null = null;
  let found = false;

  const view = (readout: string, highlight: number[] = [], result: number[] = []): TwoPointersView => ({
    values: a,
    pointers: [{ name: 'l', index: l }, { name: 'r', index: r }],
    window: null,
    dimmed: a.map((_, i) => i).filter((i) => i < l || i > r),
    highlight,
    result,
    badges: [],
    readout,
  });
  const vars = (resultCells: number[] = []) => ({
    n,
    x,
    a: arrayVar(a, { highlight: resultCells.length > 0 ? resultCells : [l, r].filter((i) => i >= 0 && i < n), marks: { l, r } }),
    l,
    r,
    sum,
    found,
  });
  const push = (line: number[], narration: string, v: TwoPointersView, resultCells: number[] = []) =>
    steps.push({ line, narration, vars: vars(resultCells), view: v });

  push(
    [L.init, L.found0],
    `ตั้ง l = 0 ที่ซ้ายสุด กับ r = ${n - 1} ที่ขวาสุด อาเรย์เรียงแล้ว จึงเดินเข้าหากันได้ และ found = false ไว้ก่อน`,
    view(`l = 0, r = ${n - 1}, X = ${x}`),
  );
  while (l < r) {
    sum = a[l] + a[r];
    const here = `a[${l}] + a[${r}] = ${num(a[l])} + ${num(a[r])} = ${sum}`;
    push(
      [L.loop, L.sum],
      `l = ${l} < r = ${r} จึงเข้าลูป คำนวณ sum = ${here}`,
      view(`${here}   (X = ${x})`, [l, r]),
    );
    if (sum === x) {
      found = true;
      push(
        [L.eq, L.setFound, L.brk],
        `sum = ${sum} เท่ากับ X = ${x} พอดี เจอคู่แล้ว found = true แล้ว break ออกจากลูป`,
        view(`${here} = X`, [l, r], [l, r]),
        [l, r],
      );
      break;
    }
    if (sum < x) {
      push(
        [L.lt],
        `sum = ${sum} น้อยกว่า X = ${x} a[${l}] = ${a[l]} เล็กเกินไปสำหรับทุกคู่ที่เหลือ ทิ้งได้ ขยับ l++`,
        view(`${sum} < ${x}: ทิ้ง a[${l}]`, [l, r]),
      );
      l++;
    } else {
      push(
        [L.lt, L.gt],
        `sum = ${sum} มากกว่า X = ${x} a[${r}] = ${a[r]} ใหญ่เกินไปสำหรับทุกคู่ที่เหลือ ทิ้งได้ ขยับ r--`,
        view(`${sum} > ${x}: ทิ้ง a[${r}]`, [l, r]),
      );
      r--;
    }
  }
  if (found) {
    push([L.yes], `found เป็นจริง จึงพิมพ์ YES ${l + 1} ${r + 1} (ลำดับที่นับจาก 1)`, view(`YES ${l + 1} ${r + 1}`, [], [l, r]), [l, r]);
  } else {
    push(
      [L.loop],
      `l = ${l} ไม่น้อยกว่า r = ${r} แล้ว เหลือตัวเดียวหรือไม่เหลือ จึงออกจากลูป`,
      view(`l = ${l}, r = ${r}: ไม่มีคู่แล้ว`),
    );
    push([L.no], 'found ยังเป็นเท็จ จึงพิมพ์ NO ไม่มีคู่ไหนรวมได้ X', view('NO'));
  }
  return steps;
}

const twoPointers: AlgorithmModule<TwoPointersInput, TwoPointersView> = {
  code,
  inputFormat: 'Line 1: n and X (n from 1 to 12, X from -999 to 999). Line 2: the n array values in sorted order, each from -9 to 99.',
  options: [],
  examples: [
    { name: 'A pair found late', input: '10 25\n1 2 4 5 7 9 12 15 18 20' },
    { name: "The lesson's walk-through", input: '6 10\n1 3 4 6 8 11' },
    { name: 'No pair adds up to X', input: '8 50\n2 5 8 13 21 26 30 34' },
  ],
  parse,
  trace,
  Renderer: PointerRowRenderer,
};

export default twoPointers;
