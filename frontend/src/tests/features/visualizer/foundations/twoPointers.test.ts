import twoPointers, { type TwoPointersInput } from '../../../../features/visualizer/algorithms/foundations/twoPointers';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';

const errorsOf = (text: string) => {
  const r = twoPointers.parse(text, {});
  return 'errors' in r ? r.errors : [];
};
const valueOf = (text: string): TwoPointersInput => {
  const r = twoPointers.parse(text, {});
  if (!('value' in r)) throw new Error('parse failed');
  return r.value;
};
const codeLines = twoPointers.code.split('\n');
const litText = (line: number[]) => line.map((l) => codeLines[l - 1]).join('\n');

/** An independent O(n^2) oracle: does any pair i < j sum to x? */
const hasPair = (a: number[], x: number) => a.some((v, i) => a.slice(i + 1).some((w) => v + w === x));

describe('two pointers (pair sum) module', () => {
  it('parses every example', () => {
    expect(twoPointers.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of twoPointers.examples) expect(errorsOf(ex.input)).toEqual([]);
  });

  it('parses a CRLF paste with trailing spaces and blank lines', () => {
    expect(valueOf('6 10 \r\n1 3 4 6 8 11  \r\n\r\n')).toEqual({ a: [1, 3, 4, 6, 8, 11], x: 10 });
  });

  it('rejects limits on the line they come from', () => {
    expect(errorsOf('')[0].line).toBe(1);
    expect(errorsOf('3')[0].line).toBe(1);
    expect(errorsOf('3 5')[0].line).toBe(2);
    expect(errorsOf('3 5\n1 2')[0].line).toBe(2); // n says 3, the row has 2
    expect(errorsOf('13 5\n' + Array.from({ length: 13 }, (_, i) => i).join(' '))[0].line).toBe(1);
    expect(errorsOf('0 5\n')[0].line).toBe(1);
    expect(errorsOf('2 5000\n1 2')[0].line).toBe(1);
    expect(errorsOf('2 5\n1 1000')[0].line).toBe(2);
    expect(errorsOf('2 5\n-10 1')[0].line).toBe(2);
    expect(errorsOf('2 5\n1 x')[0].line).toBe(2);
    expect(errorsOf('2 5\n1 2\n3')[0].line).toBe(3);
  });

  it('offers a sort fix for an unsorted row', () => {
    const r = twoPointers.parse('3 5\n4 1 3', {});
    expect('errors' in r).toBe(true);
    if ('errors' in r) {
      expect(r.errors[0].line).toBe(2);
      expect(r.fix?.label).toBe('Sort it for me');
      expect(r.fix?.text).toBe('3 5\n1 3 4');
      expect(twoPointers.parse(r.fix?.text ?? '', {}).ok).toBe(true);
    }
  });

  it('agrees with an O(n^2) oracle on random sorted arrays', () => {
    const rnd = mulberry32(7);
    for (let c = 0; c < 400; c++) {
      const n = 1 + Math.floor(rnd() * 12);
      const a = Array.from({ length: n }, () => Math.floor(rnd() * 21) - 9).sort((p, q) => p - q);
      const x = Math.floor(rnd() * 41) - 10;
      const steps = twoPointers.trace({ a, x });
      const last = steps[steps.length - 1];
      expect(last.view.result.length === 2).toBe(hasPair(a, x));
      if (last.view.result.length === 2) {
        const [l, r] = last.view.result;
        expect(l).toBeLessThan(r);
        expect(a[l] + a[r]).toBe(x);
      }
      expect(steps.length).toBeLessThanOrEqual(3 * n + 5);
    }
  });

  it('lights the statement each step depicts', () => {
    const steps = twoPointers.trace({ a: [1, 3, 4, 6, 8, 11], x: 10 });
    const by = (needle: string) => steps.filter((s) => litText(s.line).includes(needle));
    expect(by('int l = 0, r = n - 1;').length).toBe(1);
    expect(by('long long sum = a[l] + a[r];').length).toBeGreaterThan(0);
    expect(by('if (sum < x) l++;').some((s) => s.narration.includes('l++'))).toBe(true);
    expect(by('else r--;').some((s) => s.narration.includes('r--'))).toBe(true);
    expect(by('found = true;').length).toBe(1);
    expect(by('if (found) cout').length).toBe(1);
    for (const s of steps) {
      expect(s.line.length).toBeGreaterThan(0);
      for (const l of s.line) expect(l >= 1 && l <= codeLines.length).toBe(true);
    }
  });

  it('follows the lesson trace: 12, 9, 11, 9, 10', () => {
    const steps = twoPointers.trace({ a: [1, 3, 4, 6, 8, 11], x: 10 });
    const sums = steps.filter((s) => litText(s.line).includes('long long sum = a[l] + a[r];')).map((s) => s.vars.sum);
    expect(sums).toEqual([12, 9, 11, 9, 10]);
    expect(steps[steps.length - 1].view.result).toEqual([2, 3]);
  });

  it('shows the not found ending when no pair exists', () => {
    const steps = twoPointers.trace({ a: [1, 2, 3], x: 100 });
    const last = steps[steps.length - 1];
    expect(last.view.result).toEqual([]);
    expect(litText(last.line)).toContain('NO');
  });

  it('stays far below MAX_STEPS at the limits', () => {
    const a = Array.from({ length: 12 }, (_, i) => i);
    expect(twoPointers.trace({ a, x: 1000 }).length).toBeLessThan(VISUALIZER.MAX_STEPS);
  });
});
