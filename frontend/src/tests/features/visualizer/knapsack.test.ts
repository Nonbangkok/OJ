import knapsack from '../../../features/visualizer/algorithms/knapsack';
import type { KnapsackInput } from '../../../features/visualizer/algorithms/knapsack';
import { mulberry32 } from '../../../features/visualizer/rng';
import { VISUALIZER } from '../../../config/constants';

const noOpts = {};
const errorsOf = (text: string) => {
  const r = knapsack.parse(text, noOpts);
  return 'errors' in r ? r.errors : [];
};

function bruteBest(input: KnapsackInput, n: number): number {
  let best = 0;
  for (let mask = 0; mask < 1 << n; mask++) {
    let w = 0;
    let v = 0;
    for (let i = 1; i <= n; i++) if (mask & (1 << (i - 1))) { w += input.w[i]; v += input.v[i]; }
    if (w <= input.cap) best = Math.max(best, v);
  }
  return best;
}

describe('knapsack module', () => {
  it('parses every example and includes an item heavier than W', () => {
    expect(knapsack.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of knapsack.examples) expect(errorsOf(ex.input)).toEqual([]);
    const heavy = knapsack.examples.some((ex) => {
      const r = knapsack.parse(ex.input, noOpts);
      return 'value' in r && r.value.w.slice(1).some((w) => w > r.value.cap);
    });
    expect(heavy).toBe(true);
  });

  it('parses a pasted sample with CRLF, trailing spaces and blank lines (1-indexed arrays)', () => {
    const r = knapsack.parse('3 7 \r\n3 4\r\n4 5 \r\n2 3\r\n\r\n', noOpts);
    expect(r).toEqual({ ok: true, value: { cap: 7, w: [0, 3, 4, 2], v: [0, 4, 5, 3] } });
  });

  it('rejects limits with the right line', () => {
    expect(errorsOf('').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('0 5').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf(`9 5\n${Array(9).fill('1 1').join('\n')}`).some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('1 0\n1 1').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('1 21\n1 1').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('2 5\n1 1\n0 3').some((e) => e.line === 3)).toBe(true);
    expect(errorsOf('2 5\n1 1\n21 3').some((e) => e.line === 3)).toBe(true);
    expect(errorsOf('2 5\n1 1\n2 1000').some((e) => e.line === 3)).toBe(true);
    expect(errorsOf('2 5\n1 -1\n2 3').some((e) => e.line === 2)).toBe(true);
    expect(errorsOf('2 5\n1 x\n2 3').some((e) => e.line === 2)).toBe(true);
    expect(errorsOf('2 5\n1 1 1\n2 3').some((e) => e.line === 2)).toBe(true);
    expect(errorsOf('2 5\n1 1')).toEqual([{ line: 3, message: 'Expected 2 item lines, found 1.' }]);
    expect(errorsOf('2 5')).toEqual([{ line: 2, message: 'Expected 2 item lines, found 0.' }]);
    expect(errorsOf('1 5\n1 1\n2 2\n3 3')).toEqual([{ line: 3, message: 'Expected 1 item lines, found 3.' }]);
    expect(knapsack.parse('8 20\n' + Array(8).fill('20 999').join('\n'), noOpts).ok).toBe(true);
  });

  it('matches the lesson sample: 9 with items 1 2', () => {
    const r = knapsack.parse('3 7\n3 4\n4 5\n2 3', noOpts);
    if (!('value' in r)) throw new Error('parse failed');
    const steps = knapsack.trace(r.value);
    const last = steps[steps.length - 1];
    expect(last.view.cells[3][7]).toBe(9);
    expect(last.view.chosenRows).toEqual([1, 2]);
    expect(last.view.rowLabels).toEqual(['0', '1 (w=3, v=4)', '2 (w=4, v=5)', '3 (w=2, v=3)']);
    expect(last.view.colLabels).toHaveLength(8);
    expect(steps[0].view.cells[1][0]).toBeNull();
    expect(steps[0].view.cells[0]).toEqual(Array(8).fill(0));
  });

  it('best value equals brute force and chosenRows achieve it, on random inputs', () => {
    const rnd = mulberry32(3);
    for (let t = 0; t < 200; t++) {
      const n = 1 + Math.floor(rnd() * 8);
      const cap = 1 + Math.floor(rnd() * 20);
      const w = [0];
      const v = [0];
      for (let i = 0; i < n; i++) {
        w.push(1 + Math.floor(rnd() * 20));
        v.push(Math.floor(rnd() * 1000));
      }
      const input = { cap, w, v };
      const steps = knapsack.trace(input);
      const best = bruteBest(input, n);
      const last = steps[steps.length - 1];
      expect(last.view.cells[n][cap]).toBe(best);
      const picked = last.view.chosenRows;
      expect(picked.reduce((s, i) => s + w[i], 0)).toBeLessThanOrEqual(cap);
      expect(picked.reduce((s, i) => s + v[i], 0)).toBe(best);
      expect(new Set(picked).size).toBe(picked.length);
      expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);

      const codeLines = knapsack.code.split('\n');
      for (const s of steps) {
        expect(s.line.length).toBeGreaterThan(0);
        for (const l of s.line) {
          expect(l).toBeGreaterThanOrEqual(1);
          expect(l).toBeLessThanOrEqual(codeLines.length);
        }
        const text = s.line.map((l) => codeLines[l - 1]).join('\n');
        const cur = s.view.current;
        if (text.includes('dp[i][c] = dp[i - 1][c];')) {
          // fill step: reads include the take cell only when the item fits
          const [i, c] = cur as [number, number];
          const fits = w[i] <= c;
          expect(text).toContain('if (w[i] <= c)');
          expect(new Set(s.line).size).toBe(s.line.length);
          expect(s.view.reads).toEqual(fits ? [[i - 1, c], [i - 1, c - w[i]]] : [[i - 1, c]]);
          const expected = fits
            ? Math.max(s.view.cells[i - 1][c] as number, (s.view.cells[i - 1][c - w[i]] as number) + v[i])
            : (s.view.cells[i - 1][c] as number);
          expect(s.view.cells[i][c]).toBe(expected);
        } else if (text.includes('chosen.push_back(i)')) {
          const [i, c] = cur as [number, number];
          expect(s.view.cells[i][c]).not.toBe(s.view.cells[i - 1][c]);
          expect(s.view.chosenRows).toContain(i);
        } else if (text.includes('dp[i][c] != dp[i - 1][c]')) {
          const [i, c] = cur as [number, number];
          expect(s.view.cells[i][c]).toBe(s.view.cells[i - 1][c]);
          expect(s.view.chosenRows).not.toContain(i);
        } else if (text.includes('cout << dp[n][cap]')) {
          expect(s.view.current).toBeNull();
        } else {
          expect(text).toContain('dp(n + 1');
        }
      }
    }
  });

  it('keeps n=8, W=20 under MAX_STEPS', () => {
    const w = [0, ...Array(8).fill(1)];
    const v = [0, ...Array(8).fill(999)];
    const steps = knapsack.trace({ cap: 20, w, v });
    expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
    expect(steps.length).toBeGreaterThanOrEqual(8 * 21);
  });
});
