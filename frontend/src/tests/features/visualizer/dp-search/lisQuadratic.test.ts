import lis from '../../../../features/visualizer/algorithms/dp-search/lisQuadratic';
import type { DpTableView } from '../../../../features/visualizer/renderers/dp-search/DpTableRenderer';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';
import { errorsOf, last, litText, parsed } from './helpers';

const m = lis;
const run = (text: string) => m.trace(parsed(m, text));
const lit = (s: Parameters<typeof litText>[1]) => litText(m, s);
const dpRow = (v: unknown) => (v as DpTableView).rows[1].cells.map((c) => c.text);

// Independent reference: longest strictly increasing subsequence by subset enumeration.
function bruteLis(a: number[]): number {
  let best = 0;
  for (let mask = 1; mask < 1 << a.length; mask++) {
    let prev = -Infinity;
    let ok = true;
    let len = 0;
    for (let i = 0; i < a.length && ok; i++) {
      if (!(mask & (1 << i))) continue;
      if (a[i] <= prev) ok = false;
      prev = a[i];
      len++;
    }
    if (ok) best = Math.max(best, len);
  }
  return best;
}

describe('lisQuadratic module', () => {
  it('parses every example', () => {
    expect(m.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of m.examples) expect(errorsOf(m, ex.input)).toEqual([]);
    expect(m.examples[0].input).toBe('8\n3 1 4 1 5 9 2 6');
  });

  it('accepts CRLF and rejects limit violations on the right line', () => {
    expect(m.parse('3\r\n1 2 3 \r\n\r\n', {})).toEqual({ ok: true, value: { a: [1, 2, 3] } });
    expect(errorsOf(m, '')[0].line).toBe(0);
    expect(errorsOf(m, '0\n')[0].line).toBe(1);
    expect(errorsOf(m, '13\n' + Array(13).fill('1').join(' '))[0].line).toBe(1);
    expect(errorsOf(m, '2\n1 100')[0].line).toBe(2);
    expect(errorsOf(m, '2\n1 -100')[0].line).toBe(2);
    expect(errorsOf(m, '2\n1 x')[0].line).toBe(2);
    expect(errorsOf(m, '2\n1')).toEqual([{ line: 2, message: 'Expected 2 values, found 1.' }]);
    expect(errorsOf(m, '1\n1\n2')).toEqual([{ line: 3, message: 'Expected 2 lines, found 3.' }]);
    expect(m.parse('12\n' + Array(12).fill('-99').join(' '), {}).ok).toBe(true);
  });

  it('matches the lesson table: dp = 1 1 2 1 3 4 2 4, answer 4', () => {
    const steps = run('8\n3 1 4 1 5 9 2 6');
    expect(dpRow(last(steps).view)).toEqual(['1', '1', '2', '1', '3', '4', '2', '4']);
    expect(last(steps).vars.answer).toBe(4);
  });

  it('property: random arrays agree with brute force', () => {
    const rnd = mulberry32(77);
    for (let t = 0; t < 40; t++) {
      const n = 1 + Math.floor(rnd() * 10);
      const a = Array.from({ length: n }, () => Math.floor(rnd() * 12) - 4);
      const steps = run(`${n}\n${a.join(' ')}`);
      expect(last(steps).vars.answer).toBe(bruteLis(a));
    }
  });

  it('does one step per (i, j) comparison and updates dp only when a[j] < a[i]', () => {
    const arr = [3, 1, 4, 1, 5, 9, 2, 6];
    const steps = run('8\n3 1 4 1 5 9 2 6');
    const compares = steps.filter((s) => lit(s).includes('if (a[j] < a[i]) dp[i] = max(dp[i], dp[j] + 1);'));
    expect(compares).toHaveLength(28);
    // The reference: the dp[i] each comparison leaves behind, replayed independently.
    const dp = arr.map(() => 1);
    const expected: number[] = [];
    for (let i = 0; i < arr.length; i++) for (let j = 0; j < i; j++) {
      if (arr[j] < arr[i]) dp[i] = Math.max(dp[i], dp[j] + 1);
      expected.push(dp[i]);
    }
    expect(compares.map((s) => s.vars['dp[i]'])).toEqual(expected);
    // j comes from the loop line, so every comparison also lights both for-loops
    for (const s of compares) expect(lit(s)).toContain('for (int j = 0; j < i; j++)');
  });

  it('marks dp[i] current and the compared cells read', () => {
    const steps = run('8\n3 1 4 1 5 9 2 6');
    const first = steps.find((s) => lit(s).includes('if (a[j] < a[i])'));
    const v = (first ?? steps[0]).view as DpTableView;
    expect(v.rows[1].cells.filter((c) => c.state === 'current')).toHaveLength(1);
    expect(v.rows.flatMap((r) => r.cells).filter((c) => c.state === 'read').length).toBeGreaterThanOrEqual(2);
  });

  it('lights the init, loop and answer statements', () => {
    const steps = run('8\n3 1 4 1 5 9 2 6');
    expect(lit(steps[0])).toContain('vector<int> dp(n, 1);');
    expect(lit(last(steps))).toContain('*max_element(dp.begin(), dp.end())');
  });

  it('marks every cell that holds the maximum at the end', () => {
    const v = last(run('8\n3 1 4 1 5 9 2 6')).view as DpTableView;
    expect(v.rows[1].cells.map((c) => c.state === 'best')).toEqual([false, false, false, false, false, true, false, true]);
  });

  it('handles one element and stays under MAX_STEPS at the limit', () => {
    expect(last(run('1\n5')).vars.answer).toBe(1);
    const worst = run('12\n' + Array.from({ length: 12 }, (_, i) => i).join(' '));
    expect(worst.length).toBeLessThan(VISUALIZER.MAX_STEPS);
    expect(last(worst).vars.answer).toBe(12);
  });
});
