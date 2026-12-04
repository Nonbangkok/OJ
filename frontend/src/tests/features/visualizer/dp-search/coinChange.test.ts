import coinChange from '../../../../features/visualizer/algorithms/dp-search/coinChange';
import type { DpTableView } from '../../../../features/visualizer/renderers/dp-search/DpTableRenderer';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';
import { errorsOf, last, litText, must, parsed } from './helpers';

const m = coinChange;
type Variant = 'combos' | 'orders' | 'fewest';
const run = (text: string, variant: Variant) => m.trace(parsed(m, text, { variant }));
const lit = (s: Parameters<typeof litText>[1]) => litText(m, s);
const answerOf = (text: string, variant: Variant) => last(run(text, variant)).vars.answer;

// Independent references (plain recursion, no dp tables).
function countCombos(coins: number[], x: number, from = 0): number {
  if (x === 0) return 1;
  let total = 0;
  for (let k = from; k < coins.length; k++) if (x >= coins[k]) total += countCombos(coins, x - coins[k], k);
  return total;
}
function countOrders(coins: number[], x: number): number {
  if (x === 0) return 1;
  return coins.reduce((sum, c) => sum + (x >= c ? countOrders(coins, x - c) : 0), 0);
}
function fewest(coins: number[], x: number): number {
  if (x === 0) return 0;
  let best = Infinity;
  for (const c of coins) if (x >= c) best = Math.min(best, 1 + fewest(coins, x - c));
  return best;
}

