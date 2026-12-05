import workdays from '../../../../features/visualizer/algorithms/dp-search/noThreeWorkdays';
import type { DpTableView } from '../../../../features/visualizer/renderers/dp-search/DpTableRenderer';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';
import { errorsOf, last, litText, must, parsed } from './helpers';

const m = workdays;
const run = (text: string) => m.trace(parsed(m, text));
const lit = (s: Parameters<typeof litText>[1]) => litText(m, s);
const column = (v: unknown, c: number) => (v as DpTableView).rows.slice(1).map((r) => r.cells[c].text);

// Independent reference: try every set of workdays with no three in a row.
function brute(a: number[]): number {
  let best = 0;
  for (let mask = 0; mask < 1 << a.length; mask++) {
    let ok = true;
    let sum = 0;
    for (let i = 0; i < a.length; i++) {
      if (mask & (1 << i)) {
        sum += a[i];
        if (i >= 2 && mask & (1 << (i - 1)) && mask & (1 << (i - 2))) ok = false;
      }
    }
    if (ok) best = Math.max(best, sum);
  }
  return best;
}

describe('noThreeWorkdays module', () => {
  it('parses every example', () => {
    expect(m.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of m.examples) expect(errorsOf(m, ex.input)).toEqual([]);
    expect(m.examples[0].input).toBe('6\n5 5 5 1 5 5');
  });

  it('accepts CRLF and rejects limit violations on the right line', () => {
    expect(m.parse('2\r\n3 4 \r\n\r\n', {})).toEqual({ ok: true, value: { a: [3, 4] } });
    expect(errorsOf(m, '')[0].line).toBe(0);
    expect(errorsOf(m, '0\n')[0].line).toBe(1);
    expect(errorsOf(m, '13\n' + Array(13).fill('1').join(' '))[0].line).toBe(1);
    expect(errorsOf(m, '2\n1 1000')[0].line).toBe(2);
    expect(errorsOf(m, '2\n1 -1')[0].line).toBe(2);
    expect(errorsOf(m, '2\n1')).toEqual([{ line: 2, message: 'Expected 2 earnings, found 1.' }]);
    expect(m.parse('12\n' + Array(12).fill('999').join(' '), {}).ok).toBe(true);
  });

  it('matches the lesson table column by column (rest, 1, 2)', () => {
    const v = last(run('6\n5 5 5 1 5 5')).view;
    // Column 0 is the start state, then days 0..5.
    expect(column(v, 0)).toEqual(['0', '-', '-']);
    expect(column(v, 1)).toEqual(['0', '5', '-']);
    expect(column(v, 2)).toEqual(['5', '5', '10']);
    expect(column(v, 3)).toEqual(['10', '10', '10']);
    expect(column(v, 4)).toEqual(['10', '11', '11']);
    expect(column(v, 5)).toEqual(['11', '15', '16']);
    expect(column(v, 6)).toEqual(['16', '16', '20']);
    expect(last(run('6\n5 5 5 1 5 5')).vars.answer).toBe(20);
  });

  it('property: random earnings agree with the brute force', () => {
    const rnd = mulberry32(4242);
    for (let t = 0; t < 40; t++) {
      const n = 1 + Math.floor(rnd() * 10);
      const a = Array.from({ length: n }, () => Math.floor(rnd() * 30));
      expect(last(run(`${n}\n${a.join(' ')}`)).vars.answer).toBe(brute(a));
    }
  });

  it('fills the three new cells of a day one step at a time and reads the right old cells', () => {
    const steps = run('6\n5 5 5 1 5 5');
    const nd0 = steps.find((s) => lit(s).includes('nd[0] = max({dp[0], dp[1], dp[2]});'));
    const nd1 = steps.find((s) => lit(s).includes('nd[1] = dp[0] + a[i];'));
    const nd2 = steps.find((s) => lit(s).includes('nd[2] = dp[1] + a[i];'));
    const swap = steps.find((s) => lit(s).includes('dp = nd;'));
    expect(nd0 && nd1 && nd2 && swap).toBeTruthy();
    const reads = (s: typeof nd0) => ((s?.view as DpTableView).rows.flatMap((r, ri) => r.cells.map((c, ci) => [ri, ci, c.state] as const))).filter(([, , st]) => st === 'read').map(([ri]) => ri);
    // row 0 is a[i]; rows 1..3 are dp[.][0..2]; the previous column is read
    expect(reads(nd0)).toEqual([1, 2, 3]);
    expect(reads(nd1)).toEqual([0, 1]);
    expect(reads(nd2)).toEqual([0, 2]);
    // the first step of a day also lights the loop header and the declaration of nd
    expect(lit(must(nd0))).toContain('for (int i = 0; i < n; i++) {');
    expect(lit(must(nd0))).toContain('array<long long, 3> nd;');
    expect(steps.filter((s) => lit(s).includes('dp = nd;'))).toHaveLength(6);
  });

  it('never lights a statement it does not depict', () => {
    const steps = run('3\n5 5 5');
    expect(lit(steps[0])).toContain('array<long long, 3> dp = {0, NEG, NEG};');
    expect(lit(last(steps))).toContain('cout << max({dp[0], dp[1], dp[2]})');
  });

  it('three workdays in a row is impossible: n = 3 of 5 5 5 gives 10', () => {
    expect(last(run('3\n5 5 5')).vars.answer).toBe(10);
  });

  it('stays under MAX_STEPS at the limit', () => {
    expect(run('12\n' + Array(12).fill('999').join(' ')).length).toBeLessThan(VISUALIZER.MAX_STEPS);
  });
});
