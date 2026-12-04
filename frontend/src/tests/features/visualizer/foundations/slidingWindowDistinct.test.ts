import distinct, { type DistinctInput } from '../../../../features/visualizer/algorithms/foundations/slidingWindowDistinct';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';

const errorsOf = (text: string) => {
  const r = distinct.parse(text, {});
  return 'errors' in r ? r.errors : [];
};
const valueOf = (text: string): DistinctInput => {
  const r = distinct.parse(text, {});
  if (!('value' in r)) throw new Error('parse failed');
  return r.value;
};
const codeLines = distinct.code.split('\n');
const litText = (line: number[]) => line.map((l) => codeLines[l - 1]).join('\n');

/** Independent oracle: a Set over every window of length k. */
const windows = (a: number[], k: number) => {
  const out: number[] = [];
  for (let s = 0; s + k <= a.length; s++) out.push(new Set(a.slice(s, s + k)).size);
  return out;
};

describe('sliding window (distinct values) module', () => {
  it('parses every example', () => {
    expect(distinct.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of distinct.examples) expect(errorsOf(ex.input)).toEqual([]);
  });

  it('parses a CRLF paste with trailing spaces and blank lines', () => {
    expect(valueOf('7 4 \r\n1 2 1 3 4 2 3  \r\n\r\n')).toEqual({ a: [1, 2, 1, 3, 4, 2, 3], k: 4 });
  });

  it('rejects limits on the line they come from', () => {
    expect(errorsOf('')[0].line).toBe(1);
    expect(errorsOf('5')[0].line).toBe(1);
    expect(errorsOf('13 2\n' + Array.from({ length: 13 }, (_, i) => i).join(' '))[0].line).toBe(1);
    expect(errorsOf('3 0\n1 2 3')[0].line).toBe(1);
    expect(errorsOf('3 4\n1 2 3')[0].line).toBe(1);
    expect(errorsOf('3 2')[0].line).toBe(2);
    expect(errorsOf('3 2\n1 2')[0].line).toBe(2);
    expect(errorsOf('3 2\n1 2 100')[0].line).toBe(2);
    expect(errorsOf('3 2\n1 2 3\n4')[0].line).toBe(3);
  });

  it('prints the same counts as a Set oracle on random inputs, and cnt matches the window', () => {
    const rnd = mulberry32(29);
    for (let c = 0; c < 400; c++) {
      const n = 1 + Math.floor(rnd() * 12);
      const k = 1 + Math.floor(rnd() * n);
      const a = Array.from({ length: n }, () => Math.floor(rnd() * 8) * (rnd() < 0.3 ? 11 : 1));
      const steps = distinct.trace({ a, k });
      const last = steps[steps.length - 1];
      expect(last.view.printed).toEqual(windows(a, k));
      expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
      expect(steps.length).toBeLessThanOrEqual(3 * n + 6);
      const ranks = [...new Set(a)].sort((p, q) => p - q);
      for (const s of steps) {
        if (s.view.counts.length === 0) continue;
        expect(s.view.counts.filter((x) => x > 0).length).toBe(s.vars.distinct ?? 0);
        expect(s.view.counts.length).toBe(ranks.length);
      }
    }
  });

  it("follows the lesson's example: a = [1 2 1 3 4 2 3], K = 4 prints 3 4 4 3", () => {
    const steps = distinct.trace({ a: [1, 2, 1, 3, 4, 2, 3], k: 4 });
    expect(steps[steps.length - 1].view.printed).toEqual([3, 4, 4, 3]);
  });

  it('compresses in two steps: sort + unique + erase, then lower_bound replaces each value by its rank', () => {
    const steps = distinct.trace({ a: [50, 7, 50, 99], k: 2 });
    expect(litText(steps[0].line)).toContain('sort(vals.begin(), vals.end());');
    expect(litText(steps[0].line)).toContain('vals.erase(unique(vals.begin(), vals.end()), vals.end());');
    expect(steps[0].view.values).toEqual([50, 7, 50, 99]);
    expect(litText(steps[1].line)).toContain('lower_bound');
    expect(steps[1].view.values).toEqual([1, 0, 1, 2]);
  });

  it('lights the statement each step depicts', () => {
    const steps = distinct.trace({ a: [1, 2, 1, 3, 4, 2, 3], k: 4 });
    const has = (needle: string) => steps.filter((s) => litText(s.line).includes(needle)).length;
    expect(has('vector<int> cnt(vals.size(), 0);')).toBe(1);
    expect(has('add(a[i]);')).toBe(7);
    expect(has('if (i >= k) remove(a[i - k]);')).toBe(3);
    expect(has('if (i >= k - 1) cout << distinct')).toBe(4);
    // the add step lights the lambda body that does the work
    const add = steps.find((s) => litText(s.line).includes('add(a[i]);'));
    expect(litText(add?.line ?? [])).toContain('auto add = [&](int v)');
    for (const s of steps) for (const l of s.line) expect(l >= 1 && l <= codeLines.length).toBe(true);
  });

  it('says whether distinct moved on add and on remove', () => {
    const steps = distinct.trace({ a: [5, 5, 9], k: 2 });
    const adds = steps.filter((s) => litText(s.line).includes('add(a[i]);'));
    expect(adds.map((s) => s.vars.distinct)).toEqual([1, 1, 2]);
    const removes = steps.filter((s) => litText(s.line).includes('remove(a[i - k]);'));
    expect(removes.map((s) => s.vars.distinct)).toEqual([2]); // a[0] = 5 leaves but a[1] = 5 stays: distinct does not drop
  });

  it('handles K = 1 and K = n', () => {
    expect(distinct.trace({ a: [3, 3, 4], k: 1 }).pop()?.view.printed).toEqual([1, 1, 1]);
    expect(distinct.trace({ a: [3, 3, 4], k: 3 }).pop()?.view.printed).toEqual([2]);
  });
});
