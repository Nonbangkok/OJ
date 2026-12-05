import minCostStones from '../../../../features/visualizer/algorithms/dp-search/minCostStones';
import type { DpTableView } from '../../../../features/visualizer/renderers/dp-search/DpTableRenderer';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';
import { errorsOf, last, litText, parsed } from './helpers';

const m = minCostStones;
const run = (text: string) => m.trace(parsed(m, text));
const lit = (s: Parameters<typeof litText>[1]) => litText(m, s);
const dpRow = (v: unknown) => (v as DpTableView).rows[1].cells.map((c) => c.text);

// Independent reference: cheapest path by exhaustive search over the first step choices.
function cheapest(c: number[]): number {
  const n = c.length;
  const go = (i: number): number => (i === n - 1 ? c[i] : c[i] + Math.min(go(i + 1), i + 2 <= n - 1 ? go(i + 2) : Infinity));
  return go(0);
}

describe('minCostStones module', () => {
  it('parses every example', () => {
    expect(m.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of m.examples) expect(errorsOf(m, ex.input)).toEqual([]);
  });

  it('accepts CRLF and trailing blanks', () => {
    expect(m.parse('3 \r\n1 2 3 \r\n\r\n', {})).toEqual({ ok: true, value: { c: [1, 2, 3] } });
  });

  it('rejects limit violations on the right line', () => {
    expect(errorsOf(m, '')[0].line).toBe(0);
    expect(errorsOf(m, '0\n').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf(m, '15\n' + Array(15).fill('1').join(' ')).some((e) => e.line === 1)).toBe(true);
    expect(errorsOf(m, 'x\n1')[0].line).toBe(1);
    expect(errorsOf(m, '2')).toEqual([{ line: 2, message: expect.any(String) }]);
    expect(errorsOf(m, '2\n1 2 3')).toEqual([{ line: 2, message: 'Expected 2 costs, found 3.' }]);
    expect(errorsOf(m, '2\n1')).toEqual([{ line: 2, message: 'Expected 2 costs, found 1.' }]);
    expect(errorsOf(m, '2\n1 0')[0].line).toBe(2);
    expect(errorsOf(m, '2\n1 1000')[0].line).toBe(2);
    expect(errorsOf(m, '2\n1 x')[0].line).toBe(2);
    expect(errorsOf(m, '1\n1\n1')).toEqual([{ line: 3, message: 'Expected 2 lines, found 3.' }]);
    expect(m.parse('14\n' + Array(14).fill('999').join(' '), {}).ok).toBe(true);
  });

  it('matches the lesson table for c = 1 100 1 1 100 1: dp = 1 101 2 3 102 4', () => {
    const steps = run('6\n1 100 1 1 100 1');
    expect(dpRow(last(steps).view)).toEqual(['1', '101', '2', '3', '102', '4']);
    expect(last(steps).vars.answer).toBe(4);
  });

  it('property: random inputs agree with exhaustive search', () => {
    const rnd = mulberry32(2024);
    for (let t = 0; t < 40; t++) {
      const n = 1 + Math.floor(rnd() * 10);
      const c = Array.from({ length: n }, () => 1 + Math.floor(rnd() * 20));
      const steps = run(`${n}\n${c.join(' ')}`);
      expect(last(steps).vars.answer).toBe(cheapest(c));
    }
  });

  it('property: the whole dp row at every step matches a backward-recursion reference', () => {
    // f(i) = cheapest cost to stand on stone i, written as plain recursion from the back.
    const f = (c: number[], i: number): number => (i === 0 ? c[0] : i === 1 ? c[0] + c[1] : c[i] + Math.min(f(c, i - 1), f(c, i - 2)));
    const rnd = mulberry32(606);
    for (let t = 0; t < 30; t++) {
      const n = 1 + Math.floor(rnd() * 10);
      const c = Array.from({ length: n }, () => 1 + Math.floor(rnd() * 20));
      const steps = run(`${n}\n${c.join(' ')}`);
      let filled = 0;
      for (const s of steps.slice(0, -1)) {
        const row = dpRow(s.view);
        const count = row.filter((x) => x !== '').length;
        expect(count - filled === 0 || count - filled === 1).toBe(true);
        filled = count;
        // exactly the first `count` cells are filled, each equal to the reference
        expect(row.slice(0, count).map(Number)).toEqual(Array.from({ length: count }, (_, i) => f(c, i)));
        expect(row.slice(count).every((x) => x === '')).toBe(true);
      }
      expect(dpRow(last(steps).view).map(Number)).toEqual(Array.from({ length: n }, (_, i) => f(c, i)));
    }
  });

  it('marks the two cells each transition reads and the one it writes', () => {
    const steps = run('6\n1 100 1 1 100 1');
    const loop = steps.filter((s) => lit(s).includes('min(dp[i - 1], dp[i - 2])'));
    expect(loop).toHaveLength(4);
    const v = loop[0].view as DpTableView;
    const reads = v.rows[1].cells.map((c, i) => [c.state, i]).filter(([s]) => s === 'read').map(([, i]) => i);
    expect(reads).toEqual([0, 1]);
    expect(v.rows[1].cells[2].state).toBe('current');
  });

  it('lights the statement each step depicts', () => {
    const steps = run('6\n1 100 1 1 100 1');
    expect(lit(steps[0])).toContain('vector<long long> dp(n);');
    expect(lit(steps[1])).toContain('dp[0] = c[0];');
    expect(lit(steps[2])).toContain('if (n > 1) dp[1] = c[0] + c[1];');
    expect(lit(steps[3])).toContain('dp[i] = c[i] + min(dp[i - 1], dp[i - 2]);');
    expect(lit(last(steps))).toContain("cout << dp[n - 1]");
  });

  it('handles a single stone: only the base case', () => {
    const steps = run('1\n7');
    expect(last(steps).vars.answer).toBe(7);
    expect(steps.some((s) => lit(s).includes('if (n > 1)'))).toBe(false);
  });

  it('stays far under MAX_STEPS at the limit', () => {
    expect(run('14\n' + Array(14).fill('999').join(' ')).length).toBeLessThan(VISUALIZER.MAX_STEPS);
  });
});
