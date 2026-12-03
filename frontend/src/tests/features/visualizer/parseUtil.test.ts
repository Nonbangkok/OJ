import { splitLines, tokens, parseIntStrict } from '../../../features/visualizer/parseUtil';
import { mulberry32 } from '../../../features/visualizer/rng';

describe('parseUtil', () => {
  it('normalizes CRLF, trims trailing whitespace, drops trailing blank lines', () => {
    expect(splitLines('3 1\r\n1 2 3  \r\n\r\n')).toEqual(['3 1', '1 2 3']);
  });

  it('keeps interior blank lines so line numbers stay 1-based', () => {
    expect(splitLines('a\n\nb\n')).toEqual(['a', '', 'b']);
    expect(splitLines('')).toEqual([]);
  });

  it('tokens splits on any whitespace and ignores edges', () => {
    expect(tokens('  1  2\t3 ')).toEqual(['1', '2', '3']);
    expect(tokens('')).toEqual([]);
  });

  it('parseIntStrict accepts integers in range only', () => {
    expect(parseIntStrict('12', { min: 0, max: 20 })).toBe(12);
    expect(parseIntStrict('-3', { min: -5, max: 5 })).toBe(-3);
    expect(parseIntStrict('1.5', { min: 0, max: 20 })).toBeNull();
    expect(parseIntStrict('x', { min: 0, max: 20 })).toBeNull();
    expect(parseIntStrict('21', { min: 0, max: 20 })).toBeNull();
    expect(parseIntStrict('', { min: 0, max: 20 })).toBeNull();
    expect(parseIntStrict('1e3', { min: 0, max: 5000 })).toBeNull();
  });
});

describe('mulberry32', () => {
  it('is deterministic per seed and within [0, 1)', () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    const xs = Array.from({ length: 5 }, () => a());
    expect(xs).toEqual(Array.from({ length: 5 }, () => b()));
    xs.forEach((x) => {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    });
    expect(mulberry32(1)()).not.toBe(mulberry32(2)());
  });
});
