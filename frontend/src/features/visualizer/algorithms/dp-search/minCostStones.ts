import type { AlgorithmModule, ParseError, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { byLine, parseIntStrict, splitLines, tokens } from '../../parseUtil';
import { arrayVar } from '../../varShapes';
import DpTableRenderer, { type DpTableView } from '../../renderers/dp-search/DpTableRenderer';
import { buildRows, type CellValue, type Marks } from './dpTable';

export interface MinCostStonesInput {
  c: number[];
}

const LIMITS = { n: { min: 1, max: 14 }, c: { min: 1, max: 999 } };

// Copied verbatim from CP-Author/lessons/intermediate/04-dynamic-programming/dp-basics.md ("ค่าน้อยที่สุดแทนจำนวนวิธี").
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

int main() {
  int n;
  cin >> n;
  vector<long long> c(n);
  for (auto &x : c) cin >> x;
  vector<long long> dp(n);
  dp[0] = c[0];
  if (n > 1) dp[1] = c[0] + c[1];
  for (int i = 2; i < n; i++) dp[i] = c[i] + min(dp[i - 1], dp[i - 2]);
  cout << dp[n - 1] << '\n';
}`;

const at = lineFinder(code, 'minCostStones');

const L = {
  read: at('cin >> n;'),
  readC: at('for (auto &x : c) cin >> x;'),
  decl: at('vector<long long> dp(n);'),
  base0: at('dp[0] = c[0];'),
  base1: at('if (n > 1) dp[1] = c[0] + c[1];'),
  loop: at('for (int i = 2; i < n; i++) dp[i] = c[i] + min(dp[i - 1], dp[i - 2]);'),
  out: at('cout << dp[n - 1]'),
};

function parse(text: string) {
  const lines = splitLines(text);
  if (lines.length === 0) {
    return { ok: false as const, errors: [{ line: 0, message: 'Enter n on the first line and the n costs on the second.' }] };
  }
  const errors: ParseError[] = [];
  const head = tokens(lines[0]);
  const n = head.length === 1 ? parseIntStrict(head[0], LIMITS.n) : null;
  if (head.length !== 1) errors.push({ line: 1, message: 'The first line must be one integer n.' });
  else if (n === null) errors.push({ line: 1, message: `n must be an integer between ${LIMITS.n.min} and ${LIMITS.n.max}.` });
  if (lines.length < 2) errors.push({ line: 2, message: 'Expected a second line with the n costs.' });
  if (lines.length > 2) errors.push({ line: 3, message: `Expected 2 lines, found ${lines.length}.` });
  const c: number[] = [];
  if (lines.length >= 2) {
    const t = tokens(lines[1]);
    if (n !== null && t.length !== n) errors.push({ line: 2, message: `Expected ${n} costs, found ${t.length}.` });
    t.forEach((tok) => {
      const v = parseIntStrict(tok, LIMITS.c);
      if (v === null) errors.push({ line: 2, message: `Each cost must be an integer between ${LIMITS.c.min} and ${LIMITS.c.max}.` });
      else c.push(v);
    });
  }
  if (errors.length > 0) {
    // One message per kind of mistake per line is enough.
    const seen = new Set<string>();
    return { ok: false as const, errors: byLine(errors).filter((e) => !seen.has(`${e.line}:${e.message}`) && !!seen.add(`${e.line}:${e.message}`)) };
  }
  return { ok: true as const, value: { c } };
}

function trace(input: MinCostStonesInput): Step<DpTableView>[] {
  const { c } = input;
  const n = c.length;
  const dp: (number | null)[] = Array<number | null>(n).fill(null);
  const colLabels = c.map((_, i) => String(i));
  const steps: Step<DpTableView>[] = [];

  const push = (line: number[], narration: string, vars: Step<DpTableView>['vars'], marks: { current?: Marks; reads?: Marks; best?: Marks }, note: string | null) =>
    steps.push({
      line,
      narration,
      vars,
      view: {
        corner: 'i',
        colLabels,
        rows: buildRows(
          [
            { label: 'c[i]', kind: 'input', values: c as CellValue[] },
            { label: 'dp[i]', kind: 'dp', values: dp },
          ],
          marks,
        ),
        note,
      },
    });

  push(
    [L.read, L.readC, L.decl],
    `อ่าน n = ${n} กับค่าเหยียบของหิน c แล้วสร้าง dp ยาว ${n} ช่อง dp[i] = ค่าใช้จ่ายน้อยที่สุดที่จะไปยืนบนก้อน i (รวมค่าเหยียบก้อน i) ยังไม่มีช่องไหนถูกคิด`,
    { n, c: arrayVar(c) },
    {},
    null,
  );

  dp[0] = c[0];
  push([L.base0], `base case: ก้อน 0 ต้องจ่ายค่าเหยียบของมันเอง dp[0] = c[0] = ${c[0]}`, { n, 'dp[0]': dp[0], dp: arrayVar(dp, { highlight: [0] }) }, { current: [[1, 0]], reads: [[0, 0]] }, null);

  if (n > 1) {
    dp[1] = c[0] + c[1];
    push(
      [L.base1],
      `base case: ก้อน 1 มาจากก้อน 0 ทางเดียว จ่าย c[0] + c[1] = ${c[0]} + ${c[1]} = ${dp[1]}`,
      { n, 'dp[1]': dp[1], dp: arrayVar(dp, { highlight: [1] }) },
      { current: [[1, 1]], reads: [[0, 0], [0, 1]] },
      null,
    );
  }

  for (let i = 2; i < n; i++) {
    const a = dp[i - 1] as number;
    const b = dp[i - 2] as number;
    dp[i] = c[i] + Math.min(a, b);
    push(
      [L.loop],
      `i = ${i}: ก้าวสุดท้ายมาจากก้อน ${i - 1} (dp = ${a}) หรือก้อน ${i - 2} (dp = ${b}) เลือกทางที่ถูกกว่า ${Math.min(a, b)} แล้วบวกค่าเหยียบ c[${i}] = ${c[i]} ได้ dp[${i}] = ${dp[i]}`,
      { i, 'dp[i-1]': a, 'dp[i-2]': b, 'c[i]': c[i], dp: arrayVar(dp, { highlight: [i] }) },
      { current: [[1, i]], reads: [[1, i - 1], [1, i - 2]] },
      `dp[${i}] = c[${i}] + min(dp[${i - 1}], dp[${i - 2}])`,
    );
  }

  push(
    [L.out],
    `คำตอบอยู่ที่ช่องสุดท้าย dp[${n - 1}] = ${dp[n - 1]}`,
    { answer: dp[n - 1], dp: arrayVar(dp, { highlight: [n - 1] }) },
    { best: [[1, n - 1]] },
    null,
  );
  return steps;
}

const minCostStones: AlgorithmModule<MinCostStonesInput, DpTableView> = {
  code,
  inputFormat: 'Line 1: n (1 to 14 stones). Line 2: the n costs c[0] .. c[n-1], each 1 to 999, exactly as the lesson reads them.',
  options: [],
  examples: [
    { name: 'Lesson sample (c = 1 100 1 1 100 1)', input: '6\n1 100 1 1 100 1' },
    { name: 'Cheap stones in the middle', input: '8\n4 2 7 1 9 3 3 5' },
    { name: 'A single stone (only the base case)', input: '1\n7' },
  ],
  parse,
  trace,
  Renderer: DpTableRenderer,
};

export default minCostStones;
