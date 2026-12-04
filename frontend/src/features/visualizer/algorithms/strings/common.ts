import type { ParseError } from '../../types';
import { parseIntStrict, tokens } from '../../parseUtil';

/** Parses "count" on `lineNo`: one integer in [min, max]. Pushes an error and returns null otherwise. */
export function parseCount(lines: string[], lineNo: number, noun: string, min: number, max: number, errors: ParseError[]): number | null {
  const toks = lineNo <= lines.length ? tokens(lines[lineNo - 1]) : [];
  if (toks.length !== 1) {
    errors.push({ line: lineNo, message: `Line ${lineNo} must hold ${noun}: one integer between ${min} and ${max}.` });
    return null;
  }
  const v = parseIntStrict(toks[0], { min, max });
  if (v === null) {
    errors.push({ line: lineNo, message: `${noun} must be an integer between ${min} and ${max}, got "${toks[0]}".` });
    return null;
  }
  return v;
}

/** Parses `count` integers on `lineNo`. */
export function parseValues(lines: string[], lineNo: number, count: number, lo: number, hi: number, errors: ParseError[]): number[] | null {
  const toks = lineNo <= lines.length ? tokens(lines[lineNo - 1]) : [];
  if (toks.length !== count) {
    errors.push({ line: lineNo, message: `Line ${lineNo} must list exactly ${count} integers, found ${toks.length}.` });
    return null;
  }
  const nums = toks.map((t) => parseIntStrict(t, { min: lo, max: hi }));
  const bad = nums.findIndex((v) => v === null);
  if (bad !== -1) {
    errors.push({ line: lineNo, message: `"${toks[bad]}" is not an integer between ${lo} and ${hi}.` });
    return null;
  }
  return nums as number[];
}

export function extraLines(lines: string[], expected: number, errors: ParseError[]): void {
  if (lines.length > expected) errors.push({ line: expected + 1, message: `Only ${expected} lines are expected; remove line ${expected + 1}.` });
}
