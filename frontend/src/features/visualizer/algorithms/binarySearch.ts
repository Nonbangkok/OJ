import type { AlgorithmModule, Options, ParseError, Step } from '../types';
import { parseIntStrict, splitLines, tokens } from '../parseUtil';
import ArrayRenderer, { type ArrayView } from '../renderers/ArrayRenderer';

export type BinarySearchMode = 'lower_bound' | 'upper_bound' | 'find';
export interface BinarySearchInput {
  a: number[];
  x: number;
  mode: BinarySearchMode;
}

const MAX_N = 32;
const MAX_ABS = 999;

// Copied from CP-Author/lessons/foundations/04-binary-search/binary-search-array.md, plus hasValue for `find`.
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

// ดัชนีแรกที่ a[i] >= x  (ถ้าไม่มีได้ n)   -- เหมือน std::lower_bound
int firstAtLeast(const vector<int> &a, int x) {
  int lo = 0, hi = (int)a.size();      // [0, lo) < x,  [hi, n) >= x
  while (lo < hi) {
    int mid = lo + (hi - lo) / 2;      // lo <= mid < hi เสมอ
    if (a[mid] < x) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

// ดัชนีแรกที่ a[i] > x   (ถ้าไม่มีได้ n)   -- เหมือน std::upper_bound
int firstGreater(const vector<int> &a, int x) {
  int lo = 0, hi = (int)a.size();      // [0, lo) <= x,  [hi, n) > x
  while (lo < hi) {
    int mid = lo + (hi - lo) / 2;
    if (a[mid] <= x) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

// ดัชนีสุดท้ายที่ a[i] <= x  (ถ้าไม่มีได้ -1)
int lastAtMost(const vector<int> &a, int x) {
  return firstGreater(a, x) - 1;
}

// find: a[lo] == x ?  (lo จาก firstAtLeast)
bool hasValue(const vector<int> &a, int x) {
  int lo = firstAtLeast(a, x);
  return lo < (int)a.size() && a[lo] == x;
}

int main() {
  ios::sync_with_stdio(false);
  cin.tie(nullptr);
  int n, q;
  cin >> n >> q;
  vector<int> a(n);
  for (int &v : a) cin >> v;
  sort(a.begin(), a.end());            // binary search ใช้ได้กับข้อมูลที่เรียงแล้วเท่านั้น

  while (q--) {
    int x;
    cin >> x;
    int lb = firstAtLeast(a, x);
    int ub = firstGreater(a, x);

    // แบบ STL ได้ผลเท่ากันทุกครั้ง
    int lb2 = lower_bound(a.begin(), a.end(), x) - a.begin();
    int ub2 = upper_bound(a.begin(), a.end(), x) - a.begin();
    assert(lb == lb2 && ub == ub2);

    cout << "first >= x at " << lb
         << ", last <= x at " << lastAtMost(a, x)
         << ", x appears " << ub - lb << " time(s)\n";
  }
}`;

const codeLines = code.split('\n');
/** 1-based line of the first line containing `needle`, searching from line `from` (1-based). */
function lineOf(needle: string, from = 1): number {
  for (let i = from - 1; i < codeLines.length; i++) if (codeLines[i].includes(needle)) return i + 1;
  throw new Error(`binarySearch code is missing: ${needle}`);
}

const L = (() => {
  const lbFn = lineOf('int firstAtLeast');
  const ubFn = lineOf('int firstGreater');
  const hasFn = lineOf('bool hasValue');
  return {
    lb: { init: lineOf('int lo = 0', lbFn), loop: lineOf('while (lo < hi)', lbFn), mid: lineOf('int mid', lbFn), lo: lineOf('if (a[mid] < x)', lbFn), hi: lineOf('else hi = mid', lbFn), ret: lineOf('return lo;', lbFn) },
    ub: { init: lineOf('int lo = 0', ubFn), loop: lineOf('while (lo < hi)', ubFn), mid: lineOf('int mid', ubFn), lo: lineOf('if (a[mid] <= x)', ubFn), hi: lineOf('else hi = mid', ubFn), ret: lineOf('return lo;', ubFn) },
    check: lineOf('return lo < (int)a.size()', hasFn),
  };
})();

function parse(text: string, options: Options) {
  const rawMode = options.mode ?? 'lower_bound';
  const mode: BinarySearchMode = rawMode === 'upper_bound' || rawMode === 'find' ? rawMode : 'lower_bound';
  const lines = splitLines(text);
  const errors: ParseError[] = [];
  let a: number[] = [];
  let x = 0;
  let sortable = false;

  if (lines.length === 0 || tokens(lines[0]).length === 0) {
    errors.push({ line: 1, message: 'Line 1 must list the array: 1 to 32 integers.' });
  } else {
    const toks = tokens(lines[0]);
    if (toks.length > MAX_N) {
      errors.push({ line: 1, message: `The array has ${toks.length} values; at most ${MAX_N} are allowed.` });
    } else {
      const nums = toks.map((t) => parseIntStrict(t, { min: -MAX_ABS, max: MAX_ABS }));
      const bad = nums.findIndex((v) => v === null);
      if (bad !== -1) {
        errors.push({ line: 1, message: `"${toks[bad]}" is not an integer between -${MAX_ABS} and ${MAX_ABS}.` });
      } else {
        a = nums as number[];
        if (a.some((v, i) => i > 0 && a[i - 1] > v)) {
          errors.push({ line: 1, message: 'The array must be sorted in non-decreasing order.' });
          sortable = true;
        }
      }
    }
  }

  if (lines.length < 2 || tokens(lines[1]).length === 0) {
    errors.push({ line: 2, message: 'Line 2 must hold the value x to search for.' });
  } else {
    const t = tokens(lines[1]);
    const v = t.length === 1 ? parseIntStrict(t[0], { min: -MAX_ABS, max: MAX_ABS }) : null;
    if (v === null) errors.push({ line: 2, message: `x must be one integer between -${MAX_ABS} and ${MAX_ABS}.` });
    else x = v;
  }
  if (lines.length > 2) errors.push({ line: 3, message: 'Only two lines are expected: the array, then x.' });

  if (errors.length > 0) {
    if (sortable && errors.length === 1) {
      const sorted = [...a].sort((p, q) => p - q).join(' ');
      return { ok: false as const, errors, fix: { label: 'Sort it for me', text: `${sorted}\n${tokens(lines[1])[0]}` } };
    }
    return { ok: false as const, errors };
  }
  return { ok: true as const, value: { a, x, mode } };
}

function trace(input: BinarySearchInput): Step<ArrayView>[] {
  const { a, x, mode } = input;
  const n = a.length;
  const upper = mode === 'upper_bound';
  const f = upper ? L.ub : L.lb;
  const cmp = upper ? '<=' : '<';
  const opp = upper ? '>' : '>=';
  const steps: Step<ArrayView>[] = [];
  let lo = 0;
  let hi = n;
  let mid: number | null = null;

  const view = (result: number | null, highlight: number[] = [], showMid = true): ArrayView => ({
    values: a,
    pointers: [
      { name: 'lo', index: lo },
      { name: 'hi', index: hi },
      ...(showMid && mid !== null ? [{ name: 'mid', index: mid }] : []),
    ],
    range: [lo, hi],
    highlight,
    result,
  });
  const vars = () => ({ n, x, lo, hi, mid });
  const push = (line: number[], narration: string, v: ArrayView) => steps.push({ line, narration, vars: vars(), view: v });

  push(
    [f.init],
    `เริ่มที่ lo = 0, hi = ${n} ช่วง [lo, hi) คือส่วนที่ยังไม่รู้ ตอนนี้ยังไม่รู้อะไรเลย`,
    view(null, [], false),
  );
  while (lo < hi) {
    mid = lo + Math.floor((hi - lo) / 2);
    push([f.loop, f.mid], `mid = ${mid}, a[${mid}] = ${a[mid]} (lo + (hi - lo) / 2)`, view(null, [mid]));
    const red = upper ? a[mid] <= x : a[mid] < x;
    if (red) {
      lo = mid + 1;
      push([f.lo], `mid = ${mid}, a[${mid}] = ${a[mid]} ${cmp} x = ${x} จึงขยับ lo = mid + 1`, view(null, [mid]));
    } else {
      hi = mid;
      push([f.lo, f.hi], `mid = ${mid}, a[${mid}] = ${a[mid]} ${opp} x = ${x} จึงขยับ hi = mid`, view(null, [mid]));
    }
  }
  mid = null;
  const name = upper ? 'firstGreater' : 'firstAtLeast';
  if (mode !== 'find') {
    push([f.ret], `lo == hi ช่วงที่ไม่รู้ว่างแล้ว ${name} = ${lo}${lo === n ? ' (ไม่มีตัวแบบนั้น จึงได้ n)' : ''}`, view(lo, lo < n ? [lo] : []));
    return steps;
  }
  push([f.ret], `lo == hi ช่วงที่ไม่รู้ว่างแล้ว firstAtLeast = ${lo}`, view(null, lo < n ? [lo] : []));
  const found = lo < n && a[lo] === x;
  push(
    [L.check],
    found
      ? `lo < n และ a[${lo}] = ${a[lo]} == x = ${x} จึงเจอ x ที่ดัชนี ${lo}`
      : lo >= n
        ? `lo = ${lo} == n จึงไม่มี a[lo] ให้เช็ก x = ${x} ไม่อยู่ในอาร์เรย์`
        : `a[${lo}] = ${a[lo]} != x = ${x} จึงไม่เจอ x ในอาร์เรย์`,
    view(found ? lo : -1, found ? [lo] : []),
  );
  return steps;
}

const binarySearch: AlgorithmModule<BinarySearchInput, ArrayView> = {
  code,
  inputFormat: 'Line 1: the sorted array (1 to 32 integers, each between -999 and 999). Line 2: the value x to search for.',
  options: [
    {
      key: 'mode',
      label: 'Search',
      choices: [
        { value: 'lower_bound', label: 'First index with a[i] >= x (lower_bound)' },
        { value: 'upper_bound', label: 'First index with a[i] > x (upper_bound)' },
        { value: 'find', label: 'Find x (index, or -1)' },
      ],
      defaultValue: 'lower_bound',
    },
  ],
  examples: [
    { name: 'Distinct values', input: '1 3 5 7 9 11 13\n9' },
    { name: 'Duplicates, upper bound', input: '2 4 4 4 4 7 9\n4', options: { mode: 'upper_bound' } },
    { name: 'x is not in the array', input: '1 3 5 7 9 11 13\n8', options: { mode: 'find' } },
    { name: 'x is past the end', input: '1 3 5 7\n100' },
  ],
  parse,
  trace,
  Renderer: ArrayRenderer,
};

export default binarySearch;
