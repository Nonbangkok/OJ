import { splitLines, tokens, parseIntStrict, lineCountError } from '../../../features/visualizer/parseUtil';
import { lineFinder } from '../../../features/visualizer/codeLines';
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

describe('lineCountError', () => {
  it('is null when the count matches', () => {
    expect(lineCountError(2, 2, 'edge')).toBeNull();
  });

  it('names the first extra line, or where the next missing line belongs, and pluralises', () => {
    expect(lineCountError(1, 3, 'edge')).toEqual({ line: 3, message: 'Expected 1 edge line, found 3.' });
    expect(lineCountError(3, 1, 'item')).toEqual({ line: 3, message: 'Expected 3 item lines, found 1.' });
    expect(lineCountError(0, 2, 'edge')).toEqual({ line: 2, message: 'Expected 0 edge lines, found 2.' });
  });
});

describe('lineFinder', () => {
  const lineOf = lineFinder('int a;\nfor (;;) {\n  int a;\n}', 'demo');

  it('returns the 1-based line of the first match, searching from a given line', () => {
    expect(lineOf('int a;')).toBe(1);
    expect(lineOf('int a;', 2)).toBe(3);
    expect(lineOf('}')).toBe(4);
  });

  it('throws with the module name when the code lacks the needle', () => {
    expect(() => lineOf('while')).toThrow('demo code is missing: while');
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
