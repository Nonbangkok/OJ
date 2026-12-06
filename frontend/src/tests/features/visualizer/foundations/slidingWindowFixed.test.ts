import fixedWindow, { type FixedWindowInput } from '../../../../features/visualizer/algorithms/foundations/slidingWindowFixed';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';

const errorsOf = (text: string) => {
  const r = fixedWindow.parse(text, {});
  return 'errors' in r ? r.errors : [];
};
const valueOf = (text: string): FixedWindowInput => {
  const r = fixedWindow.parse(text, {});
  if (!('value' in r)) throw new Error('parse failed');
  return r.value;
};
const codeLines = fixedWindow.code.split('\n');
const litText = (line: number[]) => line.map((l) => codeLines[l - 1]).join('\n');

/** Independent oracle: sum every window from scratch. */
const goodWindows = (a: number[], k: number, x: number) => {
  let good = 0;
  for (let s = 0; s + k <= a.length; s++) if (a.slice(s, s + k).reduce((p, q) => p + q, 0) >= x) good++;
  return good;
};

describe('sliding window (fixed length) module', () => {
  it('parses every example', () => {
    expect(fixedWindow.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of fixedWindow.examples) expect(errorsOf(ex.input)).toEqual([]);
  });

  it('parses a CRLF paste with trailing spaces and blank lines', () => {
    expect(valueOf('6 3 7 \r\n2 1 5 1 3 2  \r\n\r\n')).toEqual({ a: [2, 1, 5, 1, 3, 2], k: 3, x: 7 });
  });

  it('rejects limits on the line they come from', () => {
    expect(errorsOf('')[0].line).toBe(1);
    expect(errorsOf('6 3')[0].line).toBe(1);
    expect(errorsOf('13 3 5\n' + Array.from({ length: 13 }, (_, i) => i).join(' '))[0].line).toBe(1);
    expect(errorsOf('3 0 5\n1 2 3')[0].line).toBe(1);
    expect(errorsOf('3 4 5\n1 2 3')[0].line).toBe(1); // k > n
    expect(errorsOf('3 2 5000\n1 2 3')[0].line).toBe(1);
    expect(errorsOf('3 2 5')[0].line).toBe(2);
    expect(errorsOf('3 2 5\n1 2')[0].line).toBe(2);
    expect(errorsOf('3 2 5\n1 2 200')[0].line).toBe(2);
    expect(errorsOf('3 2 5\n1 2 3\n4')[0].line).toBe(3);
  });

  it('counts the same windows as a from-scratch oracle on random inputs', () => {
    const rnd = mulberry32(21);
    for (let c = 0; c < 400; c++) {
      const n = 1 + Math.floor(rnd() * 12);
      const k = 1 + Math.floor(rnd() * n);
      const a = Array.from({ length: n }, () => Math.floor(rnd() * 20) - 3);
      const x = Math.floor(rnd() * 40) - 5;
      const steps = fixedWindow.trace({ a, k, x });
      expect(steps[steps.length - 1].vars.good).toBe(goodWindows(a, k, x));
      expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
      expect(steps.length).toBeLessThanOrEqual(1 + k + 1 + 3 * (n - k) + 2);
      // The running sum is always the sum of the window it shows.
      for (const s of steps) {
        const w = s.view.window;
        if (s.vars.sum !== null && w && w[1] >= w[0] && !litText(s.line).includes('sum -= a[i - k];')) {
          expect(s.vars.sum).toBe(a.slice(w[0], w[1] + 1).reduce((p, q) => p + q, 0));
        }
      }
    }
  });

  it("follows the lesson's table: 8, 7, 9, 6 and 3 good windows", () => {
    const steps = fixedWindow.trace({ a: [2, 1, 5, 1, 3, 2], k: 3, x: 7 });
    const sums = steps.filter((s) => litText(s.line).includes('if (sum >= x) good++;')).map((s) => s.vars.sum);
    expect(sums).toEqual([7, 9, 6]);
    expect(steps[steps.length - 1].vars.good).toBe(3);
  });

  it('lights the statement each step depicts', () => {
    const steps = fixedWindow.trace({ a: [2, 1, 5, 1, 3, 2], k: 3, x: 7 });
    const has = (needle: string) => steps.filter((s) => litText(s.line).includes(needle)).length;
    expect(has('long long sum = 0;')).toBe(1);
    expect(has('for (int i = 0; i < k; i++) sum += a[i];')).toBe(3);
    expect(has('int good = (sum >= x);')).toBe(1);
    expect(has('sum += a[i];        // ตัวใหม่เข้าทางขวา')).toBe(3);
    expect(has('sum -= a[i - k];')).toBe(3);
    expect(has('if (sum >= x) good++;')).toBe(3);
    expect(has("cout << good")).toBe(1);
    for (const s of steps) for (const l of s.line) expect(l >= 1 && l <= codeLines.length).toBe(true);
  });

  it('shows the window one cell too long between the add and the remove', () => {
    const steps = fixedWindow.trace({ a: [2, 1, 5, 1, 3, 2], k: 3, x: 7 });
    const add = steps.find((s) => litText(s.line).includes('sum += a[i];        // ตัวใหม่'));
    const rem = steps.find((s) => litText(s.line).includes('sum -= a[i - k];'));
    expect(add?.view.window).toEqual([0, 3]);
    expect(rem?.view.window).toEqual([1, 3]);
  });

  it('handles k = n (no slide) and k = 1', () => {
    expect(fixedWindow.trace({ a: [4, 5], k: 2, x: 9 }).pop()?.vars.good).toBe(1);
    expect(fixedWindow.trace({ a: [4, 5, 1], k: 1, x: 4 }).pop()?.vars.good).toBe(2);
  });
});
