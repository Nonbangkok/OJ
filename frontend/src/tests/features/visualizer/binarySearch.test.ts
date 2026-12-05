import binarySearch from '../../../features/visualizer/algorithms/binarySearch';
import type { Options } from '../../../features/visualizer/types';
import { mulberry32 } from '../../../features/visualizer/rng';
import { VISUALIZER } from '../../../config/constants';

const opts = (mode: string): Options => ({ mode });
const codeLines_ = binarySearch.code.split('\n');
const codeLines = codeLines_.length;

const lowerBound = (a: number[], x: number) => a.findIndex((v) => v >= x) === -1 ? a.length : a.findIndex((v) => v >= x);
const upperBound = (a: number[], x: number) => a.findIndex((v) => v > x) === -1 ? a.length : a.findIndex((v) => v > x);

describe('binary search module', () => {
  it('parses every example', () => {
    for (const ex of binarySearch.examples) {
      const r = binarySearch.parse(ex.input, ex.options ?? opts('lower_bound'));
      expect(r.ok).toBe(true);
    }
    expect(binarySearch.examples.length).toBeGreaterThanOrEqual(2);
  });

  it('parses a CRLF paste with trailing spaces and blank lines', () => {
    const r = binarySearch.parse('1 3 5 7 9 11 13  \r\n9 \r\n\r\n', opts('lower_bound'));
    expect(r).toEqual({ ok: true, value: { a: [1, 3, 5, 7, 9, 11, 13], x: 9, mode: 'lower_bound' } });
  });

  it('rejects n = 33 on line 1', () => {
    const line = Array.from({ length: 33 }, (_, i) => i).join(' ');
    const r = binarySearch.parse(`${line}\n5`, opts('lower_bound'));
    expect('errors' in r && r.errors[0].line).toBe(1);
  });

  it('rejects out-of-range values and a missing x', () => {
    const r1 = binarySearch.parse('1 1000\n5', opts('lower_bound'));
    expect('errors' in r1 && r1.errors[0].line).toBe(1);
    const r2 = binarySearch.parse('1 2 3', opts('lower_bound'));
    expect('errors' in r2 && r2.errors[0].line).toBe(2);
  });

  it('offers a sort fix for unsorted input', () => {
    const r = binarySearch.parse('5 1 3\n3', opts('lower_bound'));
    expect('errors' in r).toBe(true);
    if ('errors' in r) {
      expect(r.errors[0].line).toBe(1);
      expect(r.fix?.label).toBe('Sort it for me');
      expect(r.fix?.text).toBe('1 3 5\n3');
      expect(binarySearch.parse(r.fix?.text ?? "", opts('lower_bound')).ok).toBe(true);
    }
  });

  it('final result matches a reference on random sorted arrays', () => {
    const rnd = mulberry32(1);
    for (let c = 0; c < 300; c++) {
      const n = 1 + Math.floor(rnd() * 32);
      const a = Array.from({ length: n }, () => Math.floor(rnd() * 21) - 10).sort((p, q) => p - q);
      const x = Math.floor(rnd() * 31) - 15;
      for (const mode of ['lower_bound', 'upper_bound', 'last_at_most'] as const) {
        const steps = binarySearch.trace({ a, x, mode });
        const expected =
          mode === 'lower_bound' ? lowerBound(a, x) : mode === 'upper_bound' ? upperBound(a, x) : upperBound(a, x) - 1;
        expect(steps[steps.length - 1].view.result).toBe(expected);
        expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
        for (const s of steps) {
          expect(s.line.length).toBeGreaterThan(0);
          const text = s.line.map((l) => codeLines_[l - 1]).join('\n');
          if (s.narration.endsWith('lo = mid + 1')) expect(text).toContain('lo = mid + 1');
          if (s.narration.endsWith('hi = mid')) expect(text).toContain('hi = mid');
          for (const l of s.line) {
            expect(l).toBeGreaterThanOrEqual(1);
            expect(l).toBeLessThanOrEqual(codeLines);
          }
        }
      }
    }
  });

  it('lastAtMost lights its return line and reports index - 1', () => {
    const steps = binarySearch.trace({ a: [1, 3, 5, 7], x: 0, mode: 'last_at_most' });
    const last = steps[steps.length - 1];
    expect(last.view.result).toBe(-1);
    expect(last.line.map((l) => codeLines_[l - 1]).join('\n')).toContain('return firstGreater(a, x) - 1;');
  });

  it('narrates the first mid step in Thai', () => {
    const steps = binarySearch.trace({ a: [1, 3, 5, 7, 9, 11, 13], x: 9, mode: 'lower_bound' });
    expect(steps.some((s) => s.narration === 'mid = 3, a[3] = 7 < x = 9 จึงขยับ lo = mid + 1')).toBe(true);
  });
});
