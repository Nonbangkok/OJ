import lb, { type LowerBoundInput } from '../../../../features/visualizer/algorithms/foundations/sortUniqueLowerBound';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';

const errorsOf = (text: string) => {
  const r = lb.parse(text, {});
  return 'errors' in r ? r.errors : [];
};
const valueOf = (text: string): LowerBoundInput => {
  const r = lb.parse(text, {});
  if (!('value' in r)) throw new Error('parse failed');
  return r.value;
};
const codeLines = lb.code.split('\n');
const litText = (line: number[]) => line.map((l) => codeLines[l - 1]).join('\n');

describe('sort + unique + lower_bound module', () => {
  it('parses every example', () => {
    expect(lb.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of lb.examples) expect(errorsOf(ex.input)).toEqual([]);
  });

  it('parses a CRLF paste with trailing spaces and blank lines', () => {
    expect(valueOf('4 2 \r\n5 1 5 3 \r\n3 9  \r\n\r\n')).toEqual({ v: [5, 1, 5, 3], queries: [3, 9] });
  });

  it('rejects limits on the line they come from', () => {
    expect(errorsOf('')[0].line).toBe(1);
    expect(errorsOf('3')[0].line).toBe(1);
    expect(errorsOf('13 1\n' + Array.from({ length: 13 }, (_, i) => i).join(' ') + '\n1')[0].line).toBe(1);
    expect(errorsOf('2 0\n1 2\n')[0].line).toBe(1);
    expect(errorsOf('2 5\n1 2\n1 2 3 4 5')[0].line).toBe(1);
    expect(errorsOf('2 1')[0].line).toBe(2);
    expect(errorsOf('2 1\n1')[0].line).toBe(2);
    expect(errorsOf('2 1\n1 2')[0].line).toBe(3);
    expect(errorsOf('2 1\n1 2\n1 2')[0].line).toBe(3);
    expect(errorsOf('2 1\n1 2\n100')[0].line).toBe(3);
    expect(errorsOf('2 1\n1 2\n3\n4')[0].line).toBe(4);
  });

  it('answers every query like a linear-scan oracle on random inputs', () => {
    const rnd = mulberry32(41);
    for (let c = 0; c < 400; c++) {
      const v = Array.from({ length: 1 + Math.floor(rnd() * 12) }, () => Math.floor(rnd() * 10));
      const queries = Array.from({ length: 1 + Math.floor(rnd() * 4) }, () => Math.floor(rnd() * 14) - 2);
      const steps = lb.trace({ v, queries });
      const distinct = [...new Set(v)].sort((p, q) => p - q);
      expect(steps[2].view.values).toEqual(distinct);
      expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
      const printed = steps.filter((s) => litText(s.line).includes('cout << (found'));
      expect(printed.map((s) => s.view.readout)).toEqual(
        queries.map((x) => `${distinct.includes(x) ? 'YES' : 'NO'} ${distinct.filter((d) => d < x).length}`),
      );
    }
  });

  it('shows sort and erase(unique) each as one step, with the right row each time', () => {
    const steps = lb.trace({ v: [5, 1, 5, 3], queries: [3] });
    expect(litText(steps[1].line)).toContain('sort(v.begin(), v.end());');
    expect(steps[1].view.values).toEqual([1, 3, 5, 5]);
    expect(litText(steps[2].line)).toContain('v.erase(unique(v.begin(), v.end()), v.end());');
    expect(steps[2].view.values).toEqual([1, 3, 5]);
  });

  it('puts it on a ghost cell when no value is >= x, and guards *it with it != v.end()', () => {
    const steps = lb.trace({ v: [1, 3], queries: [9] });
    const find = steps.find((s) => litText(s.line).includes('auto it = lower_bound'));
    expect(find?.view.pointers).toEqual([{ name: 'it', index: 2 }]);
    const found = steps.find((s) => litText(s.line).includes('bool found'));
    expect(found?.narration).toContain('end()');
  });

  it('counts q down the way while (q--) does', () => {
    const steps = lb.trace({ v: [4, 4, 8], queries: [4, 7, 9] });
    const reads = steps.filter((s) => litText(s.line).includes('long long x;'));
    expect(reads.map((s) => s.vars.q)).toEqual([2, 1, 0]);
    expect(steps[0].vars.q).toBe(3);
  });

  it('lights the statement each step depicts', () => {
    const steps = lb.trace({ v: [4, 4, 8], queries: [4, 7] });
    const has = (needle: string) => steps.filter((s) => litText(s.line).includes(needle)).length;
    expect(has('for (auto &x : v) cin >> x;')).toBe(1);
    expect(has('long long x;')).toBe(2);
    expect(has('auto it = lower_bound(v.begin(), v.end(), x);')).toBe(2);
    expect(has('int smaller = it - v.begin();')).toBe(2);
    expect(has('bool found = (it != v.end() && *it == x);')).toBe(2);
    for (const s of steps) for (const l of s.line) expect(l >= 1 && l <= codeLines.length).toBe(true);
  });
});
