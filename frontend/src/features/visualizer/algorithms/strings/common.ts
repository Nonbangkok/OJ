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

/** n lines "l r" starting at line `first`; l <= r (or l < r when `strict`), both in [0, maxX]. */
export function parseIntervalLines(
  lines: string[],
  first: number,
  n: number,
  maxX: number,
  strict: boolean,
  errors: ParseError[],
): { l: number; r: number }[] {
  const out: { l: number; r: number }[] = [];
  for (let i = 0; i < n; i++) {
    const lineNo = first + i;
    if (lineNo > lines.length) {
      errors.push({ line: lineNo, message: `Expected ${n} interval lines, found ${Math.max(0, lines.length - first + 1)}.` });
      break;
    }
    const toks = tokens(lines[lineNo - 1]);
    const l = toks.length === 2 ? parseIntStrict(toks[0], { min: 0, max: maxX }) : null;
    const r = toks.length === 2 ? parseIntStrict(toks[1], { min: 0, max: maxX }) : null;
    if (l === null || r === null) errors.push({ line: lineNo, message: `Line ${lineNo} must be "l r": two integers between 0 and ${maxX}.` });
    else if (strict ? l >= r : l > r) errors.push({ line: lineNo, message: `l = ${l} must be ${strict ? 'less than' : 'at most'} r = ${r}.` });
    else out.push({ l, r });
  }
  return out;
}
