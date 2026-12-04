import type { AlgorithmModule, ParseError, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { parseIntStrict, splitLines, tokens } from '../../parseUtil';
import MergeSortRenderer, { type MergeSortView } from '../../renderers/intermediate/MergeSortRenderer';
import { arrayVar } from '../../varShapes';

export interface MergeSortInput {
  a: number[];
}

const MAX_N = 12;
const MAX_ABS = 99;

// Copied verbatim from CP-Author/lessons/intermediate/02-divide-and-conquer/divide-and-conquer.md ("Template: merge sort").
// The program reads n and then n values; here the input is the array on one line and n is its length.
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

vector<int> a, buf;

// เรียง a[l, r) (ครึ่งเปิด: รวม l ไม่รวม r)
void mergeSort(int l, int r) {
  if (r - l <= 1) return;                 // base case: ตัวเดียวหรือว่าง เรียงอยู่แล้ว
  int m = (l + r) / 2;
  mergeSort(l, m);                        // divide + conquer: ครึ่งซ้าย
  mergeSort(m, r);                        //                   ครึ่งขวา
  int i = l, j = m, k = l;                // combine: รวมสองครึ่งที่เรียงแล้ว
  while (i < m && j < r) {
    if (a[i] <= a[j]) buf[k++] = a[i++];  // เท่ากันหยิบซ้ายก่อน (stable)
    else buf[k++] = a[j++];
  }
  while (i < m) buf[k++] = a[i++];
  while (j < r) buf[k++] = a[j++];
  for (int t = l; t < r; t++) a[t] = buf[t];
}

int main() {
  ios::sync_with_stdio(false);
  cin.tie(nullptr);
  int n;
  cin >> n;
  a.resize(n);
  buf.resize(n);                          // จองที่ไว้ครั้งเดียว ใช้ร่วมกันทุกระดับ
  for (int &v : a) cin >> v;
  mergeSort(0, n);
  for (int v : a) cout << v << ' ';
  cout << '\n';
}`;

const lineOf = lineFinder(code, 'mergeSort');
const L = (() => {
  const fn = lineOf('void mergeSort(int l, int r)');
  const base = lineOf('if (r - l <= 1) return;', fn);
  const mid = lineOf('int m = (l + r) / 2;', fn);
  const callL = lineOf('mergeSort(l, m);', fn);
  const callR = lineOf('mergeSort(m, r);', fn);
  const init = lineOf('int i = l, j = m, k = l;', fn);
  const whileMain = lineOf('while (i < m && j < r) {', init);
  const cmp = lineOf('if (a[i] <= a[j]) buf[k++] = a[i++];', whileMain);
  return {
    fn, base, mid, callL, callR, init, whileMain, cmp,
    elseTake: lineOf('else buf[k++] = a[j++];', cmp),
    drainL: lineOf('while (i < m) buf[k++] = a[i++];', cmp),
    drainR: lineOf('while (j < r) buf[k++] = a[j++];', cmp),
    copy: lineOf('for (int t = l; t < r; t++) a[t] = buf[t];', cmp),
    callMain: lineOf('mergeSort(0, n);', lineOf('int main()')),
  };
})();

function parse(text: string) {
  const lines = splitLines(text);
  const errors: ParseError[] = [];
  if (lines.length === 0 || tokens(lines[0]).length === 0) {
    return { ok: false as const, errors: [{ line: 0, message: `Enter the array on the first line: 1 to ${MAX_N} integers.` }] };
  }
  const toks = tokens(lines[0]);
  let a: number[] = [];
  if (toks.length > MAX_N) {
    errors.push({ line: 1, message: `The array has ${toks.length} values; at most ${MAX_N} are allowed.` });
  } else {
    const nums = toks.map((t) => parseIntStrict(t, { min: -MAX_ABS, max: MAX_ABS }));
    const bad = nums.findIndex((v) => v === null);
    if (bad !== -1) errors.push({ line: 1, message: `"${toks[bad]}" is not an integer between -${MAX_ABS} and ${MAX_ABS}.` });
    else a = nums as number[];
  }
  if (lines.length > 1) errors.push({ line: 2, message: 'Only one line is expected: the array.' });
  return errors.length > 0 ? { ok: false as const, errors } : { ok: true as const, value: { a } };
}

function trace({ a: input }: MergeSortInput): Step<MergeSortView>[] {
  const n = input.length;
  const a = [...input];
  const buf: number[] = Array(n).fill(0);
  const maxDepth = Math.ceil(Math.log2(Math.max(2, n))) + 1;
  const steps: Step<MergeSortView>[] = [];

  const stack: [number, number][] = [];
  let runs: [number, number][] = [];
  let bufShown: (number | null)[] = Array(n).fill(null);
  let st: { m: number | null; i: number | null; j: number | null; k: number | null; read: number | null; wrote: number | null } = {
    m: null, i: null, j: null, k: null, read: null, wrote: null,
  };

  const push = (line: number[], narration: string) => {
    const top = stack.length > 0 ? stack[stack.length - 1] : null;
    const merging = st.i !== null;
    steps.push({
      line,
      narration,
      vars: {
        n,
        ...(top ? { l: top[0], r: top[1] } : {}),
        ...(st.m !== null ? { m: st.m } : {}),
        ...(merging ? { i: st.i, j: st.j, k: st.k } : {}),
        a: arrayVar(a, { highlight: top ? Array.from({ length: top[1] - top[0] }, (_, x) => top[0] + x) : [] }),
        buf: arrayVar(buf, { marks: { k: st.k } }),
      },
      view: {
        a: [...a],
        buf: [...bufShown],
        l: top ? top[0] : null,
        r: top ? top[1] : null,
        m: st.m,
        i: st.i,
        j: st.j,
        k: st.k,
        read: st.read,
        wrote: st.wrote,
        stack: stack.map(([l, r]) => [l, r] as [number, number]),
        runs: runs.map(([l, r]) => [l, r] as [number, number]),
        maxDepth,
      },
    });
  };
  const clearPointers = () => {
    st = { m: null, i: null, j: null, k: null, read: null, wrote: null };
  };

  const sort = (l: number, r: number, callLine: number) => {
    stack.push([l, r]);
    clearPointers();
    push([callLine, L.fn], `เรียก mergeSort(${l}, ${r}) ช่วง a[${l}, ${r}) มี ${r - l} ตัว`);
    if (r - l <= 1) {
      push([L.base], `base case: r - l = ${r - l} <= 1 ${r - l === 1 ? `a[${l}] = ${a[l]} ตัวเดียว เรียงอยู่แล้ว` : 'ว่าง'} คืนค่ากลับเลย`);
      stack.pop();
      return;
    }
    push([L.base], `r - l = ${r - l} > 1 ยังไม่ใช่ base case ต้องแบ่งต่อ`);
    const m = Math.floor((l + r) / 2);
    st = { ...st, m };
    push([L.mid], `แบ่งครึ่งที่ m = (${l} + ${r}) / 2 = ${m} ซ้ายคือ [${l}, ${m}) ขวาคือ [${m}, ${r})`);
    sort(l, m, L.callL);
    sort(m, r, L.callR);

    let i = l;
    let j = m;
    let k = l;
    bufShown = Array(n).fill(null);
    st = { m, i, j, k, read: null, wrote: null };
    push([L.init], `เริ่ม merge [${l}, ${m}) กับ [${m}, ${r}): i = ${l} ชี้หัวครึ่งซ้าย j = ${m} ชี้หัวครึ่งขวา k = ${l} คือที่เขียนใน buf`);
    const put = (from: number) => {
      buf[k] = a[from];
      bufShown[k] = a[from];
      return k++;
    };
    while (i < m && j < r) {
      if (a[i] <= a[j]) {
        const from = i++;
        const at = put(from);
        st = { m, i, j, k, read: from, wrote: at };
        push([L.whileMain, L.cmp], `หยิบซ้าย: a[${from}] = ${a[from]} <= a[${j}] = ${a[j]} เลยหยิบ ${a[from]} จากครึ่งซ้ายใส่ buf[${at}] (เท่ากันหยิบซ้ายก่อน)`);
      } else {
        const from = j++;
        const at = put(from);
        st = { m, i, j, k, read: from, wrote: at };
        push([L.whileMain, L.cmp, L.elseTake], `หยิบขวา: a[${i}] = ${a[i]} > a[${from}] = ${a[from]} เลยหยิบ ${a[from]} จากครึ่งขวาใส่ buf[${at}]`);
      }
    }
    while (i < m) {
      const from = i++;
      const at = put(from);
      st = { m, i, j, k, read: from, wrote: at };
      push([L.drainL], `ซ้ายเหลือ: ครึ่งขวาหมดแล้ว ใส่ a[${from}] = ${a[from]} ต่อท้ายที่ buf[${at}]`);
    }
    while (j < r) {
      const from = j++;
      const at = put(from);
      st = { m, i, j, k, read: from, wrote: at };
      push([L.drainR], `ขวาเหลือ: ครึ่งซ้ายหมดแล้ว ใส่ a[${from}] = ${a[from]} ต่อท้ายที่ buf[${at}]`);
    }
    for (let t = l; t < r; t++) a[t] = buf[t];
    runs = [...runs.filter(([rl, rr]) => rr <= l || rl >= r), [l, r] as [number, number]].sort((p, q) => p[0] - q[0]);
    st = { m, i, j, k, read: null, wrote: null };
    push([L.copy], `คัดลอก buf[${l}, ${r}) กลับเข้า a ตอนนี้ a[${l}, ${r}) เรียงแล้ว: ${a.slice(l, r).join(' ')}`);
    bufShown = Array(n).fill(null);
    stack.pop();
  };

  sort(0, n, L.callMain);
  clearPointers();
  push([L.callMain], `mergeSort(0, ${n}) จบ a เรียงแล้ว: ${a.join(' ')}`);
  return steps;
}

const mergeSort: AlgorithmModule<MergeSortInput, MergeSortView> = {
  code,
  inputFormat: 'One line: the array to sort, 1 to 12 integers, each between -99 and 99.',
  options: [],
  examples: [
    { name: 'The lesson example', input: '5 2 4 6 1 3' },
    { name: 'Duplicates (ties take the left)', input: '4 7 4 1 7 2 4 1' },
    { name: 'Already sorted', input: '1 2 3 4 5 6 7' },
    { name: 'Reversed, 12 values', input: '12 11 10 9 8 7 6 5 4 3 2 1' },
  ],
  parse,
  trace,
  Renderer: MergeSortRenderer,
};

export default mergeSort;
