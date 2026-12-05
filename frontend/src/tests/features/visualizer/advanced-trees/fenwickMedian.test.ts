import median from '../../../../features/visualizer/algorithms/advanced-trees/fenwickMedian';
import type { MedianInput } from '../../../../features/visualizer/algorithms/advanced-trees/fenwickMedian';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';

const defaults = Object.fromEntries(median.options.map((o) => [o.key, o.defaultValue]));
const errorsOf = (text: string) => {
  const r = median.parse(text, defaults);
  return 'errors' in r ? r.errors : [];
};
const valueOf = (text: string): MedianInput => {
  const r = median.parse(text, defaults);
  if (!('value' in r)) throw new Error(`parse failed: ${JSON.stringify(errorsOf(text))}`);
  return r.value;
};
const codeLines = median.code.split('\n');
const startsWith = (line: number[], text: string) => line.some((l) => codeLines[l - 1].trim().startsWith(text));
const printedOf = (steps: ReturnType<typeof median.trace>) =>
  steps.filter((s) => startsWith(s.line, 'return pos + 1;')).map((s) => s.vars.output);

describe('fenwick median (kth) module', () => {
  it('parses every example and pasted samples; rejects limits on the right line', () => {
    expect(median.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of median.examples) expect(errorsOf(ex.input)).toEqual([]);
    expect(valueOf('3 \r\n1 2 3 \r\n\r\n')).toEqual({ n: 3, a: [1, 2, 3] });
    expect(errorsOf('').map((e) => e.line)).toEqual([1]);
    expect(errorsOf('13\n' + '1 '.repeat(13).trim()).map((e) => e.line)).toEqual([1]);
    expect(errorsOf('0').map((e) => e.line)).toEqual([1]);
    expect(errorsOf('3\n1 2').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('3\n1 2 100').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('3\n1 x 3').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('3\n1 2 3\n4').map((e) => e.line)).toEqual([3]);
  });

  it('prints the lower median after each insert, matching a sort on random inputs', () => {
    const rand = mulberry32(31337);
    const pick = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
    for (let round = 0; round < 150; round++) {
      const n = pick(1, 12);
      const a = Array.from({ length: n }, () => pick(-9, 9));
      const expected = a.map((_, i) => [...a.slice(0, i + 1)].sort((x, y) => x - y)[Math.floor((i + 2) / 2) - 1]);
      const steps = median.trace(valueOf(`${n}\n${a.join(' ')}`));
      const out = steps.filter((s) => startsWith(s.line, 'return pos + 1;')).map((s) => s.vars.answer);
      expect(out).toEqual(expected);
      const last = steps[steps.length - 1].view;
      // The Fenwick cells count values: t[i] sums the counts of (i - lowbit(i), i].
      for (let i = 1; i <= last.n; i++) expect(last.t[i - 1]).toBe(last.a.slice(i - (i & -i), i).reduce((s, v) => s + v, 0));
    }
    expect(printedOf(median.trace(valueOf('5\n5 1 9 1 7'))).length).toBe(5);
  });

  it('follows the lesson: 5 1 9 1 7 prints 5 1 5 1 5, and kth(3) walks step 4, 2, 1', () => {
    const steps = median.trace(valueOf('5\n5 1 9 1 7'));
    expect(steps.filter((s) => startsWith(s.line, 'return pos + 1;')).map((s) => s.vars.answer)).toEqual([5, 1, 5, 1, 5]);
    const lastQuery = steps.slice(steps.map((s) => startsWith(s.line, 'int k = (i + 2) / 2;')).lastIndexOf(true));
    const tries = lastQuery.filter((s) => startsWith(s.line, 'if (pos + step <= m && t[pos + step] < k) {'));
    expect(tries.map((s) => [s.vars.step, s.vars.pos, s.vars.k])).toEqual([[4, 0, 3], [2, 0, 3], [1, 0, 3]]);
    expect(tries.map((s) => s.view.cur)).toEqual([4, 2, 1]);
    const final = steps[steps.length - 1].view;
    expect(final.t).toEqual([2, 3, 1, 5]);
    expect(final.values).toEqual([1, 5, 7, 9]);
  });

  it('lights the statements each step depicts', () => {
    const steps = median.trace(valueOf('5\n5 1 9 1 7'));
    for (const text of [
      'vector<int> vals(a);', 'sort(vals.begin(), vals.end());', 'vals.erase(unique(', 'm = vals.size();', 'topBit = 1;',
      'while (topBit * 2 <= m) topBit *= 2;', 't.assign(m + 1, 0);', 'int p = lower_bound(', 'add(p, 1);',
      'for (; i <= m; i += i & -i) t[i] += delta;', 'int k = (i + 2) / 2;', 'int pos = 0;',
      'for (int step = topBit; step > 0; step >>= 1) {', 'if (pos + step <= m && t[pos + step] < k) {',
      'pos += step;', 'k -= t[pos];', 'return pos + 1;', 'cout << vals[kth(k) - 1]',
    ]) expect([text, steps.some((s) => startsWith(s.line, text))]).toEqual([text, true]);
    // pos += step and k -= t[pos] only light when the cell was smaller than k.
    for (const s of steps.filter((x) => startsWith(x.line, 'pos += step;'))) expect(startsWith(s.line, 'k -= t[pos];')).toBe(true);
  });

  it('stays under MAX_STEPS at the limits and keeps the first example short', () => {
    const worst = median.trace(valueOf(`12\n${Array.from({ length: 12 }, (_, i) => i - 6).join(' ')}`));
    expect(worst.length).toBeLessThan(VISUALIZER.MAX_STEPS);
    const n = median.trace(valueOf(median.examples[0].input)).length;
    expect(n).toBeGreaterThanOrEqual(15);
    expect(n).toBeLessThanOrEqual(80);
  });
});
