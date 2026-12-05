import type { AlgorithmModule, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { arrayVar } from '../../varShapes';
import DpTableRenderer, { type DpTableView } from '../../renderers/dp-search/DpTableRenderer';
import { buildRows, parseCountAndList, type Marks } from './dpTable';

export interface LisInput {
  a: number[];
}

const LIMITS = { n: { min: 1, max: 12 }, a: { min: -99, max: 99 } };

// Copied verbatim from CP-Author/lessons/intermediate/04-dynamic-programming/dp-basics.md ("Longest Increasing Subsequence").
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

int main() {
  int n;
  cin >> n;
  vector<int> a(n);
  for (int &x : a) cin >> x;
  vector<int> dp(n, 1);              // อย่างน้อยก็มี a[i] ตัวเดียว
  for (int i = 0; i < n; i++)
    for (int j = 0; j < i; j++)
      if (a[j] < a[i]) dp[i] = max(dp[i], dp[j] + 1);
  cout << *max_element(dp.begin(), dp.end()) << '\n';
}`;

const at = lineFinder(code, 'lisQuadratic');

const L = (() => {
  const dpDecl = at('vector<int> dp(n, 1);');
  const outer = at('for (int i = 0; i < n; i++)', dpDecl);
  const inner = at('for (int j = 0; j < i; j++)', outer);
  return {
    readA: at('for (int &x : a) cin >> x;'),
    dpDecl,
    outer,
    inner,
    // `if (a[j] < a[i]) dp[i] = max(dp[i], dp[j] + 1);` is one line.
    update: at('if (a[j] < a[i]) dp[i] = max(dp[i], dp[j] + 1);', inner),
    out: at('cout << *max_element(dp.begin(), dp.end())'),
  };
})();

function parse(text: string) {
  const r = parseCountAndList(text, LIMITS.n, LIMITS.a, 'values');
  return 'errors' in r ? r : { ok: true as const, value: { a: r.value } };
}

function trace(input: LisInput): Step<DpTableView>[] {
  const { a } = input;
  const n = a.length;
  const dp: (number | null)[] = Array<number | null>(n).fill(null);
  const colLabels = a.map((_, i) => String(i));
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
            { label: 'a[i]', kind: 'input', values: a },
            { label: 'dp[i]', kind: 'dp', values: dp },
          ],
          marks,
        ),
        note,
      },
    });

  dp.fill(1);
  push(
    [L.readA, L.dpDecl],
    `อ่านอาเรย์ a ยาว ${n} แล้วตั้ง dp ทุกช่องเป็น 1 เพราะ dp[i] = ความยาว LIS ที่จบที่ตัว i พอดี อย่างน้อยก็มี a[i] ตัวเดียวเอง`,
    { n, a: arrayVar(a), dp: arrayVar(dp) },
    {},
    null,
  );

  for (let i = 0; i < n; i++) {
    if (i === 0) {
      push(
        [L.outer],
        `i = 0: ยังไม่มี j ให้เทียบเลย (j < 0 ว่าง) dp[0] เลยเป็น 1 ตามเดิม`,
        { i, dp: arrayVar(dp, { highlight: [0] }) },
        { current: [[1, 0]], reads: [[0, 0]] },
        'i = 0',
      );
      continue;
    }
    for (let j = 0; j < i; j++) {
      const less = a[j] < a[i];
      const before = dp[i] as number;
      const vars = { i, j, 'a[j]': a[j], 'a[i]': a[i], 'dp[i]': before, 'dp[j]': dp[j] as number };
      const marks = { current: [[1, i]] as Marks, reads: [[0, j], [0, i], [1, j]] as Marks };
      if (less) {
        dp[i] = Math.max(before, (dp[j] as number) + 1);
        push(
          // The comparison and the update share one source line.
          [L.outer, L.inner, L.update],
          `i = ${i}, j = ${j}: a[${j}] = ${a[j]} < a[${i}] = ${a[i]} จึงต่อท้าย LIS ที่จบที่ j ได้ dp[${j}] + 1 = ${(dp[j] as number) + 1} เทียบกับ dp[${i}] เดิม ${before} ได้ dp[${i}] = ${dp[i]}`,
          { ...vars, 'dp[i]': dp[i] as number, dp: arrayVar(dp, { highlight: [i] }) },
          marks,
          `a[${j}] < a[${i}]`,
        );
      } else {
        push(
          [L.outer, L.inner, L.update],
          `i = ${i}, j = ${j}: a[${j}] = ${a[j]} ไม่น้อยกว่า a[${i}] = ${a[i]} (ต้องเพิ่มขึ้นอย่างเคร่งครัด) ต่อท้ายไม่ได้ ข้าม dp[${i}] ยังเป็น ${before}`,
          { ...vars, dp: arrayVar(dp, { highlight: [i] }) },
          marks,
          `a[${j}] < a[${i}] ไม่จริง`,
        );
      }
    }
  }

  const best = Math.max(...(dp as number[]));
  const bestMarks: [number, number][] = (dp as number[]).flatMap((v, i) => (v === best ? [[1, i] as [number, number]] : []));
  push(
    [L.out],
    `คำตอบคือค่ามากสุดของทุก dp[i] = ${best} ไม่ใช่ dp[n - 1] เพราะ LIS จบที่ตัวไหนก็ได้`,
    { answer: best, dp: arrayVar(dp, { highlight: bestMarks.map(([, c]) => c) }) },
    { best: bestMarks },
    null,
  );
  return steps;
}

const lisQuadratic: AlgorithmModule<LisInput, DpTableView> = {
  code,
  inputFormat: 'Line 1: n (1 to 12). Line 2: the n values a[0] .. a[n-1], each -99 to 99, exactly as the lesson reads them.',
  options: [],
  examples: [
    { name: 'Lesson sample (3 1 4 1 5 9 2 6)', input: '8\n3 1 4 1 5 9 2 6' },
    { name: 'Equal values never extend (strict)', input: '7\n2 2 2 5 5 1 9' },
    { name: 'Already increasing', input: '6\n1 2 3 4 5 6' },
  ],
  parse,
  trace,
  Renderer: DpTableRenderer,
};

export default lisQuadratic;
