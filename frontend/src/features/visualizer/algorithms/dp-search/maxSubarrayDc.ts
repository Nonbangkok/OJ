import type { AlgorithmModule, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { arrayVar, stackVar } from '../../varShapes';
import CallTreeRenderer, { type CallNode, type CallState, type CallTreeView, type StripCell, type StripState } from '../../renderers/dp-search/CallTreeRenderer';
import { parseCountAndList } from './dpTable';

export interface MaxSubInput {
  a: number[];
}

/** 12 values make 23 range nodes and a trace near 100 steps. */
const LIMITS = { n: { min: 1, max: 12 }, a: { min: -99, max: 99 } };

// Copied verbatim from CP-Author/lessons/intermediate/02-divide-and-conquer/divide-and-conquer.md ("Template: maximum subarray (divide and conquer)").
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

vector<long long> a;

// ผลรวมมากที่สุดของ subarray (ไม่ว่าง) ที่อยู่ใน a[l, r)
long long best(int l, int r) {
  if (r - l == 1) return a[l];
  int m = (l + r) / 2;
  long long answer = max(best(l, m), best(m, r));   // อยู่ในครึ่งเดียวทั้งก้อน

  // คร่อมกลาง = suffix ของครึ่งซ้าย (ต้องมี a[m-1]) + prefix ของครึ่งขวา (ต้องมี a[m])
  long long sum = 0, leftBest = LLONG_MIN;
  for (int i = m - 1; i >= l; i--) {
    sum += a[i];
    leftBest = max(leftBest, sum);
  }
  sum = 0;
  long long rightBest = LLONG_MIN;
  for (int j = m; j < r; j++) {
    sum += a[j];
    rightBest = max(rightBest, sum);
  }
  return max(answer, leftBest + rightBest);
}

int main() {
  ios::sync_with_stdio(false);
  cin.tie(nullptr);
  int n;
  cin >> n;
  a.resize(n);
  for (auto &v : a) cin >> v;
  cout << best(0, n) << '\n';
}`;

const at = lineFinder(code, 'maxSubarrayDc');

const L = (() => {
  const fn = at('long long best(int l, int r) {');
  const left = at('for (int i = m - 1; i >= l; i--) {', fn);
  const right = at('for (int j = m; j < r; j++) {', fn);
  return {
    fn,
    base: at('if (r - l == 1) return a[l];', fn),
    mid: at('int m = (l + r) / 2;', fn),
    answer: at('long long answer = max(best(l, m), best(m, r));', fn),
    leftInit: at('long long sum = 0, leftBest = LLONG_MIN;', fn),
    leftFor: left,
    leftSum: at('sum += a[i];', left),
    leftMax: at('leftBest = max(leftBest, sum);', left),
    rightInit: at('sum = 0;', left),
    rightBestInit: at('long long rightBest = LLONG_MIN;', left),
    rightFor: right,
    rightSum: at('sum += a[j];', right),
    rightMax: at('rightBest = max(rightBest, sum);', right),
    ret: at('return max(answer, leftBest + rightBest);', fn),
    read: at('cin >> n;'),
    resize: at('a.resize(n);'),
    readA: at('for (auto &v : a) cin >> v;'),
    out: at("cout << best(0, n) << '\\n';"),
  };
})();

function parse(text: string) {
  const r = parseCountAndList(text, LIMITS.n, LIMITS.a, 'values');
  return 'errors' in r ? r : { ok: true as const, value: { a: r.value } };
}

type Frame = { l: number; r: number; m: number | null; answer: number | null; sum: number | null; leftBest: number | null; rightBest: number | null };

function trace(input: MaxSubInput): Step<CallTreeView>[] {
  const { a } = input;
  const n = a.length;
  const nodes: { parent: number | null; label: string }[] = [];
  const rest: CallState[] = [];
  const value: (string | null)[] = [];
  const stack: string[] = [];
  const raw: { line: number[]; narration: string; vars: Step<CallTreeView>['vars']; states: CallState[]; values: (string | null)[]; strip: StripCell[]; divider: number | null }[] = [];

  /** The array strip: cells of the node's range, with the suffix / prefix scanned so far and the best crossing segment. */
  const stripFor = (f: Frame | null, state: (i: number) => StripState): StripCell[] =>
    a.map((v, i) => ({ index: String(i), text: String(v), state: f === null ? 'idle' : state(i) }));

  const emit = (line: number[], narration: string, current: number, f: Frame, vars: Record<string, number | string | null>, state: (i: number) => StripState) => {
    const scalars: Record<string, number | string | null> = { l: f.l, r: f.r, ...vars };
    raw.push({
      line,
      narration,
      states: rest.map((s, i) => (i === current ? 'current' : s)),
      values: [...value],
      strip: stripFor(f, state),
      divider: f.m,
      vars: { ...scalars, stack: stackVar(stack) },
    });
  };
  const inRange = (f: Frame) => (i: number): boolean => i >= f.l && i < f.r;

  const best = (l: number, r: number, parent: number | null, callLines: number[]): number => {
    const id = nodes.length;
    nodes.push({ parent, label: `[${l},${r})` });
    rest.push('open');
    value.push(null);
    stack.push(`best(${l}, ${r})`);
    const f: Frame = { l, r, m: null, answer: null, sum: null, leftBest: null, rightBest: null };
    const base = (i: number): StripState => (inRange(f)(i) ? 'range' : 'out');

    if (r - l === 1) {
      rest[id] = 'done';
      value[id] = `= ${a[l]}`;
      emit(
        [...callLines, L.fn, L.base],
        `base case: ช่วง [${l}, ${r}) มีตัวเดียว คืนค่า a[${l}] = ${a[l]} ทันที`,
        id,
        f,
        {},
        (i) => (i === l ? 'current' : 'out'),
      );
      stack.pop();
      return a[l];
    }

    f.m = (l + r) >> 1;
    const m = f.m;
    emit(
      [...callLines, L.fn, L.base, L.mid],
      `ช่วง [${l}, ${r}) ยาว ${r - l} ตัว หาจุดกลาง m = (${l} + ${r}) / 2 = ${m} แบ่งเป็นครึ่งซ้าย [${l}, ${m}) กับครึ่งขวา [${m}, ${r})`,
      id,
      f,
      { m },
      base,
    );
    const left = best(l, m, id, []);
    const right = best(m, r, id, []);
    f.answer = Math.max(left, right);
    emit(
      [L.answer, L.leftInit],
      `ครึ่งซ้ายตอบ ${left} ครึ่งขวาตอบ ${right} answer = max = ${f.answer} (ช่วงที่อยู่ในครึ่งเดียวทั้งก้อน) ต่อไปหาช่วงที่คร่อมกลาง ตั้ง sum = 0, leftBest = LLONG_MIN`,
      id,
      f,
      { m, 'best(l, m)': left, 'best(m, r)': right, answer: f.answer, sum: 0, leftBest: -Infinity },
      base,
    );

    // Suffix of the left half: it must contain a[m - 1], so scan from m - 1 leftward.
    let sum = 0;
    let leftBest = -Infinity;
    let bestI = m - 1;
    for (let i = m - 1; i >= l; i--) {
      sum += a[i];
      if (sum > leftBest) {
        leftBest = sum;
        bestI = i;
      }
      f.sum = sum;
      f.leftBest = leftBest;
      emit(
        [L.leftFor, L.leftSum, L.leftMax],
        `ไล่ suffix ซ้ายจาก m - 1 ไปทางซ้าย i = ${i}: sum += a[${i}] = ${a[i]} ได้ sum = ${sum} leftBest = ${leftBest}`,
        id,
        f,
        { m, answer: f.answer, i, sum, leftBest },
        (k) => (k >= i && k < m ? 'left' : base(k)),
      );
    }

    // Prefix of the right half: it must contain a[m].
    sum = 0;
    let rightBest = -Infinity;
    let bestJ = m;
    for (let j = m; j < r; j++) {
      sum += a[j];
      if (sum > rightBest) {
        rightBest = sum;
        bestJ = j;
      }
      f.sum = sum;
      f.rightBest = rightBest;
      emit(
        j === m ? [L.rightInit, L.rightBestInit, L.rightFor, L.rightSum, L.rightMax] : [L.rightFor, L.rightSum, L.rightMax],
        `${j === m ? 'ตั้ง sum = 0, rightBest = LLONG_MIN แล้ว' : ''}ไล่ prefix ขวาจาก m ไปทางขวา j = ${j}: sum += a[${j}] = ${a[j]} ได้ sum = ${sum} rightBest = ${rightBest}`,
        id,
        f,
        { m, answer: f.answer, leftBest, j, sum, rightBest },
        (k) => (k >= m && k <= j ? 'right' : k >= bestI && k < m ? 'left' : base(k)),
      );
    }

    const crossing = leftBest + rightBest;
    const result = Math.max(f.answer, crossing);
    rest[id] = 'done';
    value[id] = `= ${result}`;
    emit(
      [L.ret],
      `คร่อมกลางได้ leftBest + rightBest = ${leftBest} + ${rightBest} = ${crossing} (ช่วง a[${bestI}..${bestJ}]) เทียบกับ answer ${f.answer} ได้ ${result}${crossing > f.answer ? ' คร่อมกลางชนะ' : ' ช่วงในครึ่งเดียวชนะ'}`,
      id,
      f,
      { m, answer: f.answer, leftBest, rightBest },
      (k) => (k >= bestI && k < m ? 'left' : k >= m && k <= bestJ ? 'right' : base(k)),
    );
    stack.pop();
    return result;
  };

  const first = { l: 0, r: n, m: null, answer: null, sum: null, leftBest: null, rightBest: null };
  raw.push({
    line: [L.read, L.resize, L.readA],
    narration: `อ่าน n = ${n} และอาเรย์ a ต่อไปเรียก best(0, ${n}) หาผลรวมมากสุดของช่วงที่ติดกัน (ไม่ว่าง) ในอาเรย์ที่มีค่าติดลบได้`,
    states: [],
    values: [],
    strip: stripFor(first, () => 'idle'),
    divider: null,
    vars: { n, a: arrayVar(a), stack: stackVar([]) },
  });
  const answer = best(0, n, null, [L.out]);

  const total = nodes.length;
  const nodeList = (states: CallState[], values: (string | null)[]): CallNode[] =>
    nodes.map((x, id) => ({ id, parent: x.parent, label: x.label, value: values[id] ?? null, state: states[id] ?? 'hidden' }));
  const steps: Step<CallTreeView>[] = raw.map((r) => ({
    line: r.line,
    narration: r.narration,
    vars: r.vars,
    view: { nodes: nodeList(r.states, r.values), strip: { label: 'a', cells: r.strip, dividerBefore: r.divider, sides: true }, note: null },
  }));
  steps.push({
    line: [L.out],
    narration: `best(0, ${n}) คืนค่า ${answer} พิมพ์เป็นคำตอบ เรียก best ทั้งหมด ${total} ครั้ง แต่ละชั้นของ recursion รวมกันทำงาน O(n) จึงได้ O(n log n)`,
    vars: { answer, stack: stackVar([]) },
    view: {
      nodes: nodeList(rest, value),
      strip: { label: 'a', cells: stripFor(first, () => 'range'), dividerBefore: null, sides: true },
      note: null,
    },
  });
  return steps;
}

const maxSubarrayDc: AlgorithmModule<MaxSubInput, CallTreeView> = {
  code,
  inputFormat: 'Line 1: n (1 to 12). Line 2: the n values a[0] .. a[n-1], each -99 to 99 (negatives allowed), exactly as the lesson reads them.',
  options: [],
  examples: [
    { name: 'Lesson sample (answer 6)', input: '8\n-2 1 -3 4 -1 2 1 -5' },
    { name: 'All negative (answer is the largest one)', input: '6\n-5 -2 -8 -1 -4 -3' },
    { name: 'Best segment inside one half', input: '7\n9 8 -30 1 2 -1 3' },
  ],
  parse,
  trace,
  Renderer: CallTreeRenderer,
};

export default maxSubarrayDc;
