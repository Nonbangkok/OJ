import type { AlgorithmModule, ParseError, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { parseIntStrict, splitLines, tokens } from '../../parseUtil';
import { arrayVar, dequeVar } from '../../varShapes';
import MonoRenderer, { withMonoReserve, type MonoView } from '../../renderers/strings/MonoRenderer';
import { extraLines, parseValues } from './common';

export interface MonotonicQueueInput {
  a: number[];
  k: number;
}

export const MAX_N = 16;
const MAX_ABS = 99;

// Copied verbatim from CP-Author/lessons/intermediate/08-monotonic/monotonic-stack-queue.md ("Template: ค่ามากสุดของทุกหน้าต่างยาว K").
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

int main() {
  ios::sync_with_stdio(false);
  cin.tie(nullptr);
  int n, k;
  cin >> n >> k;
  vector<int> a(n);
  for (int &x : a) cin >> x;

  deque<int> dq;  // ดัชนี, ค่า a[] ลดลงอย่างเคร่งครัดจากหน้าไปหลัง
  for (int i = 0; i < n; i++) {
    while (!dq.empty() && a[dq.back()] <= a[i]) dq.pop_back();  // หมดหวังแล้ว
    dq.push_back(i);
    if (dq.front() <= i - k) dq.pop_front();  // หลุดหน้าต่าง [i-k+1, i]
    if (i >= k - 1) cout << a[dq.front()] << (i + 1 < n ? ' ' : '\n');
  }
}`;

const at = lineFinder(code, 'monotonicQueue');
const L = (() => {
  const loop = at('for (int i = 0; i < n; i++) {', at('deque<int> dq;'));
  return {
    init: at('deque<int> dq;'),
    loop,
    popBack: at('while (!dq.empty() && a[dq.back()] <= a[i]) dq.pop_back();'),
    push: at('dq.push_back(i);'),
    popFront: at('if (dq.front() <= i - k) dq.pop_front();'),
    print: at('if (i >= k - 1) cout << a[dq.front()]'),
  };
})();

function parse(text: string) {
  const lines = splitLines(text);
  const errors: ParseError[] = [];
  let n: number | null = null;
  let k: number | null = null;
  const toks = lines.length > 0 ? tokens(lines[0]) : [];
  if (toks.length !== 2) {
    errors.push({ line: 1, message: `Must hold n and k: two integers, 1 <= k <= n <= ${MAX_N}.` });
  } else {
    n = parseIntStrict(toks[0], { min: 1, max: MAX_N });
    if (n === null) errors.push({ line: 1, message: `n must be an integer between 1 and ${MAX_N}, got "${toks[0]}".` });
    else {
      k = parseIntStrict(toks[1], { min: 1, max: n });
      if (k === null) errors.push({ line: 1, message: `k must be an integer between 1 and n = ${n}, got "${toks[1]}".` });
    }
  }
  const a = n === null || k === null ? null : parseValues(lines, 2, n, -MAX_ABS, MAX_ABS, errors);
  extraLines(lines, 2, errors);
  if (errors.length > 0 || a === null || k === null) return { ok: false as const, errors };
  return { ok: true as const, value: { a, k } };
}

function trace({ a, k }: MonotonicQueueInput): Step<MonoView>[] {
  const n = a.length;
  const dq: number[] = [];
  const outputs: number[] = [];
  const steps: Step<MonoView>[] = [];
  let i: number | null = null;
  const view = (popped: number[] = [], poppedLabel = 'pop_back'): MonoView => ({
    a,
    current: i,
    struct: [...dq],
    structName: 'dq',
    structKind: 'deque',
    popped,
    poppedLabel,
    answers: null,
    window: i === null ? null : [Math.max(0, i - k + 1), i],
    outputs: [...outputs],
  });
  const vars = () => ({
    i: i ?? '-',
    k,
    a: arrayVar(a, { highlight: i === null ? [] : [i] }),
    dq: dequeVar(dq),
    output: arrayVar(outputs),
  });
  const push = (line: number[], narration: string, popped: number[] = [], label = 'pop_back') =>
    steps.push({ line, narration, vars: vars(), view: view(popped, label) });

  push([L.init], `เริ่มด้วย dq ว่าง dq จะเก็บ "ดัชนี" ที่ค่า a[] ลดลงอย่างเคร่งครัดจากหน้าไปหลัง หน้าต่างยาว k = ${k}`);
  for (i = 0; i < n; i++) {
    const cur = i;
    push([L.loop], `ตัวใหม่คือ a[${cur}] = ${a[cur]} จะเข้า dq ทางหลัง หน้าต่างตอนนี้คือ [${Math.max(0, cur - k + 1)}, ${cur}]`);
    while (dq.length > 0 && a[dq[dq.length - 1]] <= a[cur]) {
      const back = dq.pop() as number;
      push(
        [L.popBack],
        `a[${back}] = ${a[back]} <= a[${cur}] = ${a[cur]} ตัวเก่านี้หมดหวังแล้ว (ตัวใหม่มาทีหลังและออกทีหลัง) จึง pop_back ดัชนี ${back}`,
        [back],
        'pop_back',
      );
    }
    dq.push(cur);
    push([L.popBack, L.push], `ไม่มีตัวหลังที่ค่าน้อยกว่าหรือเท่ากันแล้ว จึง push_back ดัชนี ${cur} dq ลดลงอย่างเคร่งครัดจากหน้าไปหลังเสมอ`);
    if (dq[0] <= cur - k) {
      const front = dq.shift() as number;
      push([L.popFront], `ดัชนี ${front} <= i - k = ${cur - k} หลุดหน้าต่าง [${cur - k + 1}, ${cur}] แล้ว จึง pop_front`, [front], 'pop_front');
    } else {
      push([L.popFront], `ดัชนีหน้า dq คือ ${dq[0]} ซึ่งไม่น้อยกว่า ${cur - k + 1} ยังอยู่ในหน้าต่างอยู่ ไม่ต้อง pop_front`);
    }
    if (cur >= k - 1) {
      outputs.push(a[dq[0]]);
      push([L.print], `i >= k - 1 หน้าต่างครบแล้ว ค่ามากสุดคือ a[dq.front()] = a[${dq[0]}] = ${a[dq[0]]} จึงพิมพ์ ${a[dq[0]]}`);
    } else {
      push([L.print], `i = ${cur} < k - 1 = ${k - 1} หน้าต่างยังไม่ครบ k ตัว ยังไม่พิมพ์`);
    }
  }
  i = null;
  steps[steps.length - 1] = { ...steps[steps.length - 1], narration: `${steps[steps.length - 1].narration} จบลูป ได้ค่ามากสุดของทุกหน้าต่าง ${outputs.length} ค่า` };
  return steps;
}

const monotonicQueue: AlgorithmModule<MonotonicQueueInput, MonoView> = {
  code,
  inputFormat: `Line 1: n and k (1 <= k <= n <= ${MAX_N}). Line 2: n integers a[0..n-1], each between -${MAX_ABS} and ${MAX_ABS}.`,
  options: [],
  examples: [
    { name: 'The lesson example', input: '6 3\n5 3 4 1 2 6' },
    { name: 'Window of 4', input: '12 4\n1 3 -1 -3 5 3 6 7 2 8 1 0' },
    { name: 'Window of 1 (every value is its own max)', input: '5 1\n4 8 2 6 1' },
    { name: 'Equal values', input: '8 3\n4 4 4 2 4 4 1 1' },
  ],
  parse,
  trace: (input) => withMonoReserve(trace(input)),
  Renderer: MonoRenderer,
};

export default monotonicQueue;
