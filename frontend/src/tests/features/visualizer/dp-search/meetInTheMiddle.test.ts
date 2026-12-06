import meet from '../../../../features/visualizer/algorithms/dp-search/meetInTheMiddle';
import type { MeetView } from '../../../../features/visualizer/renderers/dp-search/MeetRenderer';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';
import { errorsOf, last, litText, must, parsed } from './helpers';

const m = meet;
const run = (text: string) => m.trace(parsed(m, text));
const lit = (s: Parameters<typeof litText>[1]) => litText(m, s);
const viewOf = (s: { view: unknown }) => s.view as MeetView;
const texts = (chips: { text: string }[] | null) => (chips ?? []).map((c) => Number(c.text));

// Independent reference: the best subset sum not over cap, by plain enumeration of all 2^n subsets.
function brute(w: number[], cap: number): number {
  let best = 0;
  for (let mask = 0; mask < 1 << w.length; mask++) {
    let sum = 0;
    for (let i = 0; i < w.length; i++) if (mask & (1 << i)) sum += w[i];
    if (sum <= cap) best = Math.max(best, sum);
  }
  return best;
}

describe('meetInTheMiddle module', () => {
  it('parses every example', () => {
    expect(m.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of m.examples) expect(errorsOf(m, ex.input)).toEqual([]);
    expect(m.examples[0].input).toBe('6 10\n37 1 9 23 15 4');
  });

  it('accepts CRLF and rejects limit violations on the right line', () => {
    expect(m.parse('2 5 \r\n3 4 \r\n\r\n', {})).toEqual({ ok: true, value: { cap: 5, w: [3, 4] } });
    expect(errorsOf(m, '')[0].line).toBe(0);
    expect(errorsOf(m, '6')[0].line).toBe(1);
    expect(errorsOf(m, '0 5\n')[0].line).toBe(1);
    expect(errorsOf(m, '11 5\n' + Array(11).fill('1').join(' '))[0].line).toBe(1);
    expect(errorsOf(m, '2 0\n1 1')[0].line).toBe(1);
    expect(errorsOf(m, '2 1000\n1 1')[0].line).toBe(1);
    expect(errorsOf(m, '2 5\n1 100')[0].line).toBe(2);
    expect(errorsOf(m, '2 5\n0 1')[0].line).toBe(2);
    expect(errorsOf(m, '2 5\n1')).toEqual([{ line: 2, message: 'Expected 2 weights, found 1.' }]);
    expect(errorsOf(m, '2 5')).toEqual([{ line: 2, message: expect.any(String) }]);
    expect(errorsOf(m, '1 5\n1\n2')).toEqual([{ line: 3, message: 'Expected 2 lines, found 3.' }]);
    expect(m.parse('10 999\n' + Array(10).fill('99').join(' '), {}).ok).toBe(true);
  });

  it('matches the lesson sample: left {37,1,9} reaches 10, answer 10', () => {
    const steps = run('6 10\n37 1 9 23 15 4');
    const f = last(steps);
    expect(f.vars.answer).toBe(10);
    const v = viewOf(f);
    expect(v.left.weights).toEqual([37, 1, 9]);
    expect(v.right.weights).toEqual([23, 15, 4]);
    expect(texts(v.left.sums)).toEqual([0, 37, 1, 38, 9, 46, 10, 47]);
    expect(texts(v.right.sums)).toEqual([0, 4, 15, 19, 23, 27, 38, 42]);
    expect(v.right.sorted).toBe(true);
  });

  it('property: random inputs agree with brute force', () => {
    const rnd = mulberry32(555);
    for (let t = 0; t < 40; t++) {
      const n = 1 + Math.floor(rnd() * 9);
      const w = Array.from({ length: n }, () => 1 + Math.floor(rnd() * 30));
      const cap = 1 + Math.floor(rnd() * 100);
      expect(last(run(`${n} ${cap}\n${w.join(' ')}`)).vars.answer).toBe(brute(w, cap));
    }
  });

  it('doubles the sums at each item, one step per item and half', () => {
    const steps = run('6 10\n37 1 9 23 15 4');
    const builds = steps.filter((s) => lit(s).includes('sums.push_back(sums[i] + x);'));
    expect(builds).toHaveLength(6);
    // the first item of the left half: {0} becomes {0, 37}, the new chip is marked
    const first = viewOf(builds[0]);
    expect(texts(first.left.sums)).toEqual([0, 37]);
    expect(must(first.left.sums).map((c) => c.state)).toEqual(['idle', 'new']);
  });

  it('matches each s against the sorted R: marks fits, overs and the pick, and keeps best', () => {
    const steps = run('6 10\n37 1 9 23 15 4');
    const matches = steps.filter((s) => lit(s).includes('best = max(best, s + *prev(it));'));
    // 37, 38, 46 and 47 are above cap and skipped, so 4 of the 8 sums are matched
    expect(matches.map((s) => s.vars.s)).toEqual([0, 1, 9, 10]);
    const s9 = must(matches.find((s) => s.vars.s === 9));
    const v = viewOf(s9);
    expect(v.target).toBe(1);
    const right = must(v.right.sums);
    expect(right.filter((c) => c.state === 'match').map((c) => c.text)).toEqual(['0']);
    expect(right.filter((c) => c.state === 'fit').map((c) => c.text)).toEqual([]);
    expect(right.filter((c) => c.state === 'over')).toHaveLength(7);
    expect(v.best).toBe(9);
  });

  it('skips an s larger than cap without matching it', () => {
    const steps = run('6 10\n37 1 9 23 15 4');
    const skipped = steps.filter((s) => lit(s).includes('if (s > cap) continue;') && !lit(s).includes('upper_bound'));
    expect(skipped.length).toBeGreaterThan(0);
    expect(must(viewOf(skipped[0]).left.sums).filter((c) => c.state === 'skip')).toHaveLength(1);
  });

  it('lights the statements each step depicts', () => {
    const steps = run('6 10\n37 1 9 23 15 4');
    expect(lit(steps[0])).toContain('cin >> n >> cap;');
    expect(steps.some((s) => lit(s).includes('vector<long long> left(w.begin(), w.begin() + n / 2)'))).toBe(true);
    expect(steps.some((s) => lit(s).includes('sort(R.begin(), R.end());'))).toBe(true);
    expect(steps.some((s) => lit(s).includes('auto it = upper_bound(R.begin(), R.end(), cap - s);'))).toBe(true);
    expect(lit(last(steps))).toContain("cout << best << '\\n';");
  });

  it('handles one item (an empty left half) and stays under MAX_STEPS at the limit', () => {
    expect(last(run('1 5\n3')).vars.answer).toBe(3);
    expect(last(run('1 2\n3')).vars.answer).toBe(0);
    const worst = run('10 999\n' + Array(10).fill('99').join(' '));
    expect(worst.length).toBeLessThan(VISUALIZER.MAX_STEPS);
    expect(worst.length).toBeLessThan(120);
    expect(texts(viewOf(last(worst)).left.sums)).toHaveLength(32);
  });
});
