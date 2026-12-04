import maxSub from '../../../../features/visualizer/algorithms/dp-search/maxSubarrayDc';
import type { CallTreeView } from '../../../../features/visualizer/renderers/dp-search/CallTreeRenderer';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';
import { errorsOf, last, litText, must, parsed } from './helpers';

const m = maxSub;
const run = (text: string) => m.trace(parsed(m, text));
const lit = (s: Parameters<typeof litText>[1]) => litText(m, s);
const viewOf = (s: { view: unknown }) => s.view as CallTreeView;

// Independent reference: the best non-empty subarray sum by checking every (i, j).
function brute(a: number[]): number {
  let best = -Infinity;
  for (let i = 0; i < a.length; i++) {
    let sum = 0;
    for (let j = i; j < a.length; j++) {
      sum += a[j];
      best = Math.max(best, sum);
    }
  }
  return best;
}

describe('maxSubarrayDc module', () => {
  it('parses every example', () => {
    expect(m.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of m.examples) expect(errorsOf(m, ex.input)).toEqual([]);
    expect(m.examples[0].input).toBe('8\n-2 1 -3 4 -1 2 1 -5');
  });

  it('accepts CRLF and rejects limit violations on the right line', () => {
    expect(m.parse('3\r\n-1 2 -3 \r\n\r\n', {})).toEqual({ ok: true, value: { a: [-1, 2, -3] } });
    expect(errorsOf(m, '')[0].line).toBe(0);
    expect(errorsOf(m, '0\n')[0].line).toBe(1);
    expect(errorsOf(m, '13\n' + Array(13).fill('1').join(' '))[0].line).toBe(1);
    expect(errorsOf(m, '2\n1 100')[0].line).toBe(2);
    expect(errorsOf(m, '2\n1 -100')[0].line).toBe(2);
    expect(errorsOf(m, '2\n1')).toEqual([{ line: 2, message: 'Expected 2 values, found 1.' }]);
    expect(m.parse('12\n' + Array(12).fill('-99').join(' '), {}).ok).toBe(true);
  });

  it('matches the lesson walk-through: left 4, right 3, suffix 4, prefix 2, crossing 6, answer 6', () => {
    const steps = run('8\n-2 1 -3 4 -1 2 1 -5');
    expect(last(steps).vars.answer).toBe(6);
    // The root is the first node; its two children's values and its crossing parts, as the lesson lists them.
    const root = must(steps.find((s) => lit(s).includes('return max(answer, leftBest + rightBest);') && s.vars.l === 0 && s.vars.r === 8));
    expect(root.vars).toMatchObject({ m: 4, answer: 4, leftBest: 4, rightBest: 2 });
    const afterKids = must(steps.find((s) => lit(s).includes('long long answer = max(best(l, m), best(m, r));') && s.vars.l === 0 && s.vars.r === 8));
    expect(afterKids.vars).toMatchObject({ 'best(l, m)': 4, 'best(m, r)': 3, answer: 4 });
    // the running suffix sums of the left scan: 4, 1, 2, 0
    const leftScan = steps.filter((s) => lit(s).includes('sum += a[i];') && s.vars.l === 0 && s.vars.r === 8);
    expect(leftScan.map((s) => s.vars.sum)).toEqual([4, 1, 2, 0]);
    const rightScan = steps.filter((s) => lit(s).includes('sum += a[j];') && s.vars.l === 0 && s.vars.r === 8);
    expect(rightScan.map((s) => s.vars.sum)).toEqual([-1, 1, 2, -3]);
  });

  it('property: random arrays (negatives allowed) agree with brute force', () => {
    const rnd = mulberry32(1234);
    for (let t = 0; t < 50; t++) {
      const n = 1 + Math.floor(rnd() * 12);
      const a = Array.from({ length: n }, () => Math.floor(rnd() * 40) - 25);
      expect(last(run(`${n}\n${a.join(' ')}`)).vars.answer).toBe(brute(a));
    }
  });

  it('draws 2n - 1 range nodes, parents before children, every one finished at the end', () => {
    for (const n of [1, 2, 5, 8, 12]) {
      const steps = run(`${n}\n${Array.from({ length: n }, (_, i) => i - 3).join(' ')}`);
      const nodes = viewOf(last(steps)).nodes;
      expect(nodes).toHaveLength(2 * n - 1);
      expect(nodes.every((x) => x.state === 'done')).toBe(true);
      nodes.forEach((x) => expect(x.parent === null || x.parent < x.id).toBe(true));
      expect(nodes[0].label).toBe(`[0,${n})`);
    }
  });

  it('keeps the node list stable and hides nodes until they are called', () => {
    const steps = run('8\n-2 1 -3 4 -1 2 1 -5');
    const ids = (s: (typeof steps)[number]) => viewOf(s).nodes.map((x) => `${x.id}:${x.parent}:${x.label}`);
    for (const s of steps) expect(ids(s)).toEqual(ids(steps[0]));
    expect(viewOf(steps[1]).nodes.filter((x) => x.state !== 'hidden')).toHaveLength(1);
  });

  it('marks the suffix and prefix scanned so far on the array strip, with the divider at m', () => {
    const steps = run('8\n-2 1 -3 4 -1 2 1 -5');
    const second = must(steps.filter((s) => lit(s).includes('sum += a[i];') && s.vars.l === 0 && s.vars.r === 8)[1]);
    const strip = must(viewOf(second).strip);
    expect(strip.dividerBefore).toBe(4);
    expect(strip.cells.map((c) => c.state)).toEqual(['range', 'range', 'left', 'left', 'range', 'range', 'range', 'range']);
    const ret = must(steps.find((s) => lit(s).includes('return max(answer, leftBest + rightBest);') && s.vars.l === 0 && s.vars.r === 8));
    // the crossing segment is a[3..6] = 4 -1 2 1
    expect(must(viewOf(ret).strip).cells.map((c) => c.state)).toEqual(['range', 'range', 'range', 'left', 'right', 'right', 'right', 'range']);
  });

  it('lights the statement each step depicts', () => {
    const steps = run('8\n-2 1 -3 4 -1 2 1 -5');
    expect(lit(steps[0])).toContain('cin >> n;');
    const leaf = must(steps.find((s) => s.narration.includes('base case')));
    expect(lit(leaf)).toContain('if (r - l == 1) return a[l];');
    const split = must(steps.find((s) => lit(s).includes('int m = (l + r) / 2;')));
    expect(lit(split)).toContain('if (r - l == 1) return a[l];');
    expect(steps.some((s) => lit(s).includes('long long sum = 0, leftBest = LLONG_MIN;'))).toBe(true);
    expect(steps.some((s) => lit(s).includes('long long rightBest = LLONG_MIN;'))).toBe(true);
    expect(steps.some((s) => lit(s).includes('leftBest = max(leftBest, sum);'))).toBe(true);
    expect(steps.some((s) => lit(s).includes('rightBest = max(rightBest, sum);'))).toBe(true);
    expect(lit(last(steps))).toContain("cout << best(0, n) << '\\n';");
  });

  it('a single element is just the base case', () => {
    const steps = run('1\n-7');
    expect(last(steps).vars.answer).toBe(-7);
    expect(steps.some((s) => lit(s).includes('int m = (l + r) / 2;'))).toBe(false);
  });

  it('stays under MAX_STEPS at the limit', () => {
    const worst = run('12\n' + Array(12).fill('5').join(' '));
    expect(worst.length).toBeLessThan(VISUALIZER.MAX_STEPS);
    expect(worst.length).toBeLessThan(160);
  });
});
