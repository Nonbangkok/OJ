import type { AlgorithmModule, Options, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { arrayVar } from '../../varShapes';
import { splitLines } from '../../parseUtil';
import PointerRowRenderer, { withPointerRowReserve, type PointerRowView } from '../../renderers/foundations/PointerRowRenderer';
import { parseArrayProblem } from './shared';

export interface FlexWindowInput {
  a: number[];
  s: number;
}

const LIMITS = { n: { min: 1, max: 12 }, value: { min: 0, max: 99 }, s: { min: 0, max: 999 } };

// Copied from CP-Author/lessons/foundations/05-techniques/sliding-window.md ("Template: ช่วงที่ยาวที่สุดที่ผลรวมไม่เกิน S (ค่าไม่ติดลบ)").
// Nothing changed.
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

int main() {
  ios::sync_with_stdio(false);
  cin.tie(nullptr);
  int n;
  long long s;
  cin >> n >> s;
  vector<long long> a(n);
  for (auto &v : a) cin >> v;   // ทุกตัว >= 0

  long long sum = 0;
  int best = 0, l = 0;
  for (int r = 0; r < n; r++) {
    sum += a[r];                 // 1. ขยายขวา
    while (sum > s) {            // 2. หดซ้ายจนกว่าจะใช้ได้ (ใช้ while ไม่ใช่ if)
      sum -= a[l];
      l++;
    }
    best = max(best, r - l + 1); // 3. [l, r] ใช้ได้ (ถ้า l > r คือหน้าต่างว่าง ยาว 0)
  }
  cout << best << '\n';
}`;

const lineOf = lineFinder(code, 'slidingWindowFlexible');
const L = (() => {
  const loop = lineOf('for (int r = 0; r < n; r++) {');
  return {
    sum0: lineOf('long long sum = 0;'),
    best0: lineOf('int best = 0, l = 0;'),
    loop,
    grow: lineOf('sum += a[r];', loop),
    check: lineOf('while (sum > s) {', loop),
    shrinkSum: lineOf('sum -= a[l];', loop),
    shrinkL: lineOf('l++;', loop),
    record: lineOf('best = max(best, r - l + 1);', loop),
    out: lineOf('cout << best'),
  };
})();

function parse(text: string, _options: Options) {
  const r = parseArrayProblem(splitLines(text), {
    head: 'n S',
    extras: [{ name: 'S', ...LIMITS.s }],
    n: LIMITS.n,
    value: LIMITS.value,
    sorted: false,
  });
  if ('errors' in r) return r;
  return { ok: true as const, value: { a: r.a, s: r.extras[0] } };
}

export interface FlexWindowView extends PointerRowView {
  best: number;
}

function trace({ a, s }: FlexWindowInput): Step<FlexWindowView>[] {
  const n = a.length;
  const steps: Step<FlexWindowView>[] = [];
  let sum = 0;
  let best = 0;
  let bestFrom = 0;
  let l = 0;
  let r: number | null = null;
  let started = false;

  const range = (from: number, to: number): number[] => Array.from({ length: Math.max(0, to - from + 1) }, (_, q) => from + q);
  const view = (
    readout: string,
    extra: { highlight?: number[]; badges?: { index: number; text: string }[]; result?: number[] } = {},
  ): FlexWindowView => ({
    values: a,
    pointers: r === null ? [{ name: 'l', index: l }] : [{ name: 'l', index: l }, { name: 'r', index: r }],
    window: r === null ? null : [l, r],
    dimmed: [],
    highlight: extra.highlight ?? [],
    result: extra.result ?? [],
    badges: extra.badges ?? [],
    readout,
    best,
  });
  const push = (line: number[], narration: string, v: FlexWindowView) =>
    steps.push({
      line,
      narration,
      vars: {
        n,
        s,
        a: arrayVar(a, { highlight: v.window ? range(v.window[0], v.window[1]) : [], marks: { l, r } }),
        sum: started ? sum : null,
        best,
        l,
        r,
      },
      view: v,
    });

  push([L.sum0, L.best0], `เริ่มที่ sum = 0, best = 0, l = 0 ทุกตัวไม่ติดลบ จึงหดขอบซ้ายได้อย่างเดียวโดยไม่ต้องถอยกลับ ผลรวมไม่เกิน S = ${s}`, view(`S = ${s}`));
  for (let q = 0; q < n; q++) {
    r = q;
    sum += a[q];
    started = true;
    push(
      [L.loop, L.grow],
      `r = ${q} ขยายขวา เติม a[${q}] = ${a[q]} sum = ${sum} หน้าต่าง [${l}, ${q}]`,
      view(`sum += a[${q}] (${a[q]}) = ${sum}`, { highlight: [q], badges: [{ index: q, text: '+' }] }),
    );
    for (;;) {
      if (sum > s) {
        push(
          [L.check],
          `sum = ${sum} มากกว่า S = ${s} หน้าต่างผิดเงื่อนไข ต้องหดซ้าย (while ไม่ใช่ if เพราะอาจต้องเอาออกหลายตัว)`,
          view(`${sum} > ${s}`, { highlight: [l] }),
        );
        const out = a[l];
        sum -= out;
        const leaving = l;
        l++;
        push(
          [L.shrinkSum, L.shrinkL],
          `เอา a[${leaving}] = ${out} ออก sum = ${sum} แล้ว l++ เป็น ${l}${l > q ? ' หน้าต่างว่างแล้ว' : ''}`,
          view(`sum -= a[${leaving}] (${out}) = ${sum}`, { highlight: [leaving], badges: [{ index: leaving, text: '−' }] }),
        );
      } else {
        push([L.check], `sum = ${sum} ไม่เกิน S = ${s} แล้ว หน้าต่างใช้ได้ หยุดหด`, view(`${sum} <= ${s}`));
        break;
      }
    }
    const len = q - l + 1;
    if (len > best) {
      best = len;
      bestFrom = l;
    }
    push(
      [L.record],
      len === 0
        ? `หน้าต่าง [${l}, ${q}] ว่าง ยาว 0 best = ${best}`
        : `[${l}, ${q}] ใช้ได้ ยาว ${len} best = max(best, ${len}) = ${best}`,
      view(`r - l + 1 = ${len}   (best = ${best})`, { highlight: range(l, q) }),
    );
  }
  r = null;
  const winner = range(bestFrom, bestFrom + best - 1);
  push([L.loop], `r = ${n} ไม่น้อยกว่า n แล้ว ออกจากลูป`, view(`best = ${best}`, { result: winner }));
  push([L.out], `พิมพ์ best = ${best}${best > 0 ? ` (ช่วง [${bestFrom}, ${bestFrom + best - 1}])` : ''}`, view(`best = ${best}`, { result: winner }));
  return steps;
}

const slidingWindowFlexible: AlgorithmModule<FlexWindowInput, FlexWindowView> = {
  code,
  inputFormat: 'Line 1: n and S (n from 1 to 12, S from 0 to 999). Line 2: the n array values, each from 0 to 99 (never negative).',
  options: [],
  examples: [
    { name: 'Ten values, S = 9', input: '10 9\n4 1 3 2 5 1 1 2 6 1' },
    { name: "The lesson's walk-through", input: '6 5\n3 1 2 1 4 1' },
    { name: 'One value is bigger than S', input: '6 4\n2 9 1 1 2 1' },
  ],
  parse,
  trace: (input) => withPointerRowReserve(trace(input)),
  Renderer: PointerRowRenderer,
};

export default slidingWindowFlexible;
