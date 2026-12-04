import type { AlgorithmModule, Options, ParseError, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { arrayVar } from '../../varShapes';
import { byLine, lineCountError, parseIntStrict, splitLines, tokens } from '../../parseUtil';
import FenwickRenderer, { type FenwickView } from '../../renderers/advanced-trees/FenwickRenderer';
import { lowbit } from '../../renderers/advanced-trees/fenwickGeometry';

export type { FenwickView };

export interface MedianInput {
  n: number;
  a: number[];
}

const LIMITS = { n: 12, value: { min: -99, max: 99 } } as const;

// Copied verbatim from CP-Author/lessons/advanced/02-fenwick/fenwick-tree.md, the C++ block of
// "Template: median ตัวล่างหลังใส่ค่าแต่ละตัว" (including main). Nothing is changed.
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

int m, topBit;        // m = จำนวนค่าหลังย่อ, topBit = กำลังของสองที่มากที่สุดที่ไม่เกิน m
vector<int> t;        // t นับจำนวน "ครั้งที่เจอค่า" ไม่ใช่ผลรวมของค่า

void add(int i, int delta) {
  for (; i <= m; i += i & -i) t[i] += delta;
}

// ตำแหน่ง p ที่เล็กที่สุดที่ prefix(p) >= k (ต้องมี 1 <= k <= จำนวนทั้งหมด)
int kth(int k) {
  int pos = 0;
  for (int step = topBit; step > 0; step >>= 1) {
    if (pos + step <= m && t[pos + step] < k) {
      pos += step;
      k -= t[pos];
    }
  }
  return pos + 1;
}

int main() {
  ios::sync_with_stdio(false);
  cin.tie(nullptr);
  int n;
  cin >> n;
  vector<int> a(n);
  for (int &x : a) cin >> x;

  // ย่อค่า: vals[0..m-1] เรียงจากน้อยไปมาก ค่า vals[p - 1] อยู่ที่ตำแหน่ง p ของ Fenwick
  vector<int> vals(a);
  sort(vals.begin(), vals.end());
  vals.erase(unique(vals.begin(), vals.end()), vals.end());
  m = vals.size();
  topBit = 1;
  while (topBit * 2 <= m) topBit *= 2;
  t.assign(m + 1, 0);

  for (int i = 0; i < n; i++) {
    int p = lower_bound(vals.begin(), vals.end(), a[i]) - vals.begin() + 1;
    add(p, 1);                                   // ใส่ a[i] ลงใน multiset
    int k = (i + 2) / 2;                         // มี i + 1 ตัว: median ตัวล่างคือตัวที่ (i + 2) / 2
    cout << vals[kth(k) - 1] << (i + 1 < n ? ' ' : '\n');
  }
}`;

const at = lineFinder(code, 'fenwick median');
const L = (() => {
  const add = at('void add(int i, int delta)');
  const kth = at('int kth(int k)');
  const mainFn = at('int main()');
  const loop = at('for (int i = 0; i < n; i++) {', mainFn);
  return {
    addSig: add,
    addFor: at('for (; i <= m; i += i & -i) t[i] += delta;', add),
    kthSig: kth,
    posInit: at('int pos = 0;', kth),
    kthFor: at('for (int step = topBit; step > 0; step >>= 1) {', kth),
    kthIf: at('if (pos + step <= m && t[pos + step] < k) {', kth),
    kthPos: at('pos += step;', kth),
    kthK: at('k -= t[pos];', kth),
    kthRet: at('return pos + 1;', kth),
    readA: at('for (int &x : a) cin >> x;', mainFn),
    valsCopy: at('vector<int> vals(a);', mainFn),
    valsSort: at('sort(vals.begin(), vals.end());', mainFn),
    valsUnique: at('vals.erase(unique(', mainFn),
    mSet: at('m = vals.size();', mainFn),
    topInit: at('topBit = 1;', mainFn),
    topLoop: at('while (topBit * 2 <= m) topBit *= 2;', mainFn),
    tAssign: at('t.assign(m + 1, 0);', mainFn),
    loop,
    pLine: at('int p = lower_bound(', loop),
    addCall: at('add(p, 1);', loop),
    kLine: at('int k = (i + 2) / 2;', loop),
    outLine: at('cout << vals[kth(k) - 1]', loop),
  };
})();

function parse(text: string, _options: Options) {
  const lines = splitLines(text);
  if (lines.length === 0) return { ok: false as const, errors: [{ line: 1, message: 'Enter n on the first line.' }] };
  const head = tokens(lines[0]);
  const n = head.length === 1 ? parseIntStrict(head[0], { min: 1, max: LIMITS.n }) : null;
  if (n === null) return { ok: false as const, errors: [{ line: 1, message: `Line 1 must be a single n from 1 to ${LIMITS.n}.` }] };
  const count = lineCountError(1, lines.length - 1, 'array', 2);
  if (count) return { ok: false as const, errors: [count] };
  const errors: ParseError[] = [];
  const a: number[] = [];
  const toks = tokens(lines[1]);
  if (toks.length !== n) errors.push({ line: 2, message: `Line 2 must hold exactly n = ${n} integers.` });
  else {
    for (const tok of toks) {
      const x = parseIntStrict(tok, LIMITS.value);
      if (x === null) {
        errors.push({ line: 2, message: `Every a[i] must be an integer from ${LIMITS.value.min} to ${LIMITS.value.max}.` });
        break;
      }
      a.push(x);
    }
  }
  if (errors.length > 0) return { ok: false as const, errors: byLine(errors) };
  return { ok: true as const, value: { n, a } };
}

function trace(input: MedianInput): Step<FenwickView>[] {
  const { n, a } = input;
  const vals = [...new Set(a)].sort((x, y) => x - y);
  const m = vals.length;
  let topBit = 1;
  while (topBit * 2 <= m) topBit *= 2;
  const t: number[] = Array<number>(m + 1).fill(0);
  const count: number[] = Array<number>(m + 1).fill(0);
  const outputs: number[] = [];
  const steps: Step<FenwickView>[] = [];
  const bin = (x: number): string => x.toString(2);

  const tVar = (i?: number) => arrayVar(t, i === undefined ? {} : { highlight: [i], marks: { i } });
  const snap = (over: Partial<FenwickView> & { label: string }): FenwickView => ({
    n: m,
    a: count.slice(1),
    t: t.slice(1),
    cur: null,
    visited: [],
    lowbit: null,
    next: null,
    dir: null,
    target: null,
    sum: null,
    caption: 'cells: how many times the value occurs',
    values: vals,
    ...over,
  });
  const emit = (line: number[], narration: string, vars: Step<FenwickView>['vars'], view: FenwickView) =>
    steps.push({ line, narration, vars, view });
  const done = () => `output: ${outputs.join(' ') || '-'}`;

  emit(
    [L.readA, L.valsCopy, L.valsSort, L.valsUnique],
    `อ่าน a แล้วย่อค่า (coordinate compression): vals = a ที่เรียงและตัดตัวซ้ำออก = [${vals.join(', ')}] ค่า vals[p - 1] อยู่ที่ตำแหน่ง p ของ Fenwick (ตัวเลขใต้ index ในรูป)`,
    { n, a: arrayVar(a), vals: arrayVar(vals) },
    snap({ label: 'compress', info: ['vals = sorted, unique a', `m = ${m} values`, done()] }),
  );
  emit(
    [L.mSet, L.topInit, L.topLoop, L.tAssign],
    `m = vals.size() = ${m}, topBit = กำลังของสองที่มากที่สุดที่ไม่เกิน m = ${topBit} และ t มี m + 1 = ${m + 1} ช่อง เป็น 0 หมด (t นับจำนวนครั้งที่เจอค่า ไม่ใช่ผลรวมของค่า)`,
    { m, topBit, t: tVar() },
    snap({ label: 'setup', info: [`m = ${m}`, `topBit = ${topBit}`, done()] }),
  );

  for (let idx = 0; idx < n; idx++) {
    const x = a[idx];
    const p = vals.indexOf(x) + 1;
    emit(
      [L.loop, L.pLine],
      `i = ${idx}: a[${idx}] = ${x} หาตำแหน่งของมันหลังย่อค่าด้วย lower_bound ได้ p = ${p}`,
      { i: idx, p, m, topBit, t: tVar() },
      snap({ label: `i = ${idx}`, target: p, info: [`i = ${idx}  a[i] = ${x}`, `p = ${p}`, done()] }),
    );
    count[p] += 1;
    const visited: FenwickView['visited'] = [];
    for (let i = p; i <= m; ) {
      const lb = lowbit(i);
      const next = i + lb;
      t[i] += 1;
      emit(
        i === p ? [L.addCall, L.addSig, L.addFor] : [L.addFor],
        `${i === p ? `add(${p}, 1): ใส่ ${x} ลงใน multiset ` : ''}i = ${i} (${bin(i)}) lowbit = ${lb} t[${i}] ครอบ (${i - lb}, ${i}] ซึ่งมี ${p} อยู่ จึง t[${i}] += 1 เป็น ${t[i]} แล้ว i += ${lb} ได้ ${next}${next > m ? ` เกิน m = ${m} จึงหยุด` : ''}`,
        { i, delta: 1, t: tVar(i) },
        snap({ label: `i = ${idx}`, target: p, cur: i, visited: [...visited], lowbit: lb, next, dir: 'up' }),
      );
      visited.push({ i, sign: '' });
      i = next;
    }

    const k0 = Math.floor((idx + 2) / 2);
    let k = k0;
    let pos = 0;
    emit(
      [L.kLine, L.outLine, L.kthSig, L.posInit],
      `มี ${idx + 1} ตัวแล้ว median ตัวล่างคือตัวที่ k = (i + 2) / 2 = ${k} เรียก kth(${k}) เริ่มที่ pos = 0 แล้วไต่ลงทีละบิตจาก step = topBit = ${topBit}`,
      { i: idx, k, pos, topBit, t: tVar() },
      snap({ label: `i = ${idx}`, info: [`k = ${k}  pos = ${pos}`, `topBit = ${topBit}`, done()] }),
    );
    const jumped: FenwickView['visited'] = [];
    for (let step = topBit; step > 0; step >>= 1) {
      const cell = pos + step;
      const inside = cell <= m;
      const take = inside && t[cell] < k;
      const before = { step, pos, k };
      if (take) {
        pos += step;
        k -= t[pos];
      }
      const vars = { step: before.step, pos: before.pos, k: before.k, t: tVar(inside ? cell : undefined) };
      const info = inside
        ? [`step = ${step}  pos = ${before.pos}  k = ${before.k}`, `t[${cell}] = ${t[cell]} covers (${before.pos}, ${cell}]`, take ? `${t[cell]} < ${before.k}: jump, pos = ${pos}, k = ${k}` : `${t[cell]} < ${before.k}? no: stay`]
        : [`step = ${step}  pos = ${before.pos}  k = ${before.k}`, `pos + step = ${cell} > m = ${m}`, 'skip (out of range)'];
      emit(
        take ? [L.kthFor, L.kthIf, L.kthPos, L.kthK] : [L.kthFor, L.kthIf],
        inside
          ? `step = ${step}: ลอง t[${cell}] ซึ่งครอบ (${before.pos}, ${cell}] ค่าในช่อง = ${t[cell]} ${take ? `น้อยกว่า k = ${before.k} แปลว่าตัวที่ k อยู่ทางขวา ข้ามช่วงนี้ทั้งก้อน: pos = ${pos}, k = ${before.k} - ${t[cell]} = ${k}` : `ไม่น้อยกว่า k = ${before.k} แปลว่าคำตอบอยู่ในช่วงนี้ pos ไม่ขยับ`}`
          : `step = ${step}: pos + step = ${cell} เกิน m = ${m} (เงื่อนไข pos + step <= m เป็นเท็จ) ข้าม ไม่ขยับ pos`,
        vars,
        snap({ label: `i = ${idx}`, cur: inside ? cell : null, visited: [...jumped], lowbit: inside ? lowbit(cell) : null, next: null, dir: null, info }),
      );
      if (take) jumped.push({ i: cell, sign: '' });
    }
    const answer = vals[pos];
    outputs.push(answer);
    emit(
      [L.kthFor, L.kthRet, L.outLine],
      `จบลูป คืน pos + 1 = ${pos + 1} ซึ่งคือ vals[${pos}] = ${answer} main พิมพ์ ${answer} (median ตัวล่างหลังใส่ ${idx + 1} ตัว)`,
      { pos, answer, t: tVar() },
      snap({ label: `i = ${idx}`, visited: jumped, info: [`kth(${k0}) = ${pos + 1}`, `vals[${pos}] = ${answer}`, done()] }),
    );
  }
  return steps;
}

const fenwickMedian: AlgorithmModule<MedianInput, FenwickView> = {
  code,
  inputFormat:
    "Line 1: n (1 ≤ n ≤ 12). Line 2: n integers a[0..n-1], each from -99 to 99. The same input as the lesson's template, which prints the lower median after each value is inserted.",
  options: [],
  examples: [
    { name: 'The lesson: 5 1 9 1 7', input: '5\n5 1 9 1 7' },
    { name: 'Negative values and repeats', input: '8\n-3 8 -3 0 4 4 -7 9' },
  ],
  parse,
  trace,
  Renderer: FenwickRenderer,
};

export default fenwickMedian;
