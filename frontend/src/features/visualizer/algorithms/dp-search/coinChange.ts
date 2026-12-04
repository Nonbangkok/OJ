import type { AlgorithmModule, Options, ParseError, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { byLine, parseIntStrict, splitLines, tokens } from '../../parseUtil';
import { arrayVar } from '../../varShapes';
import DpTableRenderer, { type DpTableView } from '../../renderers/dp-search/DpTableRenderer';
import { buildRows, type Marks } from './dpTable';

export interface CoinChangeInput {
  x: number;
  coins: number[];
  /** Which of the lesson's three loops the trace walks through (the Variant option). */
  variant: CoinVariant;
}

export type CoinVariant = 'combos' | 'orders' | 'fewest';

const LIMITS = { m: { min: 1, max: 4 }, x: { min: 1, max: 14 }, coin: { min: 1, max: 14 } };

const MOD = 1_000_000_007;
const INF = 1e9;

// Copied verbatim from CP-Author/lessons/intermediate/04-dynamic-programming/dp-basics.md ("Coin change: นับวิธีกับเหรียญน้อยสุด").
// The whole program is shown for every variant; the "variant" option only chooses which of its three loops the trace walks through.
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

const long long MOD = 1'000'000'007;
const int INF = 1e9;

int main() {
  int m, x;
  cin >> m >> x;
  vector<int> coin(m);
  for (int &c : coin) cin >> c;

  // 1. ไม่สนลำดับ: ลูปเหรียญอยู่ข้างนอก
  vector<long long> combos(x + 1, 0);
  combos[0] = 1;
  for (int c : coin)
    for (int s = c; s <= x; s++) combos[s] = (combos[s] + combos[s - c]) % MOD;

  // 2. สนลำดับ: ลูปเงินอยู่ข้างนอก (เหรียญสุดท้ายเป็นอะไรก็ได้)
  vector<long long> orders(x + 1, 0);
  orders[0] = 1;
  for (int s = 1; s <= x; s++)
    for (int c : coin)
      if (s - c >= 0) orders[s] = (orders[s] + orders[s - c]) % MOD;

  // 3. เหรียญน้อยสุด: บวกเปลี่ยนเป็น min, ค่าเริ่มต้นเป็น INF (จ่ายไม่ได้)
  vector<int> fewest(x + 1, INF);
  fewest[0] = 0;
  for (int s = 1; s <= x; s++)
    for (int c : coin)
      if (s - c >= 0 && fewest[s - c] != INF) fewest[s] = min(fewest[s], fewest[s - c] + 1);

  cout << combos[x] << ' ' << orders[x] << ' ';
  cout << (fewest[x] == INF ? -1 : fewest[x]) << '\n';
}`;

const at = lineFinder(code, 'coinChange');

const L = (() => {
  const combosDecl = at('vector<long long> combos(x + 1, 0);');
  const combosCoin = at('for (int c : coin)', combosDecl);
  const ordersDecl = at('vector<long long> orders(x + 1, 0);');
  const ordersMoney = at('for (int s = 1; s <= x; s++)', ordersDecl);
  const fewestDecl = at('vector<int> fewest(x + 1, INF);');
  const fewestMoney = at('for (int s = 1; s <= x; s++)', fewestDecl);
  return {
    read: at('cin >> m >> x;'),
    readCoins: at('for (int &c : coin) cin >> c;'),
    combosDecl,
    combosBase: at('combos[0] = 1;', combosDecl),
    combosCoin,
    // The `s` loop and its body are one source line.
    combosLoop: at('for (int s = c; s <= x; s++) combos[s] = (combos[s] + combos[s - c]) % MOD;', combosCoin),
    ordersDecl,
    ordersBase: at('orders[0] = 1;', ordersDecl),
    ordersMoney,
    ordersCoin: at('for (int c : coin)', ordersMoney),
    ordersUpdate: at('if (s - c >= 0) orders[s] = (orders[s] + orders[s - c]) % MOD;', ordersMoney),
    fewestDecl,
    fewestBase: at('fewest[0] = 0;', fewestDecl),
    fewestMoney,
    fewestCoin: at('for (int c : coin)', fewestMoney),
    fewestUpdate: at('if (s - c >= 0 && fewest[s - c] != INF) fewest[s] = min(fewest[s], fewest[s - c] + 1);', fewestMoney),
    outBoth: at("cout << combos[x] << ' ' << orders[x] << ' ';"),
    outFewest: at('cout << (fewest[x] == INF ? -1 : fewest[x]) << '),
  };
})();

function parse(text: string, options: Options) {
  const lines = splitLines(text);
  if (lines.length === 0) return { ok: false as const, errors: [{ line: 0, message: 'Enter "m X" on the first line and the m coin values on the second.' }] };
  const errors: ParseError[] = [];
  const head = tokens(lines[0]);
  const m = head.length === 2 ? parseIntStrict(head[0], LIMITS.m) : null;
  const x = head.length === 2 ? parseIntStrict(head[1], LIMITS.x) : null;
  if (head.length !== 2) errors.push({ line: 1, message: 'The first line must be "m X" (two integers).' });
  else {
    if (m === null) errors.push({ line: 1, message: `m must be an integer between ${LIMITS.m.min} and ${LIMITS.m.max}.` });
    if (x === null) errors.push({ line: 1, message: `X must be an integer between ${LIMITS.x.min} and ${LIMITS.x.max}.` });
  }
  if (lines.length < 2) errors.push({ line: 2, message: 'Expected a second line with the m coin values.' });
  if (lines.length > 2) errors.push({ line: 3, message: `Expected 2 lines, found ${lines.length}.` });
  const coins: number[] = [];
  if (lines.length >= 2) {
    const t = tokens(lines[1]);
    if (m !== null && t.length !== m) errors.push({ line: 2, message: `Expected ${m} coins, found ${t.length}.` });
    let bad = false;
    for (const tok of t) {
      const v = parseIntStrict(tok, LIMITS.coin);
      if (v === null) bad = true;
      else coins.push(v);
    }
    if (bad) errors.push({ line: 2, message: `Each coin must be an integer between ${LIMITS.coin.min} and ${LIMITS.coin.max}.` });
  }
  if (errors.length > 0 || x === null) return { ok: false as const, errors: byLine(errors) };
  const variant: CoinVariant = options.variant === 'orders' || options.variant === 'fewest' ? options.variant : 'combos';
  return { ok: true as const, value: { x, coins, variant } };
}

const NAMES: Record<CoinVariant, string> = { combos: 'combos', orders: 'orders', fewest: 'fewest' };

function trace(input: CoinChangeInput): Step<DpTableView>[] {
  const { x, coins, variant } = input;
  const name = NAMES[variant];
  const f: number[] = Array<number>(x + 1).fill(variant === 'fewest' ? INF : 0);
  f[0] = variant === 'fewest' ? 0 : 1;
  const written: boolean[] = Array<boolean>(x + 1).fill(false);
  const colLabels = Array.from({ length: x + 1 }, (_, s) => String(s));
  const steps: Step<DpTableView>[] = [];
  const shown = (): (number | null)[] => f.map((v, s) => (written[s] ? (v >= INF ? Infinity : v) : null));
  const asVar = (cursor?: number) => arrayVar(f.map((v) => (v >= INF ? Infinity : v)), cursor === undefined ? {} : { highlight: [cursor] });

  const push = (line: number[], narration: string, vars: Step<DpTableView>['vars'], marks: { current?: Marks; reads?: Marks; best?: Marks }, note: string | null) =>
    steps.push({
      line,
      narration,
      vars,
      view: { corner: 's', colLabels, rows: buildRows([{ label: `${name}[s]`, kind: 'dp', values: shown() }], marks), note },
    });

  const coinList = `{${coins.join(', ')}}`;
  push(
    [L.read, L.readCoins],
    `อ่านเหรียญ ${coins.length} ชนิด ${coinList} และเงินที่ต้องจ่าย X = ${x} ผังนี้เดินเฉพาะแบบ ${variant === 'combos' ? '1 นับวิธีไม่สนลำดับ (combos)' : variant === 'orders' ? '2 นับวิธีสนลำดับ (orders)' : '3 เหรียญน้อยสุด (fewest)'}`,
    { m: coins.length, x, coin: arrayVar(coins) },
    {},
    `เหรียญ ${coinList}, X = ${x}`,
  );

  const baseLines = variant === 'combos' ? [L.combosDecl, L.combosBase] : variant === 'orders' ? [L.ordersDecl, L.ordersBase] : [L.fewestDecl, L.fewestBase];
  written.fill(true);
  push(
    baseLines,
    variant === 'fewest'
      ? `fewest ยาว ${x + 1} ช่อง เริ่มทุกช่องเป็น INF (จ่ายไม่ได้) ยกเว้น fewest[0] = 0 เพราะจ่ายเงิน 0 บาทใช้ 0 เหรียญ (ในตารางแสดง INF เป็น ∞)`
      : `${name} ยาว ${x + 1} ช่อง เริ่มทุกช่องเป็น 0 ยกเว้น ${name}[0] = 1 เพราะการจ่าย 0 บาทมีหนึ่งวิธีคือไม่จ่ายอะไรเลย`,
    { x, [name]: asVar() },
    {},
    null,
  );

  if (variant === 'combos') {
    for (const c of coins) {
      if (c > x) {
        push([L.combosCoin, L.combosLoop], `เหรียญ c = ${c} มากกว่า X = ${x} ลูป s = c ถึง x ไม่ทำงานเลย เหรียญนี้ไม่เปลี่ยนอะไร`, { c, x, [name]: asVar() }, {}, `c = ${c}`);
        continue;
      }
      for (let s = c; s <= x; s++) {
        const old = f[s];
        const add = f[s - c];
        f[s] = (old + add) % MOD;
        push(
          [L.combosCoin, L.combosLoop],
          `เหรียญ c = ${c}, s = ${s}: combos[${s}] = combos[${s}] + combos[${s - c}] = ${old} + ${add} = ${f[s]} (ลูปเหรียญอยู่ข้างนอก จึงใช้เหรียญตามลำดับชนิดเสมอ)`,
          { c, s, [name]: asVar(s) },
          { current: [[0, s]], reads: [[0, s - c]] },
          `เหรียญ c = ${c}`,
        );
      }
    }
  } else if (variant === 'orders') {
    for (let s = 1; s <= x; s++) {
      for (const c of coins) {
        if (s - c >= 0) {
          const old = f[s];
          const add = f[s - c];
          f[s] = (old + add) % MOD;
          push(
            [L.ordersMoney, L.ordersCoin, L.ordersUpdate],
            `s = ${s}, เหรียญสุดท้าย c = ${c}: orders[${s}] = orders[${s}] + orders[${s - c}] = ${old} + ${add} = ${f[s]} (ลูปเงินอยู่ข้างนอก เหรียญสุดท้ายเป็นอะไรก็ได้)`,
            { s, c, [name]: asVar(s) },
            { current: [[0, s]], reads: [[0, s - c]] },
            `s = ${s}`,
          );
        } else {
          push(
            [L.ordersMoney, L.ordersCoin, L.ordersUpdate],
            `s = ${s}, c = ${c}: s - c = ${s - c} ติดลบ เหรียญใหญ่เกินกว่าเงิน ${s} บาท จึงข้าม orders[${s}] ยังเป็น ${f[s]}`,
            { s, c, [name]: asVar(s) },
            { current: [[0, s]] },
            `s = ${s}`,
          );
        }
      }
    }
  } else {
    for (let s = 1; s <= x; s++) {
      for (const c of coins) {
        if (s - c >= 0 && f[s - c] !== INF) {
          const old = f[s];
          const via = f[s - c] + 1;
          f[s] = Math.min(old, via);
          push(
            [L.fewestMoney, L.fewestCoin, L.fewestUpdate],
            `s = ${s}, c = ${c}: fewest[${s - c}] + 1 = ${via} เทียบกับ fewest[${s}] เดิม ${old >= INF ? '∞' : old} ได้ ${f[s]}`,
            { s, c, [name]: asVar(s) },
            { current: [[0, s]], reads: [[0, s - c]] },
            `s = ${s}`,
          );
        } else {
          const why = s - c < 0 ? `s - c = ${s - c} ติดลบ` : `fewest[${s - c}] เป็น INF (จ่าย ${s - c} บาทไม่ได้)`;
          push(
            [L.fewestMoney, L.fewestCoin, L.fewestUpdate],
            `s = ${s}, c = ${c}: ${why} จึงข้าม fewest[${s}] ยังเป็น ${f[s] >= INF ? '∞' : f[s]}`,
            { s, c, [name]: asVar(s) },
            s - c >= 0 ? { current: [[0, s]], reads: [[0, s - c]] } : { current: [[0, s]] },
            `s = ${s}`,
          );
        }
      }
    }
  }

  const answer = variant === 'fewest' && f[x] === INF ? -1 : f[x];
  push(
    [variant === 'fewest' ? L.outFewest : L.outBoth],
    variant === 'fewest'
      ? `ตอบ fewest[${x}] = ${f[x] >= INF ? '∞ จึงพิมพ์ -1 (จ่ายไม่ได้)' : f[x]}`
      : `ตอบ ${name}[${x}] = ${f[x]} (บรรทัดนี้พิมพ์ทั้ง combos กับ orders แต่ผังนี้เดินเฉพาะ ${name})`,
    { answer, [name]: asVar(x) },
    { best: [[0, x]] },
    null,
  );
  return steps;
}

const options = [
  {
    key: 'variant',
    label: 'Variant',
    choices: [
      { value: 'combos', label: '1. Count combinations (coin loop outside)' },
      { value: 'orders', label: '2. Count orderings (money loop outside)' },
      { value: 'fewest', label: '3. Fewest coins (min)' },
    ],
    defaultValue: 'combos',
  },
];

const coinChange: AlgorithmModule<CoinChangeInput, DpTableView> = {
  code,
  inputFormat:
    'Line 1: "m X" (1 to 4 coin types, X from 1 to 14). Line 2: the m coin values, each 1 to 14. The Variant option picks which of the lesson\'s three loops to walk through.',
  options,
  examples: [
    { name: 'Lesson sample, count combinations (answer 4)', input: '3 6\n1 3 4', options: { variant: 'combos' } },
    { name: 'Same coins, count orderings (answer 9)', input: '3 6\n1 3 4', options: { variant: 'orders' } },
    { name: 'Same coins, fewest coins (answer 2, greedy gives 3)', input: '3 6\n1 3 4', options: { variant: 'fewest' } },
    { name: 'Unpayable amount (fewest, answer -1)', input: '2 5\n2 4', options: { variant: 'fewest' } },
  ],
  parse,
  trace,
  Renderer: DpTableRenderer,
};

export default coinChange;
