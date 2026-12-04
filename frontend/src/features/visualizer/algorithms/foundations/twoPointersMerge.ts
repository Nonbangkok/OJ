import type { AlgorithmModule, Options, ParseError, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { arrayVar } from '../../varShapes';
import { byLine, parseIntStrict, splitLines, tokens } from '../../parseUtil';
import MergeRenderer, { type MergeView } from '../../renderers/foundations/MergeRenderer';
import { pointerRowReserve, type PointerRowView } from '../../renderers/foundations/PointerRowRenderer';
import { isSorted, parseRow } from './shared';

export interface MergeInput {
  A: number[];
  B: number[];
}

export type MergeStepView = MergeView & {
  /** Which array the value appended this step came from. */
  taken: 'A' | 'B' | null;
};

const LIMITS = { len: { min: 1, max: 6 }, value: { min: -9, max: 99 } };

// Copied from CP-Author/lessons/foundations/05-techniques/two-pointers.md ("รวมสองอาเรย์ที่เรียงแล้ว (merge)").
// Nothing changed.
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

vector<int> merge_sorted(const vector<int> &A, const vector<int> &B) {
  vector<int> out;
  out.reserve(A.size() + B.size());
  size_t i = 0, j = 0;
  while (i < A.size() && j < B.size()) {
    if (A[i] <= B[j]) out.push_back(A[i++]);   // <= ทำให้ตัวที่เท่ากันจาก A มาก่อน
    else out.push_back(B[j++]);
  }
  while (i < A.size()) out.push_back(A[i++]);  // เทของที่เหลือ (มีอย่างมากฝั่งเดียว)
  while (j < B.size()) out.push_back(B[j++]);
  return out;
}

int main() {
  int n, m;
  cin >> n >> m;
  vector<int> A(n), B(m);
  for (int &x : A) cin >> x;
  for (int &x : B) cin >> x;
  for (int x : merge_sorted(A, B)) cout << x << ' ';
  cout << '\n';
}`;

const lineOf = lineFinder(code, 'twoPointersMerge');
const L = {
  out: lineOf('vector<int> out;'),
  reserve: lineOf('out.reserve(A.size() + B.size());'),
  ij: lineOf('size_t i = 0, j = 0;'),
  loop: lineOf('while (i < A.size() && j < B.size()) {'),
  takeA: lineOf('if (A[i] <= B[j]) out.push_back(A[i++]);'),
  takeB: lineOf('else out.push_back(B[j++]);'),
  drainA: lineOf('while (i < A.size()) out.push_back(A[i++]);'),
  drainB: lineOf('while (j < B.size()) out.push_back(B[j++]);'),
  ret: lineOf('return out;'),
  print: lineOf('for (int x : merge_sorted(A, B)) cout << x'),
};

function parse(text: string, _options: Options) {
  const lines = splitLines(text);
  const errors: ParseError[] = [];
  const head = lines.length > 0 ? tokens(lines[0]) : [];
  let n: number | null = null;
  let m: number | null = null;
  if (head.length !== 2) {
    errors.push({ line: 1, message: 'Must be "n m" (two integers).' });
  } else {
    n = parseIntStrict(head[0], LIMITS.len);
    m = parseIntStrict(head[1], LIMITS.len);
    if (n === null) errors.push({ line: 1, message: `n must be an integer between ${LIMITS.len.min} and ${LIMITS.len.max}.` });
    if (m === null) errors.push({ line: 1, message: `m must be an integer between ${LIMITS.len.min} and ${LIMITS.len.max}.` });
  }

  const rows: (number[] | null)[] = [null, null];
  const unsorted: boolean[] = [false, false];
  ([[2, 'A', n], [3, 'B', m]] as const).forEach(([lineNo, name, expected], k) => {
    const row = parseRow(lines[lineNo - 1], lineNo, { noun: `array ${name}`, minLen: LIMITS.len.min, maxLen: LIMITS.len.max, min: LIMITS.value.min, max: LIMITS.value.max });
    if (row.error) {
      errors.push(row.error);
    } else if (row.values) {
      rows[k] = row.values;
      if (expected !== null && row.values.length !== expected) {
        errors.push({ line: lineNo, message: `Must hold exactly ${name === 'A' ? 'n' : 'm'} = ${expected} integers; it has ${row.values.length}.` });
      } else if (!isSorted(row.values)) {
        errors.push({ line: lineNo, message: `Array ${name} must be sorted in non-decreasing order.` });
        unsorted[k] = true;
      }
    }
  });
  if (lines.length > 3) errors.push({ line: 4, message: 'Only three lines are expected: "n m", then A, then B.' });

  if (errors.length > 0) {
    const sortedErrors = byLine(errors);
    if (errors.every((e) => e.message.endsWith('non-decreasing order.')) && rows[0] && rows[1]) {
      const fixed = rows.map((r, k) => (unsorted[k] ? [...(r as number[])].sort((p, q) => p - q) : (r as number[])).join(' '));
      return { ok: false as const, errors: sortedErrors, fix: { label: 'Sort it for me', text: `${lines[0]}\n${fixed[0]}\n${fixed[1]}` } };
    }
    return { ok: false as const, errors: sortedErrors };
  }
  return { ok: true as const, value: { A: rows[0] as number[], B: rows[1] as number[] } };
}

function trace({ A, B }: MergeInput): Step<MergeStepView>[] {
  const steps: Step<MergeStepView>[] = [];
  const out: number[] = [];
  let i = 0;
  let j = 0;
  let started = false;

  const row = (values: number[], name: 'i' | 'j' | null, at: number, highlight: number[]): PointerRowView => ({
    values: [...values],
    pointers: name === null || !started ? [] : [{ name, index: at }],
    window: null,
    dimmed: name === null ? [] : values.map((_, k) => k).filter((k) => k < at),
    highlight,
    result: [],
    badges: [],
    readout: '',
  });
  const view = (readout: string, taken: 'A' | 'B' | null, hiA: number[] = [], hiB: number[] = []): MergeStepView => ({
    a: row(A, 'i', i, hiA),
    b: row(B, 'j', j, hiB),
    out: { ...row(out, null, 0, out.length > 0 && taken !== null ? [out.length - 1] : []) },
    readout,
    taken,
  });
  const push = (line: number[], narration: string, v: MergeStepView) =>
    steps.push({
      line,
      narration,
      vars: {
        A: arrayVar(A, { marks: { i: started ? i : null } }),
        B: arrayVar(B, { marks: { j: started ? j : null } }),
        out: arrayVar(out),
        i: started ? i : null,
        j: started ? j : null,
      },
      view: v,
    });

  push([L.out, L.reserve], `เตรียม out ว่างไว้เก็บผลลัพธ์ A มี ${A.length} ตัว B มี ${B.length} ตัว ทั้งสองเรียงแล้ว`, view('out is empty', null));
  started = true;
  push([L.ij], 'ตั้ง i = 0 ชี้ตัวแรกของ A กับ j = 0 ชี้ตัวแรกของ B แล้วหยิบตัวที่น้อยกว่าออกมาทีละตัว', view('i = 0, j = 0', null));
  while (i < A.length && j < B.length) {
    const tie = A[i] === B[j];
    if (A[i] <= B[j]) {
      const v = A[i];
      out.push(v);
      i++;
      push(
        [L.loop, L.takeA],
        tie
          ? `A[${i - 1}] = ${v} เท่ากับ B[${j}] = ${B[j]} <= เป็นจริง จึงหยิบจาก A ก่อน (ตัวที่เท่ากันจาก A มาก่อนเสมอ) i++`
          : `A[${i - 1}] = ${v} น้อยกว่า B[${j}] = ${B[j]} จึงหยิบ ${v} จาก A ใส่ out แล้ว i++`,
        view(`${v} <= ${B[j]}: take ${v} from A`, 'A', [i - 1], [j]),
      );
    } else {
      const v = B[j];
      out.push(v);
      j++;
      push(
        [L.loop, L.takeA, L.takeB],
        `A[${i}] = ${A[i]} มากกว่า B[${j - 1}] = ${v} <= เป็นเท็จ จึงไปที่ else หยิบ ${v} จาก B ใส่ out แล้ว j++`,
        view(`${A[i]} > ${v}: take ${v} from B`, 'B', [i], [j - 1]),
      );
    }
  }
  push(
    [L.loop],
    `${i >= A.length ? `i = ${i} ถึงท้าย A แล้ว` : `j = ${j} ถึงท้าย B แล้ว`} เงื่อนไขของลูปแรกเป็นเท็จ ออกจากลูป ที่เหลือมีอย่างมากฝั่งเดียว`,
    view('one side is used up', null),
  );
  if (i < A.length) {
    while (i < A.length) {
      out.push(A[i]);
      i++;
      push([L.drainA], `เทของที่เหลือใน A ลง out: ใส่ ${A[i - 1]} แล้ว i++`, view(`drain A: ${A[i - 1]}`, 'A', [i - 1]));
    }
  } else {
    push([L.drainA], `i = ${i} เท่ากับ A.size() ไม่เหลือของใน A แล้ว ลูปนี้ไม่ทำอะไร`, view('nothing left in A', null));
  }
  if (j < B.length) {
    while (j < B.length) {
      out.push(B[j]);
      j++;
      push([L.drainB], `เทของที่เหลือใน B ลง out: ใส่ ${B[j - 1]} แล้ว j++`, view(`drain B: ${B[j - 1]}`, 'B', [], [j - 1]));
    }
  } else {
    push([L.drainB], `j = ${j} เท่ากับ B.size() ไม่เหลือของใน B แล้ว ลูปนี้ไม่ทำอะไร`, view('nothing left in B', null));
  }
  push([L.ret], `คืน out ที่เรียงแล้ว ${out.length} ตัว ทุกรอบหยิบออกมาหนึ่งตัว จึงเป็น O(N + M)`, view('out is sorted', null));
  push([L.print], `main พิมพ์ out: ${out.join(' ')}`, view(out.join(' '), null));
  return steps;
}

const twoPointersMerge: AlgorithmModule<MergeInput, MergeStepView> = {
  code,
  inputFormat: 'Line 1: n and m (each 1 to 6). Line 2: the n values of A in sorted order. Line 3: the m values of B in sorted order. Values are from -9 to 99.',
  options: [],
  examples: [
    { name: 'Two runs with a tie', input: '5 4\n1 4 4 8 20\n2 4 9 15' },
    { name: 'A runs out first', input: '3 5\n1 2 3\n4 5 6 7 8' },
    { name: 'B runs out first', input: '4 2\n10 20 30 40\n5 15' },
  ],
  parse,
  trace: (input) => {
    const steps = trace(input);
    // View only: each row keeps the room of its widest step (the output's final length, a ghost cell).
    const a = pointerRowReserve(steps.map((s) => s.view.a));
    const b = pointerRowReserve(steps.map((s) => s.view.b));
    const out = pointerRowReserve(steps.map((s) => s.view.out));
    steps.forEach((step, i) => {
      step.view.a.reserve = a[i];
      step.view.b.reserve = b[i];
      step.view.out.reserve = out[i];
    });
    return steps;
  },
  Renderer: MergeRenderer,
};

export default twoPointersMerge;
