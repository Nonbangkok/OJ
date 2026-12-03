import type { ParseError } from './types';

/** Normalize CRLF, trim trailing whitespace per line, drop trailing blank lines. Interior blanks stay so indexes are 1-based user lines. */
export function splitLines(text: string): string[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n').map((l) => l.replace(/\s+$/, ''));
  while (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
  return lines;
}

export function tokens(line: string): string[] {
  return line.split(/\s+/).filter((t) => t !== '');
}

/** Parses a plain decimal integer within [min, max]; anything else (floats, exponents, junk) is null. */
export function parseIntStrict(token: string, { min, max }: { min: number; max: number }): number | null {
  if (!/^[+-]?\d+$/.test(token)) return null;
  const n = Number(token);
  if (!Number.isSafeInteger(n) || n < min || n > max) return null;
  return n;
}

/**
 * Error for a body whose line count disagrees with the header (body lines start at line `firstLine`):
 * extra lines name the first extra one, missing lines name where the next one should be.
 */
export function lineCountError(expected: number, found: number, noun: string, firstLine = 2): ParseError | null {
  if (expected === found) return null;
  return {
    line: firstLine + Math.min(expected, found),
    message: `Expected ${expected} ${noun} ${expected === 1 ? 'line' : 'lines'}, found ${found}.`,
  };
}

/** Errors in the order of the lines they name (stable, so one line's errors keep their order). */
export const byLine = (errors: ParseError[]): ParseError[] => [...errors].sort((a, b) => a.line - b.line);
