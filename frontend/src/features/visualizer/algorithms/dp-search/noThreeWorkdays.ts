import type { AlgorithmModule, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { arrayVar } from '../../varShapes';
import DpTableRenderer, { type DpTableView } from '../../renderers/dp-search/DpTableRenderer';
import { buildRows, parseCountAndList, type CellValue, type Marks } from './dpTable';

export interface WorkdaysInput {
  a: number[];
}

const LIMITS = { n: { min: 1, max: 12 }, a: { min: 0, max: 999 } };

// Copied verbatim from CP-Author/lessons/intermediate/04-dynamic-programming/dp-basics.md ("เมื่อ state ต้องจำมากกว่าตำแหน่ง").
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

int main() {
  int n;
  cin >> n;
  vector<long long> a(n);
  for (auto &x : a) cin >> x;
  const long long NEG = LLONG_MIN / 4;          // state ที่เป็นไปไม่ได้
  array<long long, 3> dp = {0, NEG, NEG};       // ก่อนวันแรก: ยังไม่ได้ทำงานเลย
  for (int i = 0; i < n; i++) {
    array<long long, 3> nd;
    nd[0] = max({dp[0], dp[1], dp[2]});         // วันนี้พัก
    nd[1] = dp[0] + a[i];                       // ทำงานวันแรกของช่วง
    nd[2] = dp[1] + a[i];                       // ทำงานวันที่สองติดกัน
    dp = nd;
  }
  cout << max({dp[0], dp[1], dp[2]}) << '\n';
}`;

const at = lineFinder(code, 'noThreeWorkdays');

const L = (() => {
  const loop = at('for (int i = 0; i < n; i++) {');
  return {
    read: at('cin >> n;'),
    readA: at('for (auto &x : a) cin >> x;'),
    neg: at('const long long NEG = LLONG_MIN / 4;'),
    init: at('array<long long, 3> dp = {0, NEG, NEG};'),
    loop,
    ndDecl: at('array<long long, 3> nd;', loop),
    nd0: at('nd[0] = max({dp[0], dp[1], dp[2]});', loop),
    nd1: at('nd[1] = dp[0] + a[i];', loop),
    nd2: at('nd[2] = dp[1] + a[i];', loop),
    swap: at('dp = nd;', loop),
    out: at('cout << max({dp[0], dp[1], dp[2]})'),
  };
})();

function parse(text: string) {
  const r = parseCountAndList(text, LIMITS.n, LIMITS.a, 'earnings');
  return 'errors' in r ? r : { ok: true as const, value: { a: r.value } };
}

type Day = (number | null)[];

function trace(input: WorkdaysInput): Step<DpTableView>[] {
  const { a } = input;
  const n = a.length;
  // dpv[k][c]: column 0 is the state before the first day, column i + 1 is day i. null = impossible (NEG) or not filled yet.
  const dpv: CellValue[][] = [0, 1, 2].map(() => Array<CellValue>(n + 1).fill(null));
  const colLabels = ['start', ...a.map((_, i) => String(i))];
  const steps: Step<DpTableView>[] = [];
  const aRow = (): CellValue[] => ['', ...a];

  const push = (line: number[], narration: string, vars: Step<DpTableView>['vars'], marks: { current?: Marks; reads?: Marks; best?: Marks }, note: string | null) =>
    steps.push({
      line,
      narration,
      vars,
      view: {
        corner: 'day',
        colLabels,
        rows: buildRows(
          [
            { label: 'a[i]', kind: 'input', values: aRow() },
            { label: 'dp[i][0] rest', kind: 'dp', values: dpv[0] },
            { label: 'dp[i][1]', kind: 'dp', values: dpv[1] },
            { label: 'dp[i][2]', kind: 'dp', values: dpv[2] },
          ],
          marks,
        ),
        note,
      },
    });

  let dp: Day = [0, null, null];
  [0, null, null].forEach((v, k) => { dpv[k][0] = v === null ? '-' : v; });
  push(
    [L.read, L.readA, L.neg, L.init],
    `อ่านรายได้ ${n} วัน แล้วตั้ง dp = {0, NEG, NEG} ก่อนวันแรก ยังไม่ได้ทำงานเลยจึงทำงานติดกันมาแล้ว 0 วัน (k = 0) ส่วน k = 1 กับ 2 เป็นไปไม่ได้ จึงใช้ NEG แทน (ในตารางเขียน -)`,
    { n, a: arrayVar(a), dp: arrayVar(dp) },
    { current: [[1, 0], [2, 0], [3, 0]] },
    null,
  );

  for (let i = 0; i < n; i++) {
    const col = i + 1;
    const prev = dp;
    const nd: Day = [];
    const bestPrev = Math.max(...(prev.filter((v) => v !== null) as number[]));
    const day = { i, 'a[i]': a[i], dp: arrayVar(prev) };

    nd[0] = bestPrev;
    dpv[0][col] = nd[0];
    push(
      [L.loop, L.ndDecl, L.nd0],
      `วัน ${i}: ถ้าวันนี้พัก ทำงานติดกันก็กลับเป็น 0 วัน ไม่ว่าเมื่อวานจะอยู่ state ไหน nd[0] = max(dp[0], dp[1], dp[2]) = ${bestPrev}`,
      { ...day, nd: arrayVar(nd) },
      { current: [[1, col]], reads: [[1, col - 1], [2, col - 1], [3, col - 1]] },
      `วัน ${i}`,
    );

    nd[1] = (prev[0] as number) + a[i];
    dpv[1][col] = nd[1];
    push(
      [L.nd1],
      `ทำงานวันแรกของช่วง: ต้องพักเมื่อวานมา (k = 0) จึง nd[1] = dp[0] + a[${i}] = ${prev[0]} + ${a[i]} = ${nd[1]}`,
      { ...day, nd: arrayVar(nd) },
      { current: [[2, col]], reads: [[1, col - 1], [0, col]] },
      `วัน ${i}`,
    );

    nd[2] = prev[1] === null ? null : prev[1] + a[i];
    dpv[2][col] = nd[2] === null ? '-' : nd[2];
    push(
      [L.nd2],
      nd[2] === null
        ? `ทำงานวันที่สองติดกัน: ต้องเมื่อวานทำงานวันแรกมา (k = 1) แต่ dp[1] เป็นไปไม่ได้ nd[2] เลยยังเป็นไปไม่ได้ (-)`
        : `ทำงานวันที่สองติดกัน: เมื่อวานต้องอยู่ที่ k = 1 จึง nd[2] = dp[1] + a[${i}] = ${prev[1]} + ${a[i]} = ${nd[2]}`,
      { ...day, nd: arrayVar(nd) },
      { current: [[3, col]], reads: [[2, col - 1], [0, col]] },
      `วัน ${i}`,
    );

    dp = nd;
    push(
      [L.swap],
      `dp = nd: ตอนนี้ dp คือ state ของสิ้นวัน ${i} ทั้งสามช่อง ใช้เป็นข้อมูลของวันถัดไป`,
      { i, dp: arrayVar(dp) },
      { current: [[1, col], [2, col], [3, col]] },
      `วัน ${i}`,
    );
  }

  const last = dp.filter((v) => v !== null) as number[];
  const best = Math.max(...last);
  const bestMarks: [number, number][] = dp.flatMap((v, k) => (v === best ? [[k + 1, n] as [number, number]] : []));
  push(
    [L.out],
    `คำตอบคือค่ามากสุดของสามช่องในวันสุดท้าย = ${best} (ไม่มีช่วงทำงานติดกันสามวันเลย)`,
    { answer: best, dp: arrayVar(dp) },
    { best: bestMarks },
    null,
  );
  return steps;
}

const noThreeWorkdays: AlgorithmModule<WorkdaysInput, DpTableView> = {
  code,
  inputFormat: 'Line 1: n days (1 to 12). Line 2: the n earnings a[0] .. a[n-1], each 0 to 999, exactly as the lesson reads them.',
  options: [],
  examples: [
    { name: 'Lesson sample (5 5 5 1 5 5, answer 20)', input: '6\n5 5 5 1 5 5' },
    { name: 'A tiny day in the middle', input: '7\n9 9 1 9 9 1 9' },
    { name: 'Two days only (no limit bites)', input: '2\n4 7' },
  ],
  parse,
  trace,
  Renderer: DpTableRenderer,
};

export default noThreeWorkdays;
