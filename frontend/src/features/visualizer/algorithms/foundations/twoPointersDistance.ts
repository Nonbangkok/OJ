import type { AlgorithmModule, Options, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { arrayVar } from '../../varShapes';
import { splitLines } from '../../parseUtil';
import PointerRowRenderer, { withPointerRowReserve, type PointerRowView } from '../../renderers/foundations/PointerRowRenderer';
import { num, parseArrayProblem } from './shared';

export interface SlowFastInput {
  a: number[];
  d: number;
}

const LIMITS = { n: { min: 1, max: 12 }, value: { min: -9, max: 99 }, d: { min: 0, max: 999 } };

// Copied from CP-Author/lessons/foundations/05-techniques/two-pointers.md ("ตัวอย่างหลัก: นับคู่ที่ห่างกันไม่เกิน D").
// Nothing changed.
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

int main() {
  ios::sync_with_stdio(false);
  cin.tie(nullptr);
  int n;
  long long d;
  cin >> n >> d;
  vector<long long> a(n);
  for (auto &v : a) cin >> v;   // เรียงจากน้อยไปมากแล้ว

  long long pairs = 0;
  int i = 0;                     // slow: ตัวแรกที่ยังห่างจาก a[j] ไม่เกิน d
  for (int j = 0; j < n; j++) {  // fast
    while (a[j] - a[i] > d) i++;
    pairs += j - i;              // คู่ (i, j), (i+1, j), ..., (j-1, j)
  }
  cout << pairs << '\n';
}`;

const lineOf = lineFinder(code, 'twoPointersDistance');
const L = {
  pairs: lineOf('long long pairs = 0;'),
  i: lineOf('int i = 0;'),
  loop: lineOf('for (int j = 0; j < n; j++)'),
  shift: lineOf('while (a[j] - a[i] > d) i++;'),
  add: lineOf('pairs += j - i;'),
  out: lineOf("cout << pairs"),
};

function parse(text: string, _options: Options) {
  const r = parseArrayProblem(splitLines(text), {
    head: 'n D',
    extras: [{ name: 'D', ...LIMITS.d }],
    n: LIMITS.n,
    value: LIMITS.value,
    sorted: true,
  });
  if ('errors' in r) return r;
  return { ok: true as const, value: { a: r.a, d: r.extras[0] } };
}

export interface SlowFastView extends PointerRowView {
  /** The running count of pairs. */
  total: number;
}

function trace({ a, d }: SlowFastInput): Step<SlowFastView>[] {
  const n = a.length;
  const steps: Step<SlowFastView>[] = [];
  let pairs = 0;
  let i = 0;
  let j: number | null = null;

  const view = (readout: string, opts: { highlight?: number[]; window?: [number, number] | null } = {}): SlowFastView => ({
    values: a,
    pointers: j === null ? [{ name: 'i', index: i }] : [{ name: 'i', index: i }, { name: 'j', index: j }],
    window: opts.window ?? null,
    dimmed: j === null ? [] : a.map((_, k) => k).filter((k) => k < i || k > (j as number)),
    highlight: opts.highlight ?? [],
    result: [],
    badges: [],
    readout,
    total: pairs,
  });
  const push = (line: number[], narration: string, v: SlowFastView) =>
    steps.push({
      line,
      narration,
      vars: {
        n,
        d,
        a: arrayVar(a, { highlight: j === null ? [] : [j], marks: { i, j } }),
        pairs,
        i,
        j,
      },
      view: v,
    });

  push([L.pairs, L.i], 'เริ่มนับ pairs = 0 และให้ i = 0 (slow) ส่วน j (fast) จะเดินไปข้างหน้าทีละช่อง ทั้งคู่ไม่เคยถอยหลัง', view(`pairs = 0, i = 0, D = ${d}`));
  for (let k = 0; k < n; k++) {
    j = k;
    push([L.loop], `j = ${j} (fast) เป็นตัวขวาสุดของคู่ที่กำลังนับ`, view(`j = ${j}`, { highlight: [j] }));
    for (;;) {
      const gap = a[j] - a[i];
      const text = `a[${j}] - a[${i}] = ${num(a[j])} - ${num(a[i])} = ${gap}`;
      if (gap > d) {
        push([L.shift], `${text} มากกว่า D = ${d} a[${i}] ห่างจาก a[${j}] เกินไป และจะห่างเกินสำหรับ j ถัดไปด้วย เลยทิ้งมัน i++`, view(`${text} > ${d}`, { highlight: [i, j] }));
        i++;
      } else {
        push([L.shift], `${text} ไม่เกิน D = ${d} หยุดขยับ i ตอนนี้ i = ${i} คือตัวแรกที่ยังห่างจาก a[${j}] ไม่เกิน D`, view(`${text} <= ${d}`, { highlight: [i, j] }));
        break;
      }
    }
    const add = j - i;
    pairs += add;
    push(
      [L.add],
      add === 0
        ? `j - i = 0 ยังไม่มีคู่ที่ลงท้ายที่ j = ${j} pairs = ${pairs}`
        : `i ถึง j - 1 (${add} ตัว) จับคู่กับ a[${j}] ได้ทั้งหมด จึงบวก j - i = ${add} pairs = ${pairs}`,
      view(`pairs += ${j} - ${i} = ${add}   (pairs = ${pairs})`, { highlight: [j], window: add > 0 ? [i, j - 1] : null }),
    );
  }
  j = null;
  push([L.loop], `j = ${n} ไม่น้อยกว่า n แล้ว จึงออกจากลูป`, view(`j = ${n}`));
  push([L.out], `พิมพ์ pairs = ${pairs}`, view(`pairs = ${pairs}`));
  return steps;
}

const twoPointersDistance: AlgorithmModule<SlowFastInput, SlowFastView> = {
  code,
  inputFormat: 'Line 1: n and D (n from 1 to 12, D from 0 to 999). Line 2: the n array values in sorted order, each from -9 to 99.',
  options: [],
  examples: [
    { name: 'Eight values, D = 4', input: '8 4\n0 1 1 5 6 9 9 20' },
    { name: "The lesson's walk-through", input: '5 3\n1 2 4 7 8' },
    { name: 'Everything close together', input: '6 100\n3 5 8 13 21 34' },
  ],
  parse,
  trace: (input) => withPointerRowReserve(trace(input)),
  Renderer: PointerRowRenderer,
};

export default twoPointersDistance;