describe('coinChange module', () => {
  it('has a variant option with the three lesson variants', () => {
    expect(m.options).toHaveLength(1);
    expect(m.options[0].choices.map((c) => c.value)).toEqual(['combos', 'orders', 'fewest']);
  });

  it('parses every example with its own options', () => {
    expect(m.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of m.examples) expect(errorsOf(m, ex.input, ex.options ?? {})).toEqual([]);
    expect(m.examples[0].input).toBe('3 6\n1 3 4');
  });

  it('accepts CRLF and rejects limit violations on the right line', () => {
    expect(m.parse('3 6 \r\n1 3 4\r\n\r\n', { variant: 'combos' })).toEqual({ ok: true, value: { x: 6, coins: [1, 3, 4], variant: 'combos' } });
    expect(errorsOf(m, '')[0].line).toBe(0);
    expect(errorsOf(m, '5 6\n1 2 3 4 5')[0].line).toBe(1);
    expect(errorsOf(m, '0 6\n')[0].line).toBe(1);
    expect(errorsOf(m, '1 15\n1')[0].line).toBe(1);
    expect(errorsOf(m, '1 0\n1')[0].line).toBe(1);
    expect(errorsOf(m, '1\n1')[0].line).toBe(1);
    expect(errorsOf(m, '2 6\n1 15')[0].line).toBe(2);
    expect(errorsOf(m, '2 6\n0 3')[0].line).toBe(2);
    expect(errorsOf(m, '2 6\n1')).toEqual([{ line: 2, message: 'Expected 2 coins, found 1.' }]);
    expect(errorsOf(m, '2 6\n1 2\n3')).toEqual([{ line: 3, message: 'Expected 2 lines, found 3.' }]);
    expect(errorsOf(m, '2 6')).toEqual([{ line: 2, message: expect.any(String) }]);
    expect(m.parse('4 14\n14 13 12 11', { variant: 'combos' }).ok).toBe(true);
  });

  it('matches the lesson sample 3 6 / 1 3 4: 4 9 2', () => {
    expect(answerOf('3 6\n1 3 4', 'combos')).toBe(4);
    expect(answerOf('3 6\n1 3 4', 'orders')).toBe(9);
    expect(answerOf('3 6\n1 3 4', 'fewest')).toBe(2);
  });

  it('property: all three variants agree with the recursive references', () => {
    const rnd = mulberry32(31);
    for (let t = 0; t < 40; t++) {
      const k = 1 + Math.floor(rnd() * 4);
      const coins = Array.from(new Set(Array.from({ length: k }, () => 1 + Math.floor(rnd() * 6))));
      const x = 1 + Math.floor(rnd() * 12);
      const text = `${coins.length} ${x}\n${coins.join(' ')}`;
      expect(answerOf(text, 'combos')).toBe(countCombos(coins, x));
      expect(answerOf(text, 'orders')).toBe(countOrders(coins, x));
      const f = fewest(coins, x);
      expect(answerOf(text, 'fewest')).toBe(f === Infinity ? -1 : f);
    }
  });

  it('draws one dp row whose last cell is the answer, and ∞ for unpayable amounts', () => {
    const v = last(run('2 5\n2 4', 'fewest')).view as DpTableView;
    expect(v.rows[0].cells.map((c) => c.text)).toEqual(['0', '∞', '1', '∞', '1', '∞']);
    expect(last(run('2 5\n2 4', 'fewest')).vars.answer).toBe(-1);
  });

  it('keeps the coin loop outside for combos and the money loop outside for orders', () => {
    const combos = run('3 6\n1 3 4', 'combos').filter((s) => lit(s).includes('combos[s] = (combos[s] + combos[s - c]) % MOD;'));
    // coin 1 fills s = 1..6 first, then coin 3 (s = 3..6), then coin 4 (s = 4..6)
    expect(combos.map((s) => [s.vars.c, s.vars.s])).toEqual([
      ...[1, 2, 3, 4, 5, 6].map((s) => [1, s]),
      ...[3, 4, 5, 6].map((s) => [3, s]),
      ...[4, 5, 6].map((s) => [4, s]),
    ]);
    const orders = run('3 6\n1 3 4', 'orders').filter((s) => lit(s).includes('if (s - c >= 0) orders[s]'));
    expect(orders.map((s) => [s.vars.s, s.vars.c]).slice(0, 4)).toEqual([[1, 1], [1, 3], [1, 4], [2, 1]]);
    expect(orders).toHaveLength(18);
  });

  it('lights the statements of the chosen variant only', () => {
    const steps = run('3 6\n1 3 4', 'fewest');
    const text = steps.map((s) => lit(s)).join('\n');
    expect(text).toContain('fewest[s] = min(fewest[s], fewest[s - c] + 1);');
    expect(text).not.toContain('combos[s] =');
    expect(text).not.toContain('orders[s] =');
    expect(lit(steps[0])).toContain('cin >> m >> x;');
    expect(lit(last(steps))).toContain('cout << (fewest[x] == INF ? -1 : fewest[x])');
    // a skipped (c > s) step lights the guard line but is not an update
    const skip = steps.find((s) => s.narration.includes('ข้าม'));
    expect(lit(must(skip))).toContain('if (s - c >= 0 && fewest[s - c] != INF)');
  });

  it('every lit line of every variant is inside the shown code, in that variant\'s own section, and is the statement the step depicts', () => {
    const lines = m.code.split('\n');
    const find = (needle: string, from = 0) => lines.findIndex((l, i) => i >= from && l.includes(needle)) + 1;
    const sec1 = find('// 1.');
    const sec2 = find('// 2.');
    const sec3 = find('// 3.');
    const out = find("cout << combos[x]");
    const sections: Record<Variant, [number, number]> = { combos: [sec1, sec2 - 1], orders: [sec2, sec3 - 1], fewest: [sec3, out - 1] };
    const expected: Record<Variant, string> = {
      combos: 'combos[s] = (combos[s] + combos[s - c]) % MOD;',
      orders: 'orders[s] = (orders[s] + orders[s - c]) % MOD;',
      fewest: 'fewest[s] = min(fewest[s], fewest[s - c] + 1);',
    };
    // the loop order each variant runs, from the code it shows
    const loopOrder: Record<Variant, string[]> = {
      combos: ['for (int c : coin)', 'for (int s = c; s <= x; s++)'],
      orders: ['for (int s = 1; s <= x; s++)', 'for (int c : coin)'],
      fewest: ['for (int s = 1; s <= x; s++)', 'for (int c : coin)'],
    };
    for (const variant of ['combos', 'orders', 'fewest'] as Variant[]) {
      const steps = run('3 6\n1 3 4', variant);
      const [from, to] = sections[variant];
      expect(m.codeFor).toBeUndefined();
      const body = lines.slice(from - 1, to).join('\n');
      for (const needle of loopOrder[variant]) expect(body).toContain(needle);
      expect(body.indexOf(loopOrder[variant][0])).toBeLessThan(body.indexOf(loopOrder[variant][1]));
      expect(body).toContain(expected[variant]);
      steps.forEach((s, k) => {
        for (const l of s.line) {
          expect(l).toBeGreaterThanOrEqual(1);
          expect(l).toBeLessThanOrEqual(lines.length);
          const inSection = l >= from && l <= to;
          const header = k === 0 && l < sec1;
          const outLine = k === steps.length - 1 && l >= out;
          expect(inSection || header || outLine).toBe(true);
        }
        // a step that applies the recurrence lights exactly that variant's statement
        if (s.narration.includes(' = ') && s.vars.c !== undefined && s.vars.s !== undefined && !s.narration.includes('ข้าม') && k > 1 && k < steps.length - 1 && !s.narration.includes('มากกว่า')) {
          expect(lit(s)).toContain(expected[variant].split(' = ')[0]);
        }
      });
    }
  });

  it('an unusable coin bigger than x draws an empty inner loop for combos', () => {
    const steps = run('2 3\n5 1', 'combos');
    expect(last(steps).vars.answer).toBe(1);
    expect(steps.some((s) => s.narration.includes('มากกว่า'))).toBe(true);
  });

  it('stays under MAX_STEPS at the limit', () => {
    for (const variant of ['combos', 'orders', 'fewest'] as Variant[]) {
      expect(run('4 14\n1 2 3 4', variant).length).toBeLessThan(VISUALIZER.MAX_STEPS);
    }
  });
});
