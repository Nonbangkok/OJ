import slowFast, { type SlowFastInput } from '../../../../features/visualizer/algorithms/foundations/twoPointersDistance';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';

const errorsOf = (text: string) => {
  const r = slowFast.parse(text, {});
  return 'errors' in r ? r.errors : [];
};
const valueOf = (text: string): SlowFastInput => {
  const r = slowFast.parse(text, {});
  if (!('value' in r)) throw new Error('parse failed');
  return r.value;
};
const codeLines = slowFast.code.split('\n');
const litText = (line: number[]) => line.map((l) => codeLines[l - 1]).join('\n');

/** Independent O(n^2) oracle: pairs i < j with a[j] - a[i] <= d. */
const countPairs = (a: number[], d: number) => a.reduce((acc, v, i) => acc + a.slice(i + 1).filter((w) => w - v <= d).length, 0);

describe('two pointers (slow/fast, pairs within D) module', () => {
  it('parses every example', () => {
    expect(slowFast.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of slowFast.examples) expect(errorsOf(ex.input)).toEqual([]);
  });

  it('parses a CRLF paste with trailing spaces and blank lines', () => {
    expect(valueOf('5 3 \r\n1 2 4 7 8 \r\n\r\n')).toEqual({ a: [1, 2, 4, 7, 8], d: 3 });
  });

  it('rejects limits on the line they come from', () => {
    expect(errorsOf('')[0].line).toBe(1);
    expect(errorsOf('5')[0].line).toBe(1);
    expect(errorsOf('13 3\n' + Array.from({ length: 13 }, (_, i) => i).join(' '))[0].line).toBe(1);
    expect(errorsOf('2 -1\n1 2')[0].line).toBe(1);
    expect(errorsOf('2 3')[0].line).toBe(2);
    expect(errorsOf('3 3\n1 2')[0].line).toBe(2);
    expect(errorsOf('2 3\n1 100')[0].line).toBe(2);
    expect(errorsOf('2 3\n1 2\n5')[0].line).toBe(3);
  });

  it('offers a sort fix for an unsorted row', () => {
    const r = slowFast.parse('3 3\n9 1 4', {});
    expect('errors' in r && r.fix?.text).toBe('3 3\n1 4 9');
  });

  it('counts the same pairs as an O(n^2) oracle on random sorted arrays', () => {
    const rnd = mulberry32(11);
    for (let c = 0; c < 400; c++) {
      const n = 1 + Math.floor(rnd() * 12);
      const a = Array.from({ length: n }, () => Math.floor(rnd() * 40)).sort((p, q) => p - q);
      const d = Math.floor(rnd() * 20);
      const steps = slowFast.trace({ a, d });
      const last = steps[steps.length - 1];
      expect(last.vars.pairs).toBe(countPairs(a, d));
      expect(last.view.total).toBe(countPairs(a, d));
      expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
      expect(steps.length).toBeLessThanOrEqual(4 * n + 4);
    }
  });

  it("reproduces the lesson's table: a = [1, 2, 4, 7, 8], D = 3 gives 5 pairs", () => {
    const steps = slowFast.trace({ a: [1, 2, 4, 7, 8], d: 3 });
    const adds = steps.filter((s) => litText(s.line).includes('pairs += j - i;'));
    expect(adds.map((s) => s.vars.i)).toEqual([0, 0, 0, 2, 3]);
    expect(adds.map((s) => s.vars.pairs)).toEqual([0, 1, 3, 4, 5]);
  });

  it('lights the statement each step depicts', () => {
    const steps = slowFast.trace({ a: [1, 2, 4, 7, 8], d: 3 });
    const kinds = {
      for: steps.filter((s) => litText(s.line).includes('for (int j = 0; j < n; j++)')),
      whileShift: steps.filter((s) => litText(s.line).includes('while (a[j] - a[i] > d) i++;') && s.narration.includes('i++')),
      whileStop: steps.filter((s) => litText(s.line).includes('while (a[j] - a[i] > d) i++;') && s.narration.includes('หยุด')),
      add: steps.filter((s) => litText(s.line).includes('pairs += j - i;')),
      out: steps.filter((s) => litText(s.line).includes('cout << pairs')),
    };
    expect(kinds.for.length).toBeGreaterThanOrEqual(5);
    expect(kinds.whileShift.length).toBe(3);
    expect(kinds.whileStop.length).toBe(5);
    expect(kinds.add.length).toBe(5);
    expect(kinds.out.length).toBe(1);
    for (const s of steps) for (const l of s.line) expect(l >= 1 && l <= codeLines.length).toBe(true);
  });

  it('keeps i from ever moving left (the amortised argument)', () => {
    const steps = slowFast.trace({ a: [0, 1, 1, 5, 6, 9, 9, 20], d: 4 });
    let prev = 0;
    for (const s of steps) {
      const i = s.vars.i as number;
      expect(i).toBeGreaterThanOrEqual(prev);
      prev = i;
    }
  });

  it('stays below MAX_STEPS at the limits', () => {
    const a = Array.from({ length: 12 }, (_, i) => i * 9);
    expect(slowFast.trace({ a, d: 0 }).length).toBeLessThan(VISUALIZER.MAX_STEPS);
  });
});
