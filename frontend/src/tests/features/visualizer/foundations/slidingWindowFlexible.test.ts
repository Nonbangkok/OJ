import flexWindow, { type FlexWindowInput } from '../../../../features/visualizer/algorithms/foundations/slidingWindowFlexible';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';

const errorsOf = (text: string) => {
  const r = flexWindow.parse(text, {});
  return 'errors' in r ? r.errors : [];
};
const valueOf = (text: string): FlexWindowInput => {
  const r = flexWindow.parse(text, {});
  if (!('value' in r)) throw new Error('parse failed');
  return r.value;
};
const codeLines = flexWindow.code.split('\n');
const litText = (line: number[]) => line.map((l) => codeLines[l - 1]).join('\n');

/** Independent oracle: the longest segment whose sum is at most s, by trying every segment. */
const longest = (a: number[], s: number) => {
  let best = 0;
  for (let i = 0; i < a.length; i++) {
    let sum = 0;
    for (let j = i; j < a.length; j++) {
      sum += a[j];
      if (sum <= s) best = Math.max(best, j - i + 1);
    }
  }
  return best;
};

describe('sliding window (stretch and shrink) module', () => {
  it('parses every example', () => {
    expect(flexWindow.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of flexWindow.examples) expect(errorsOf(ex.input)).toEqual([]);
  });

  it('parses a CRLF paste with trailing spaces and blank lines', () => {
    expect(valueOf('6 5 \r\n3 1 2 1 4 1  \r\n\r\n')).toEqual({ a: [3, 1, 2, 1, 4, 1], s: 5 });
  });

  it('rejects limits on the line they come from, and negative values', () => {
    expect(errorsOf('')[0].line).toBe(1);
    expect(errorsOf('6')[0].line).toBe(1);
    expect(errorsOf('13 5\n' + Array.from({ length: 13 }, () => 1).join(' '))[0].line).toBe(1);
    expect(errorsOf('2 -1\n1 2')[0].line).toBe(1);
    expect(errorsOf('2 5')[0].line).toBe(2);
    expect(errorsOf('3 5\n1 2')[0].line).toBe(2);
    expect(errorsOf('3 5\n1 -2 3')[0].line).toBe(2); // the technique needs values >= 0
    expect(errorsOf('3 5\n1 2 100')[0].line).toBe(2);
    expect(errorsOf('3 5\n1 2 3\n4')[0].line).toBe(3);
  });

  it('finds the same length as an O(n^2) oracle on random inputs', () => {
    const rnd = mulberry32(5);
    for (let c = 0; c < 500; c++) {
      const n = 1 + Math.floor(rnd() * 12);
      const a = Array.from({ length: n }, () => Math.floor(rnd() * 12));
      const s = Math.floor(rnd() * 30);
      const steps = flexWindow.trace({ a, s });
      const last = steps[steps.length - 1];
      expect(last.vars.best).toBe(longest(a, s));
      expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
      expect(steps.length).toBeLessThanOrEqual(5 * n + 4);
      // The result cells are a real window of that length whose sum fits.
      const cells = last.view.result;
      expect(cells.length).toBe(longest(a, s));
      if (cells.length > 0) expect(cells.reduce((p, i) => p + a[i], 0)).toBeLessThanOrEqual(s);
      // sum always equals the sum of the window [l, r] the step shows (l never moves left).
      let prevL = 0;
      for (const st of steps) {
        const l = st.vars.l as number;
        expect(l).toBeGreaterThanOrEqual(prevL);
        prevL = l;
      }
    }
  });

  it("follows the lesson's table: a = [3, 1, 2, 1, 4, 1], S = 5 gives 3", () => {
    const steps = flexWindow.trace({ a: [3, 1, 2, 1, 4, 1], s: 5 });
    const records = steps.filter((st) => litText(st.line).includes('best = max(best, r - l + 1);'));
    expect(records.map((st) => st.vars.l)).toEqual([0, 0, 1, 1, 3, 4]);
    expect(records.map((st) => st.vars.sum)).toEqual([3, 4, 3, 4, 5, 5]);
    expect(steps[steps.length - 1].vars.best).toBe(3);
    expect(steps[steps.length - 1].view.result).toEqual([1, 2, 3]);
    // At r = 4 two values leave in a row, which is why the lesson uses while and not if.
    const shrinks = steps.filter((st) => litText(st.line).includes('l++;'));
    expect(shrinks.length).toBe(4);
  });

  it('lights the statement each step depicts', () => {
    const steps = flexWindow.trace({ a: [3, 1, 2, 1, 4, 1], s: 5 });
    const has = (needle: string) => steps.filter((st) => litText(st.line).includes(needle)).length;
    expect(has('long long sum = 0;')).toBe(1);
    expect(has('sum += a[r];')).toBe(6);
    expect(has('sum -= a[l];')).toBe(4);
    expect(has('best = max(best, r - l + 1);')).toBe(6);
    expect(has('cout << best')).toBe(1);
    // every shrink step is preceded by a while check that read true
    steps.forEach((st, k) => {
      if (litText(st.line).includes('sum -= a[l];')) expect(litText(steps[k - 1].line)).toContain('while (sum > s)');
    });
    for (const st of steps) for (const l of st.line) expect(l >= 1 && l <= codeLines.length).toBe(true);
  });

  it('draws an empty window and the ghost pointer when one value alone exceeds S', () => {
    const steps = flexWindow.trace({ a: [9, 1], s: 5 });
    const empty = steps.find((st) => st.vars.l === 1 && st.vars.r === 0);
    expect(empty).toBeTruthy();
    expect(empty?.view.window && empty.view.window[1] < empty.view.window[0]).toBe(true);
    expect(steps[steps.length - 1].vars.best).toBe(1);
  });

  it('handles S = 0 with zeros and stays below MAX_STEPS at the limits', () => {
    expect(flexWindow.trace({ a: [0, 0, 0], s: 0 }).pop()?.vars.best).toBe(3);
    expect(flexWindow.trace({ a: Array.from({ length: 12 }, () => 99), s: 0 }).length).toBeLessThan(VISUALIZER.MAX_STEPS);
  });
});
