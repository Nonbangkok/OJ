import type { AlgorithmModule, Options, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { arrayVar } from '../../varShapes';
import { splitLines } from '../../parseUtil';
import PointerRowRenderer, { withPointerRowReserve, type PointerRowView } from '../../renderers/foundations/PointerRowRenderer';
import { parseArrayProblem } from './shared';

export interface FixedWindowInput {
  a: number[];
  k: number;
  x: number;
}

const LIMITS = { n: { min: 1, max: 12 }, value: { min: -9, max: 99 }, k: { min: 1, max: 12 }, x: { min: -999, max: 999 } };

// Copied from CP-Author/lessons/foundations/05-techniques/sliding-window.md ("Template: นับว่ามีกี่หน้าต่างยาว K ที่ผลรวมอย่างน้อย X").
// Nothing changed.
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

int main() {
  ios::sync_with_stdio(false);
  cin.tie(nullptr);
  int n, k;
  long long x;
  cin >> n >> k >> x;
  vector<long long> a(n);
  for (auto &v : a) cin >> v;

  long long sum = 0;
  for (int i = 0; i < k; i++) sum += a[i];   // หน้าต่างแรก [0, k-1]
  int good = (sum >= x);

  for (int i = k; i < n; i++) {
    sum += a[i];        // ตัวใหม่เข้าทางขวา
    sum -= a[i - k];    // ตัวเก่าออกทางซ้าย
    if (sum >= x) good++;
  }
  cout << good << '\n';
}`;

const lineOf = lineFinder(code, 'slidingWindowFixed');
const L = (() => {
  const loop = lineOf('for (int i = k; i < n; i++) {');
  return {
    sum0: lineOf('long long sum = 0;'),
    first: lineOf('for (int i = 0; i < k; i++) sum += a[i];'),
    good0: lineOf('int good = (sum >= x);'),
    loop,
    add: lineOf('sum += a[i];', loop),
    rem: lineOf('sum -= a[i - k];', loop),
    check: lineOf('if (sum >= x) good++;', loop),
    out: lineOf('cout << good'),
  };
})();

function parse(text: string, _options: Options) {
  const r = parseArrayProblem(splitLines(text), {
    head: 'n K X',
    extras: [{ name: 'K', ...LIMITS.k }, { name: 'X', ...LIMITS.x }],
    n: LIMITS.n,
    value: LIMITS.value,
    sorted: false,
    refine: (n, [k]) => (k > n ? `K = ${k} is longer than the array (n = ${n}).` : null),
  });
  if ('errors' in r) return r;
  return { ok: true as const, value: { a: r.a, k: r.extras[0], x: r.extras[1] } };
}

export interface FixedWindowView extends PointerRowView {
  good: number;
}

function trace({ a, k, x }: FixedWindowInput): Step<FixedWindowView>[] {
  const n = a.length;
  const steps: Step<FixedWindowView>[] = [];
  let sum = 0;
  let good = 0;
  let i: number | null = null;

  const view = (
    readout: string,
    window: [number, number] | null,
    extra: { highlight?: number[]; badges?: { index: number; text: string }[] } = {},
  ): FixedWindowView => ({
    values: a,
    pointers: i === null || i >= n ? [] : [{ name: 'i', index: i }],
    window,
    dimmed: [],
    highlight: extra.highlight ?? [],
    result: [],
    badges: extra.badges ?? [],
    readout,
    good,
  });
  const push = (line: number[], narration: string, v: FixedWindowView, started = true) =>
    steps.push({
      line,
      narration,
      vars: {
        n,
        k,
        x,
        a: arrayVar(a, { highlight: v.window && v.window[1] >= v.window[0] ? Array.from({ length: v.window[1] - v.window[0] + 1 }, (_, q) => (v.window as [number, number])[0] + q) : [], marks: { i } }),
        sum: started ? sum : null,
        good,
        i,
      },
      view: v,
    });

  push([L.sum0], 'เริ่มด้วย sum = 0 ยังไม่มีอะไรอยู่ในหน้าต่าง', view('sum = 0', null), false);
  for (let q = 0; q < k; q++) {
    i = q;
    sum += a[q];
    push(
      [L.first],
      q === 0 ? `i = 0 เติม a[0] = ${a[0]} sum = ${sum}` : `i = ${q} เติม a[${q}] = ${a[q]} เข้ามาที่ขวา sum = ${sum}`,
      view(`sum = ${sum}`, [0, q], { highlight: [q] }),
    );
  }
  good = sum >= x ? 1 : 0;
  push(
    [L.good0],
    `หน้าต่างแรก [0, ${k - 1}] sum = ${sum} ${sum >= x ? `>= X = ${x} จึงผ่าน good = 1` : `< X = ${x} จึงไม่ผ่าน good = 0`}`,
    view(`sum = ${sum} ${sum >= x ? '>=' : '<'} X = ${x}`, [0, k - 1]),
  );
  for (let q = k; q < n; q++) {
    i = q;
    sum += a[q];
    push(
      [L.loop, L.add],
      `i = ${q} ตัวใหม่ a[${q}] = ${a[q]} เข้าทางขวา sum = ${sum} ตอนนี้หน้าต่างยาว ${k + 1} ชั่วคราว`,
      view(`sum += a[${q}] (${a[q]}) = ${sum}`, [q - k, q], { highlight: [q], badges: [{ index: q, text: '+' }] }),
    );
    sum -= a[q - k];
    push(
      [L.rem],
      `ตัวเก่า a[${q - k}] = ${a[q - k]} ออกทางซ้าย sum = ${sum} หน้าต่างกลับมายาว ${k} คือ [${q - k + 1}, ${q}] ใช้แค่สองตัวที่เปลี่ยน ไม่ต้องบวกใหม่ทั้งหมด`,
      view(`sum -= a[${q - k}] (${a[q - k]}) = ${sum}`, [q - k + 1, q], { highlight: [q - k], badges: [{ index: q - k, text: '−' }] }),
    );
    const pass = sum >= x;
    if (pass) good++;
    push(
      [L.check],
      pass ? `sum = ${sum} >= X = ${x} จึงผ่าน good = ${good}` : `sum = ${sum} < X = ${x} จึงไม่ผ่าน good ยังเป็น ${good}`,
      view(`sum = ${sum} ${pass ? '>=' : '<'} X = ${x}`, [q - k + 1, q]),
    );
  }
  i = n;
  push([L.out], `ครบทุกหน้าต่างแล้ว พิมพ์ good = ${good}`, view(`good = ${good}`, null));
  return steps;
}

const slidingWindowFixed: AlgorithmModule<FixedWindowInput, FixedWindowView> = {
  code,
  inputFormat: 'Line 1: n, K and X (n from 1 to 12, K from 1 to n, X from -999 to 999). Line 2: the n array values, each from -9 to 99.',
  options: [],
  examples: [
    { name: 'Ten days, K = 4', input: '10 4 20\n3 8 1 9 4 7 2 6 5 5' },
    { name: "The lesson's walk-through", input: '6 3 7\n2 1 5 1 3 2' },
    { name: 'The window is the whole array', input: '4 4 10\n3 3 3 3' },
  ],
  parse,
  trace: (input) => withPointerRowReserve(trace(input)),
  Renderer: PointerRowRenderer,
};

export default slidingWindowFixed;
