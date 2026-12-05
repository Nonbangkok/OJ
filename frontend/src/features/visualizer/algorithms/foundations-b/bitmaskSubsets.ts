import type { AlgorithmModule, Options, ParseError, Step, VarValue } from '../../types';
import { lineFinder } from '../../codeLines';
import { byLine, parseIntStrict, splitLines, tokens } from '../../parseUtil';
import { arrayVar } from '../../varShapes';
import BitsRenderer, { withBitsReserve, type BitsView } from '../../renderers/foundations-b/BitsRenderer';

export type BitmaskMethod = 'direct' | 'incremental' | 'both';
export interface BitmaskInput {
  n: number;
  target: number;
  w: number[];
  method: BitmaskMethod;
}

const MAX_N = 5;
const MAX_W = 99;
const MAX_TARGET = 999;

// Copied verbatim from CP-Author/lessons/foundations/06-math-tools/bitmasks.md ("ไล่ทุกเซตย่อย"): count the subsets
// whose weights sum to `target`, once by testing every bit of every mask and once by building on `mask & (mask - 1)`.
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

int main() {
  int n;
  long long target;
  cin >> n >> target;
  vector<long long> w(n);
  for (auto &x : w) cin >> x;

  // แบบตรง ๆ: O(2^n * n)
  long long count = 0;
  for (int mask = 0; mask < (1 << n); mask++) {
    long long sum = 0;
    for (int i = 0; i < n; i++)
      if ((mask >> i) & 1) sum += w[i];
    if (sum == target) count++;
  }

  // แบบต่อยอด: ผลรวมของ mask = ผลรวมของ mask ที่ตัดบิตต่ำสุดออก + ชิ้นนั้น, O(2^n)
  vector<long long> sumOf(1 << n, 0);
  long long count2 = (target == 0);  // mask = 0 คือเซตว่าง ผลรวม 0
  for (int mask = 1; mask < (1 << n); mask++) {
    int low = __builtin_ctz(mask);
    sumOf[mask] = sumOf[mask & (mask - 1)] + w[low];
    if (sumOf[mask] == target) count2++;
  }

  cout << count << ' ' << count2 << '\n';  // สองค่านี้ต้องเท่ากัน
}`;

const at = lineFinder(code, 'bitmaskSubsets');
const L = (() => {
  const count = at('long long count = 0;');
  const directLoop = at('for (int mask = 0; mask < (1 << n); mask++) {', count);
  const sumOf = at('vector<long long> sumOf(1 << n, 0);');
  const incLoop = at('for (int mask = 1; mask < (1 << n); mask++) {', sumOf);
  return {
    read: at('cin >> n >> target;'),
    readW: at('for (auto &x : w) cin >> x;'),
    count,
    directLoop,
    sumInit: at('long long sum = 0;', directLoop),
    bitLoop: at('for (int i = 0; i < n; i++)', directLoop),
    bitTest: at('if ((mask >> i) & 1) sum += w[i];', directLoop),
    compare: at('if (sum == target) count++;', directLoop),
    sumOf,
    count2: at('long long count2 = (target == 0);', sumOf),
    incLoop,
    low: at('int low = __builtin_ctz(mask);', incLoop),
    calc: at('sumOf[mask] = sumOf[mask & (mask - 1)] + w[low];', incLoop),
    incCompare: at('if (sumOf[mask] == target) count2++;', incLoop),
    out: at('cout << count', incLoop),
  };
})();

const bitsOf = (v: number, width: number): number[] => Array.from({ length: width }, (_, i) => (v >> i) & 1);

function trace(input: BitmaskInput): Step<BitsView>[] {
  const { n, target, w, method } = input;
  const size = 1 << n;
  const steps: Step<BitsView>[] = [];
  const caption = { label: 'w[i]', cells: w.map((x) => String(x)) as (string | null)[] };

  let mask: number | null = null;
  let i: number | null = null;
  let sum: number | null = null;
  let low: number | null = null;
  let count: number | null = null;
  let count2: number | null = null;
  let sumOf: number[] | null = null;
  let phase: 'direct' | 'incremental' = 'direct';

  const subsetText = (m: number) => `subset = {${w.map((x, k) => ((m >> k) & 1 ? `w[${k}]=${x}` : null)).filter((s) => s !== null).join(', ')}}`;
  const view = (opts: { highlight?: number[]; focus?: number | null; changed?: 'sum' | 'count' | 'count2' | 'sumOf' | null; prev?: boolean } = {}): BitsView => {
    const rows: BitsView['rows'] = [
      mask === null
        ? { label: 'mask', bits: bitsOf(0, n), value: '-', dim: Array.from({ length: n }, (_, p) => p) }
        : { label: 'mask', bits: bitsOf(mask, n), value: String(mask), highlight: opts.highlight },
    ];
    if (opts.prev && mask !== null) {
      const prev = mask & (mask - 1);
      rows.push({ label: 'prev', bits: bitsOf(prev, n), value: String(prev) });
    }
    const first = phase === 'direct'
      ? { label: 'sum', value: sum === null ? '-' : String(sum), changed: opts.changed === 'sum' }
      : { label: 'sumOf[mask]', value: mask !== null && sumOf && mask > 0 ? String(sumOf[mask]) : '-', changed: opts.changed === 'sumOf' };
    const last = phase === 'direct'
      ? { label: 'count', value: count === null ? '-' : String(count), changed: opts.changed === 'count' }
      : { label: 'count2', value: count2 === null ? '-' : String(count2), changed: opts.changed === 'count2' };
    return {
      width: n,
      rows,
      captions: caption,
      focus: opts.focus ?? null,
      boxes: [first, { label: 'target', value: String(target) }, last],
      note: mask === null ? '' : subsetText(mask),
    };
  };
  const vars = (): Record<string, VarValue> => {
    const v: Record<string, VarValue> = { n, target, w: arrayVar(w) };
    if (mask !== null) v.mask = mask;
    if (i !== null) v.i = i;
    if (sum !== null) v.sum = sum;
    if (low !== null) v.low = low;
    if (count !== null) v.count = count;
    if (sumOf !== null) v.sumOf = arrayVar(sumOf, { highlight: mask !== null && mask > 0 ? [mask] : [] });
    if (count2 !== null) v.count2 = count2;
    return v;
  };
  const push = (line: number[], narration: string, v: BitsView) => steps.push({ line, narration, vars: vars(), view: v });

  push(
    [L.read, L.readW],
    `อ่าน n = ${n}, target = ${target} และน้ำหนัก w = [${w.join(', ')}] ของ ${n} ชิ้นมีเซตย่อยทั้งหมด 2^${n} = ${size} เซต แทนด้วย mask 0 ถึง ${size - 1}`,
    view(),
  );

  const directCount = (() => {
    let c = 0;
    for (let m = 0; m < size; m++) {
      let s = 0;
      for (let k = 0; k < n; k++) if ((m >> k) & 1) s += w[k];
      if (s === target) c++;
    }
    return c;
  })();

  if (method === 'incremental') {
    count = directCount;
    push([L.count, L.directLoop], `(ข้ามส่วนแบบตรง ๆ ไป ในโค้ดมันนับ count ได้ ${directCount} ก่อนมาถึงส่วนแบบต่อยอด)`, view());
  } else {
    count = 0;
    push([L.count], 'count = 0 เริ่มนับเซตย่อยที่ผลรวมเท่ากับ target', view({ changed: 'count' }));
    for (let m = 0; m < size; m++) {
      mask = m;
      i = null;
      sum = 0;
      push(
        [L.directLoop, L.sumInit],
        `mask = ${m} (${m.toString(2).padStart(n, '0')} ในฐานสอง) แทน ${subsetText(m).replace('subset = ', 'เซต ')} เริ่มต้น sum = 0`,
        view({ changed: 'sum' }),
      );
      for (let k = 0; k < n; k++) {
        i = k;
        const on = (m >> k) & 1;
        if (on) sum += w[k];
        push(
          [L.bitLoop, L.bitTest],
          on
            ? `i = ${k}: (mask >> ${k}) & 1 = 1 บิตนี้เปิดอยู่ จึงบวก w[${k}] = ${w[k]} sum = ${sum}`
            : `i = ${k}: (mask >> ${k}) & 1 = 0 บิตนี้ปิดอยู่ ไม่บวก sum ยังเป็น ${sum}`,
          view({ highlight: [k], focus: k, changed: on ? 'sum' : null }),
        );
      }
      i = null;
      const hit = sum === target;
      if (hit) count += 1;
      push(
        [L.compare],
        hit ? `sum = ${sum} == target = ${target} จึง count++ เป็น ${count}` : `sum = ${sum} != target = ${target} ไม่นับ`,
        view({ changed: hit ? 'count' : null }),
      );
    }
    push([L.directLoop], `mask = ${size} ไม่น้อยกว่า 1 << n = ${size} แล้ว จบลูปแบบตรง ๆ count = ${count}`, view());
  }

  if (method !== 'direct') {
    phase = 'incremental';
    mask = null;
    i = null;
    sum = null;
    sumOf = Array.from({ length: size }, () => 0);
    push([L.sumOf], `สร้าง sumOf ขนาด 1 << n = ${size} ตัว ค่าเริ่มต้น 0`, view());
    count2 = target === 0 ? 1 : 0;
    push([L.count2], `count2 = (target == 0) = ${count2} mask = 0 คือเซตว่าง ผลรวม 0 นับเมื่อ target เป็น 0`, view({ changed: 'count2' }));
    for (let m = 1; m < size; m++) {
      mask = m;
      low = 31 - Math.clz32(m & -m);
      push(
        [L.incLoop, L.low],
        `mask = ${m} (${m.toString(2).padStart(n, '0')}) บิตต่ำสุดที่เป็น 1 อยู่ที่ low = ${low} (__builtin_ctz)`,
        view({ highlight: [low] }),
      );
      const prev = m & (m - 1);
      sumOf[m] = sumOf[prev] + w[low];
      push(
        [L.calc],
        `mask & (mask - 1) = ${prev} คือ mask ที่ตัดบิตต่ำสุดออก sumOf[${m}] = sumOf[${prev}] + w[${low}] = ${sumOf[prev]} + ${w[low]} = ${sumOf[m]}`,
        view({ highlight: [low], changed: 'sumOf', prev: true }),
      );
      const hit = sumOf[m] === target;
      if (hit) count2 += 1;
      push(
        [L.incCompare],
        hit ? `sumOf[${m}] = ${sumOf[m]} == target = ${target} จึง count2++ เป็น ${count2}` : `sumOf[${m}] = ${sumOf[m]} != target = ${target} ไม่นับ`,
        view({ changed: hit ? 'count2' : null }),
      );
    }
  }

  push(
    [L.out],
    method === 'direct'
      ? `พิมพ์ count = ${count} (ในโค้ดจริงจะพิมพ์ count2 ตามหลังด้วย แต่ตอนนี้เราดูเฉพาะแบบตรง ๆ)`
      : `พิมพ์ ${count} ${count2} สองค่านี้ต้องเท่ากัน เพราะสองแบบนับเซตย่อยชุดเดียวกัน`,
    view(),
  );
  return steps;
}

function parse(text: string, options: Options) {
  const raw = options.method;
  const method: BitmaskMethod = raw === 'incremental' || raw === 'both' ? raw : 'direct';
  const lines = splitLines(text);
  const errors: ParseError[] = [];
  let n = 0;
  let target = 0;
  let w: number[] = [];

  const head = lines.length > 0 ? tokens(lines[0]) : [];
  if (head.length !== 2) {
    errors.push({ line: 1, message: `Must hold n and target: n from 1 to ${MAX_N}, target from 0 to ${MAX_TARGET}.` });
  } else {
    const pn = parseIntStrict(head[0], { min: 1, max: MAX_N });
    const pt = parseIntStrict(head[1], { min: 0, max: MAX_TARGET });
    if (pn === null) errors.push({ line: 1, message: `n must be an integer from 1 to ${MAX_N}.` });
    else n = pn;
    if (pt === null) errors.push({ line: 1, message: `target must be an integer from 0 to ${MAX_TARGET}.` });
    else target = pt;
  }
  if (lines.length < 2) {
    errors.push({ line: 2, message: `Must list the ${n || 'n'} weights.` });
  } else {
    const toks = tokens(lines[1]);
    const nums = toks.map((t) => parseIntStrict(t, { min: 0, max: MAX_W }));
    const bad = nums.findIndex((v) => v === null);
    if (bad !== -1) errors.push({ line: 2, message: `"${toks[bad]}" is not an integer between 0 and ${MAX_W}.` });
    else if (n > 0 && toks.length !== n) errors.push({ line: 2, message: `Found ${toks.length} weights but n = ${n}.` });
    else w = nums as number[];
  }
  if (lines.length > 2) errors.push({ line: 3, message: 'Only two lines are expected: n and target, then the weights.' });
  if (errors.length > 0) return { ok: false as const, errors: byLine(errors) };
  return { ok: true as const, value: { n, target, w, method } as BitmaskInput };
}

const bitmaskSubsets: AlgorithmModule<BitmaskInput, BitsView> = {
  code,
  inputFormat: 'Line 1: n target (n is 1 to 5 items, target is 0 to 999). Line 2: the n weights, each an integer from 0 to 99.',
  options: [
    {
      key: 'method',
      label: 'Trace',
      choices: [
        { value: 'direct', label: 'Direct: test every bit of every mask' },
        { value: 'incremental', label: 'Incremental: build on mask & (mask - 1)' },
        { value: 'both', label: 'Both, as the program runs them' },
      ],
      defaultValue: 'direct',
    },
  ],
  examples: [
    { name: 'Three items, target 8', input: '3 8\n3 5 8' },
    { name: 'Build on mask & (mask - 1)', input: '3 8\n3 5 8', options: { method: 'incremental' } },
    { name: 'Five items, both methods', input: '5 10\n2 3 5 7 1', options: { method: 'both' } },
    { name: 'target = 0 counts the empty set', input: '3 0\n4 0 6' },
  ],
  parse,
  trace: (input) => withBitsReserve(trace(input)),
  Renderer: BitsRenderer,
};

export default bitmaskSubsets;
