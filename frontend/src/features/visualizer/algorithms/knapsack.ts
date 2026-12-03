import type { AlgorithmModule, ParseError, Step } from '../types';
import { parseIntStrict, splitLines, tokens } from '../parseUtil';
import TableRenderer, { type TableView } from '../renderers/TableRenderer';

export interface KnapsackInput {
  cap: number;
  /** 1-indexed; index 0 is unused. */
  w: number[];
  v: number[];
}

const LIMITS = {
  n: { min: 1, max: 8 },
  cap: { min: 1, max: 20 },
  w: { min: 1, max: 20 },
  v: { min: 0, max: 999 },
};

// Copied from CP-Author/lessons/intermediate/04-dynamic-programming/dp-grids-knapsack.md ("ย้อนหาว่าเลือกชิ้นไหน").
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

int main() {
  int n, cap;
  cin >> n >> cap;
  vector<int> w(n + 1);
  vector<long long> v(n + 1);
  for (int i = 1; i <= n; i++) cin >> w[i] >> v[i];
  vector<vector<long long>> dp(n + 1, vector<long long>(cap + 1, 0));
  for (int i = 1; i <= n; i++)
    for (int c = 0; c <= cap; c++) {
      dp[i][c] = dp[i - 1][c];                                   // ไม่เอาชิ้น i
      if (w[i] <= c) dp[i][c] = max(dp[i][c], dp[i - 1][c - w[i]] + v[i]);
    }

  vector<int> chosen;
  for (int i = n, c = cap; i >= 1; i--)
    if (dp[i][c] != dp[i - 1][c]) {   // ค่าเปลี่ยน = ชิ้น i ถูกเลือก
      chosen.push_back(i);
      c -= w[i];
    }
  reverse(chosen.begin(), chosen.end());
  cout << dp[n][cap] << '\n';
  for (int i : chosen) cout << i << ' ';
  cout << '\n';
}`;

const codeLines = code.split('\n');
/** 1-based line of the first line containing `needle`, searching from line `from` (1-based). */
function lineOf(needle: string, from = 1): number {
  for (let i = from - 1; i < codeLines.length; i++) if (codeLines[i].includes(needle)) return i + 1;
  throw new Error(`knapsack code is missing: ${needle}`);
}

const L = (() => {
  const dpDecl = lineOf('vector<vector<long long>> dp(n + 1');
  const rowLoop = lineOf('for (int i = 1; i <= n; i++)', dpDecl);
  const colLoop = lineOf('for (int c = 0; c <= cap; c++)', rowLoop);
  const trace = lineOf('for (int i = n, c = cap');
  return {
    dpDecl,
    rowLoop,
    colLoop,
    skip: lineOf('dp[i][c] = dp[i - 1][c];', colLoop),
    // The fit check and the take are one source line.
    fitAndTake: lineOf('if (w[i] <= c) dp[i][c] = max(dp[i][c], dp[i - 1][c - w[i]] + v[i]);', colLoop),
    trace,
    compare: lineOf('if (dp[i][c] != dp[i - 1][c])', trace),
    push: lineOf('chosen.push_back(i);', trace),
    shrink: lineOf('c -= w[i];', trace),
    out: lineOf("cout << dp[n][cap]"),
    outChosen: lineOf('for (int i : chosen)'),
  };
})();

function parse(text: string) {
  const lines = splitLines(text);
  if (lines.length === 0) {
    return { ok: false as const, errors: [{ line: 1, message: 'Enter "n W" on the first line, then n lines of "weight value".' }] };
  }
  const errors: ParseError[] = [];
  const head = tokens(lines[0]);
  const n = head.length === 2 ? parseIntStrict(head[0], LIMITS.n) : null;
  const cap = head.length === 2 ? parseIntStrict(head[1], LIMITS.cap) : null;
  if (head.length !== 2) {
    errors.push({ line: 1, message: 'The first line must be "n W" (two integers).' });
  } else {
    if (n === null) errors.push({ line: 1, message: `n must be an integer between ${LIMITS.n.min} and ${LIMITS.n.max}.` });
    if (cap === null) errors.push({ line: 1, message: `W must be an integer between ${LIMITS.cap.min} and ${LIMITS.cap.max}.` });
  }

  const w = [0];
  const v = [0];
  const items = lines.slice(1);
  if (n !== null && items.length !== n) {
    // Extra lines: name the first extra one. Missing lines: name the line where the next one should be.
    errors.push({
      line: items.length > n ? n + 2 : items.length + 2,
      message: `Expected ${n} item lines, found ${items.length}.`,
    });
  }
  items.forEach((line, i) => {
    const t = tokens(line);
    const lineNo = i + 2;
    if (t.length !== 2) {
      errors.push({ line: lineNo, message: 'An item line must be "weight value" (two integers).' });
      return;
    }
    const wi = parseIntStrict(t[0], LIMITS.w);
    const vi = parseIntStrict(t[1], LIMITS.v);
    if (wi === null) errors.push({ line: lineNo, message: `The weight must be an integer between ${LIMITS.w.min} and ${LIMITS.w.max}.` });
    if (vi === null) errors.push({ line: lineNo, message: `The value must be an integer between ${LIMITS.v.min} and ${LIMITS.v.max}.` });
    if (wi !== null && vi !== null) {
      w.push(wi);
      v.push(vi);
    }
  });

  if (errors.length > 0 || cap === null) return { ok: false as const, errors };
  return { ok: true as const, value: { cap, w, v } };
}

function trace(input: KnapsackInput): Step<TableView>[] {
  const { cap, w, v } = input;
  const n = w.length - 1;
  const dp: (number | null)[][] = Array.from({ length: n + 1 }, (_, i) => Array<number | null>(cap + 1).fill(i === 0 ? 0 : null));
  const rowLabels = ['0', ...Array.from({ length: n }, (_, k) => `${k + 1} (w=${w[k + 1]}, v=${v[k + 1]})`)];
  const colLabels = Array.from({ length: cap + 1 }, (_, c) => String(c));
  const chosen: number[] = [];
  const steps: Step<TableView>[] = [];

  const push = (
    line: number[],
    narration: string,
    vars: Step<TableView>['vars'],
    current: [number, number] | null,
    reads: [number, number][] = [],
    picked: number[] = chosen,
  ) =>
    steps.push({
      line,
      narration,
      vars,
      view: { rowLabels, colLabels, cells: dp.map((row) => [...row]), current, reads, chosenRows: [...picked] },
    });

  push(
    [L.dpDecl],
    `สร้างตาราง dp ขนาด (n + 1) x (cap + 1) = ${n + 1} x ${cap + 1} แถว 0 (ยังไม่มีของ) เป็น 0 ทุกช่อง ช่องอื่นรอเติมทีละช่อง`,
    { n, cap },
    null,
  );

  for (let i = 1; i <= n; i++) {
    for (let c = 0; c <= cap; c++) {
      const skip = dp[i - 1][c] as number;
      dp[i][c] = skip;
      const vars = { i, c, w: w[i], v: v[i] };
      if (w[i] <= c) {
        const take = (dp[i - 1][c - w[i]] as number) + v[i];
        dp[i][c] = Math.max(skip, take);
        push(
          [L.rowLoop, L.colLoop, L.skip, L.fitAndTake],
          `ชิ้น ${i} (หนัก ${w[i]}) ใส่ได้เมื่อ c = ${c}: ไม่เอา = dp[${i - 1}][${c}] = ${skip}, เอา = dp[${i - 1}][${c - w[i]}] + ${v[i]} = ${take} เลือกค่ามาก ได้ dp[${i}][${c}] = ${dp[i][c]}`,
          vars,
          [i, c],
          [[i - 1, c], [i - 1, c - w[i]]],
        );
      } else {
        push(
          [L.rowLoop, L.colLoop, L.skip, L.fitAndTake],
          `ชิ้น ${i} หนัก ${w[i]} แต่ c = ${c} ใส่ไม่ได้ จึงไม่เอา dp[${i}][${c}] = dp[${i - 1}][${c}] = ${skip}`,
          vars,
          [i, c],
          [[i - 1, c]],
        );
      }
    }
  }

  let c = cap;
  for (let i = n; i >= 1; i--) {
    const here = dp[i][c] as number;
    const above = dp[i - 1][c] as number;
    if (here !== above) {
      chosen.push(i);
      push(
        [L.trace, L.compare, L.push, L.shrink],
        `ย้อนที่ (${i}, ${c}): dp[${i}][${c}] = ${here} ไม่เท่ากับค่าบน ${above} แปลว่าชิ้น ${i} ถูกเลือก ลด c ลง ${w[i]} เหลือ ${c - w[i]} แล้วขึ้นแถวบน`,
        { i, c, 'dp[i][c]': here, 'dp[i-1][c]': above, chosen: [...chosen] },
        [i, c],
        [[i - 1, c]],
      );
      c -= w[i];
    } else {
      push(
        [L.trace, L.compare],
        `ย้อนที่ (${i}, ${c}): dp[${i}][${c}] = ${here} เท่ากับค่าบน จึงไม่ได้เลือกชิ้น ${i} ขึ้นแถวบนโดย c เท่าเดิม`,
        { i, c, 'dp[i][c]': here, 'dp[i-1][c]': above, chosen: [...chosen] },
        [i, c],
        [[i - 1, c]],
      );
    }
  }

  const answer = [...chosen].reverse();
  push(
    [L.out, L.outChosen],
    `ย้อนครบแล้ว พิมพ์ค่ามากสุด ${dp[n][cap]} และชิ้นที่เลือก ${answer.length > 0 ? answer.join(' ') : '(ไม่เลือกชิ้นไหนเลย)'}`,
    { answer: dp[n][cap], chosen: answer },
    null,
    [],
    answer,
  );
  return steps;
}

const knapsack: AlgorithmModule<KnapsackInput, TableView> = {
  code,
  inputFormat:
    'First line "n W" (1 to 8 items, capacity 1 to 20), then n lines "weight value" (weight 1 to 20, value 0 to 999), exactly as in the lesson.',
  options: [],
  examples: [
    { name: 'Lesson sample (3 items, W = 7)', input: '3 7\n3 4\n4 5\n2 3' },
    { name: 'Greedy by value fails', input: '4 10\n6 30\n5 20\n5 20\n4 5' },
    { name: 'An item heavier than W', input: '3 6\n9 100\n2 5\n4 7' },
  ],
  parse,
  trace,
  Renderer: TableRenderer,
};

export default knapsack;
