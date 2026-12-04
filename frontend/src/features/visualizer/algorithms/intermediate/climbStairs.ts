import type { AlgorithmModule, ParseError, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { parseIntStrict, splitLines, tokens } from '../../parseUtil';
import DpStripRenderer, { type DpStripView } from '../../renderers/intermediate/DpStripRenderer';
import { arrayVar } from '../../varShapes';

export interface ClimbStairsInput {
  n: number;
}

const LIMITS = { min: 1, max: 40 };
const MOD = 1_000_000_007;

// Copied verbatim from CP-Author/lessons/intermediate/04-dynamic-programming/dp-basics.md
// ("ตัวอย่าง: ขึ้นบันไดทีละ 1, 2 หรือ 3 ขั้น").
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

const long long MOD = 1'000'000'007;

int main() {
  int n;
  cin >> n;
  vector<long long> ways(n + 1, 0);
  ways[0] = 1;                                  // base case
  for (int i = 1; i <= n; i++)
    for (int step = 1; step <= 3; step++)
      if (i - step >= 0) ways[i] = (ways[i] + ways[i - step]) % MOD;
  cout << ways[n] << '\n';
}`;

const lineOf = lineFinder(code, 'climbStairs');
const L = (() => {
  const decl = lineOf('vector<long long> ways(n + 1, 0);');
  const loopI = lineOf('for (int i = 1; i <= n; i++)', decl);
  return {
    decl,
    base: lineOf('ways[0] = 1;', decl),
    loopI,
    loopStep: lineOf('for (int step = 1; step <= 3; step++)', loopI),
    add: lineOf('if (i - step >= 0) ways[i] = (ways[i] + ways[i - step]) % MOD;', loopI),
    out: lineOf('cout << ways[n]'),
  };
})();

function parse(text: string) {
  const lines = splitLines(text);
  const errors: ParseError[] = [];
  if (lines.length === 0) {
    return { ok: false as const, errors: [{ line: 0, message: `Enter n on the first line, an integer from ${LIMITS.min} to ${LIMITS.max}.` }] };
  }
  const t = tokens(lines[0]);
  const n = t.length === 1 ? parseIntStrict(t[0], LIMITS) : null;
  if (n === null) errors.push({ line: 1, message: `Must be a single integer n from ${LIMITS.min} to ${LIMITS.max}.` });
  if (lines.length > 1) errors.push({ line: 2, message: 'Only one line is expected: n.' });
  return errors.length > 0 || n === null ? { ok: false as const, errors } : { ok: true as const, value: { n } };
}

function trace({ n }: ClimbStairsInput): Step<DpStripView>[] {
  const ways: number[] = Array(n + 1).fill(0);
  const steps: Step<DpStripView>[] = [];
  let filled = 0;

  const push = (
    line: number[],
    narration: string,
    at: { i?: number; step?: number; current?: number | null; reads?: number[] } = {},
  ) => {
    const current = at.current ?? null;
    const reads = at.reads ?? [];
    steps.push({
      line,
      narration,
      vars: {
        n,
        ...(at.i !== undefined ? { i: at.i } : {}),
        ...(at.step !== undefined ? { step: at.step } : {}),
        ways: arrayVar(ways, { highlight: [...(current === null ? [] : [current]), ...reads], marks: { i: at.i } }),
      },
      view: { values: [...ways], filled, current, reads: [...reads], name: 'ways' },
    });
  };

  ways[0] = 1;
  filled = 1;
  push([L.decl, L.base], `สร้าง ways ขนาด ${n + 1} เป็น 0 หมด แล้วตั้ง ways[0] = 1 (base case: ยืนที่พื้นแล้ว มี 1 วิธีคือไม่ก้าวเลย)`);

  for (let i = 1; i <= n; i++) {
    filled = i;
    for (let step = 1; step <= 3; step++) {
      if (i - step < 0) {
        push(step === 1 ? [L.loopI, L.loopStep, L.add] : [L.loopStep, L.add], `ข้าม: i - step = ${i} - ${step} = ${i - step} < 0 ก้าวแบบนี้ลึกลงไปต่ำกว่าพื้น ไม่นับ จึงไม่บวกอะไร ways[${i}] ยังเป็น ${ways[i]}`, { i, step, current: i });
        continue;
      }
      const raw = ways[i] + ways[i - step];
      const wrapped = raw >= MOD;
      const before = ways[i];
      ways[i] = raw % MOD;
      push(
        step === 1 ? [L.loopI, L.loopStep, L.add] : [L.loopStep, L.add],
        `บวก ก้าวสุดท้ายเป็น ${step} ขั้น มาจากขั้น ${i - step}: ways[${i}] = ${before} + ways[${i - step}] = ${before} + ${ways[i - step]} = ${raw}`
          + (wrapped ? ` เกิน MOD เลย % MOD เหลือ ${ways[i]}` : ''),
        { i, step, current: i, reads: [i - step] },
      );
    }
  }
  filled = n + 1;
  push([L.out], `ไล่ครบ i = 1..${n} แล้ว ตอบ ways[${n}] = ${ways[n]}`, { i: n });
  // View only: the widest value in the whole trace, so the strip is sized once and does not change width between steps.
  const maxDigits = Math.max(...ways.map((w) => String(w).length));
  for (const s of steps) s.view.maxDigits = maxDigits;
  return steps;
}

const climbStairs: AlgorithmModule<ClimbStairsInput, DpStripView> = {
  code,
  inputFormat: 'One line: n, the number of stairs (1 to 40). Each step climbs 1, 2 or 3 stairs; the answer is the number of ways to reach stair n, mod 1000000007.',
  options: [],
  examples: [
    { name: 'n = 5 (the lesson table, 13 ways)', input: '5' },
    { name: 'n = 12', input: '12' },
    { name: 'n = 40 (the modulus kicks in)', input: '40' },
  ],
  parse,
  trace,
  Renderer: DpStripRenderer,
};

export default climbStairs;
