import type { AlgorithmModule, ParseError, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { byLine, parseIntStrict, splitLines, tokens } from '../../parseUtil';
import FractionalRenderer, { type FractionalView } from '../../renderers/intermediate/FractionalRenderer';
import { pairsVar } from '../../varShapes';

export interface FractionalInput {
  cap: number;
  /** [weight w, value v] in input order. */
  items: [number, number][];
}

const LIMITS = { n: { min: 1, max: 8 }, cap: { min: 1, max: 30 }, w: { min: 1, max: 20 }, v: { min: 1, max: 99 } };

// Copied verbatim from CP-Author/lessons/intermediate/01-greedy/greedy.md ("เลือกได้ \"บางส่วน\": fractional knapsack").
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

int main() {
  ios::sync_with_stdio(false);
  cin.tie(nullptr);
  int n;
  long long cap;
  cin >> n >> cap;
  vector<pair<long long, long long>> item(n);  // (น้ำหนัก w, มูลค่า v)
  for (auto &[w, v] : item) cin >> w >> v;
  // เรียงตามมูลค่าต่อน้ำหนัก v/w มากไปน้อย: เทียบ v1/w1 > v2/w2 ด้วย v1*w2 > v2*w1 ไม่ต้องหาร
  sort(item.begin(), item.end(), [](const auto &a, const auto &b) {
    return a.second * b.first > b.second * a.first;
  });

  double total = 0;
  for (auto &[w, v] : item) {
    if (cap == 0) break;
    long long take = min(w, cap);             // เอาทั้งชิ้นถ้าใส่ได้ ไม่งั้นเอาเท่าที่เหลือ
    total += (double)v * take / w;
    cap -= take;
  }
  cout << fixed << setprecision(2) << total << '\n';
}`;

const lineOf = lineFinder(code, 'fractionalKnapsack');
const L = (() => {
  const loop = lineOf('for (auto &[w, v] : item) {');
  return {
    read: lineOf('cin >> w >> v'),
    sort: lineOf('sort(item.begin(), item.end(),'),
    cmp: lineOf('return a.second * b.first > b.second * a.first;'),
    total0: lineOf('double total = 0;'),
    loop,
    brk: lineOf('if (cap == 0) break;', loop),
    take: lineOf('long long take = min(w, cap);', loop),
    add: lineOf('total += (double)v * take / w;', loop),
    sub: lineOf('cap -= take;', loop),
    out: lineOf('cout << fixed'),
  };
})();

const letter = (i: number): string => String.fromCharCode(65 + i);

function parse(text: string) {
  const lines = splitLines(text);
  if (lines.length === 0) return { ok: false as const, errors: [{ line: 0, message: 'Enter "n cap" on the first line.' }] };
  const t0 = tokens(lines[0]);
  const n = t0.length === 2 ? parseIntStrict(t0[0], LIMITS.n) : null;
  const cap = t0.length === 2 ? parseIntStrict(t0[1], LIMITS.cap) : null;
  if (n === null || cap === null) {
    return { ok: false as const, errors: [{ line: 1, message: `Must be "n cap": n ${LIMITS.n.min} to ${LIMITS.n.max}, cap ${LIMITS.cap.min} to ${LIMITS.cap.max}.` }] };
  }
  const errors: ParseError[] = [];
  const items: [number, number][] = [];
  for (let i = 1; i < lines.length; i++) {
    if (i > n) {
      errors.push({ line: i + 1, message: `Expected ${n} item ${n === 1 ? 'line' : 'lines'}, found more.` });
      break;
    }
    const t = tokens(lines[i]);
    const w = t.length === 2 ? parseIntStrict(t[0], LIMITS.w) : null;
    const v = t.length === 2 ? parseIntStrict(t[1], LIMITS.v) : null;
    if (w === null || v === null) errors.push({ line: i + 1, message: `Each item is "weight value": weight ${LIMITS.w.min} to ${LIMITS.w.max}, value ${LIMITS.v.min} to ${LIMITS.v.max}.` });
    else items.push([w, v]);
  }
  if (lines.length - 1 < n) errors.push({ line: lines.length + 1, message: `Expected ${n} item lines, found ${lines.length - 1}.` });
  return errors.length > 0 ? { ok: false as const, errors: byLine(errors) } : { ok: true as const, value: { cap, items } };
}

function trace({ cap: cap0, items: input }: FractionalInput): Step<FractionalView>[] {
  const labelled = input.map(([w, v], idx) => ({ label: letter(idx), w, v, idx }));
  // The lesson's comparator, v1*w2 > v2*w1 (ties keep input order here; std::sort leaves them unspecified).
  const sorted = [...labelled].sort((p, q) => q.v * p.w - p.v * q.w || p.idx - q.idx);
  const axisMax = Math.max(cap0, ...input.map(([w]) => w));
  const steps: Step<FractionalView>[] = [];
  let order = labelled;
  const takes = new Map<string, number>();
  const states = new Map<string, 'current' | 'done'>();
  let cap = cap0;
  let total = 0;
  let stage = 0; // 1 once total exists
  let cur: { w: number; v: number; take?: number } | null = null;
  const push = (line: number[], narration: string) =>
    steps.push({
      line,
      narration,
      vars: {
        n: input.length,
        ...(stage >= 1 ? { cap, total: Number(total.toFixed(4)) } : { cap }),
        item: pairsVar(order.map(({ w, v }) => [w, v] as const)),
        ...(cur ? { w: cur.w, v: cur.v } : {}),
        ...(cur?.take !== undefined ? { take: cur.take } : {}),
      },
      view: {
        cap: cap0,
        items: order.map(({ label, w, v }) => ({ label, w, v, take: takes.get(label) ?? 0, state: states.get(label) ?? 'pending' })),
        left: cap,
        total,
        axisMax,
      },
    });

  push([L.read], `อ่านของ ${input.length} ชิ้น เก็บเป็นคู่ (น้ำหนัก w, มูลค่า v) ถุงจุได้ cap = ${cap0} (ตั้งชื่อ A, B, ... ให้ดูง่าย)`);
  order = sorted;
  push([L.sort, L.cmp], 'sort ตามมูลค่าต่อน้ำหนัก v/w มากไปน้อย comparator เทียบ v1*w2 > v2*w1 โดยไม่ต้องหาร ของที่คุ้มสุดมาก่อน');
  stage = 1;
  push([L.total0], 'total = 0 ยังไม่ได้ของ');
  for (const it of sorted) {
    cur = { w: it.w, v: it.v };
    states.set(it.label, 'current');
    if (cap === 0) {
      push([L.loop, L.brk], `${it.label}: cap == 0 ถุงเต็มแล้ว break`);
      break;
    }
    push([L.loop, L.brk], `${it.label} (w = ${it.w}, v = ${it.v}): cap = ${cap} ยังไม่เป็น 0 ไปต่อ`);
    const take = Math.min(it.w, cap);
    cur = { w: it.w, v: it.v, take };
    push([L.take], `take = min(w, cap) = min(${it.w}, ${cap}) = ${take} ${take === it.w ? 'เอาทั้งชิ้น' : 'ใส่ไม่หมด เอาเท่าที่เหลือ'}`);
    total += (it.v * take) / it.w;
    takes.set(it.label, take);
    push([L.add], `total += v * take / w = ${it.v} * ${take} / ${it.w} = ${Number(((it.v * take) / it.w).toFixed(4))} ได้ total = ${Number(total.toFixed(4))}`);
    cap -= take;
    states.set(it.label, 'done');
    push([L.sub], `cap -= take เหลือที่ในถุง ${cap}`);
  }
  cur = null;
  push([L.out], `ตอบ total = ${total.toFixed(2)}`);
  return steps;
}

const fractionalKnapsack: AlgorithmModule<FractionalInput, FractionalView> = {
  code,
  inputFormat: 'Line 1: "n cap" (n items 1 to 8, bag capacity 1 to 30). Then n lines "weight value" (weight 1 to 20, value 1 to 99). Items may be cut.',
  options: [],
  examples: [
    { name: 'The lesson example (14.60)', input: '3 10\n6 9\n5 7\n5 7' },
    { name: 'Cut the last piece', input: '4 12\n4 20\n8 16\n6 18\n3 3' },
    { name: 'Everything fits', input: '3 30\n5 10\n4 2\n6 12' },
  ],
  parse,
  trace,
  Renderer: FractionalRenderer,
};

export default fractionalKnapsack;
