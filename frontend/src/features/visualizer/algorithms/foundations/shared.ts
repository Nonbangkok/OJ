import type { ParseError } from '../../types';
import { parseIntStrict, tokens } from '../../parseUtil';

export interface RowSpec {
  /** "the array", used in messages. */
  noun: string;
  minLen: number;
  maxLen: number;
  min: number;
  max: number;
}

/** One line of integers within the spec's length and value limits; `error` names the line it came from. */
export function parseRow(line: string | undefined, lineNo: number, spec: RowSpec): { values: number[] | null; error: ParseError | null } {
  const toks = line === undefined ? [] : tokens(line);
  if (toks.length === 0) {
    return { values: null, error: { line: lineNo, message: `Line ${lineNo} must list ${spec.noun}: ${spec.minLen} to ${spec.maxLen} integers.` } };
  }
  if (toks.length > spec.maxLen || toks.length < spec.minLen) {
    return { values: null, error: { line: lineNo, message: `${spec.noun[0].toUpperCase()}${spec.noun.slice(1)} has ${toks.length} values; between ${spec.minLen} and ${spec.maxLen} are allowed.` } };
  }
  const nums = toks.map((t) => parseIntStrict(t, { min: spec.min, max: spec.max }));
  const bad = nums.findIndex((v) => v === null);
  if (bad !== -1) {
    return { values: null, error: { line: lineNo, message: `"${toks[bad]}" is not an integer between ${spec.min} and ${spec.max}.` } };
  }
  return { values: nums as number[], error: null };
}

export const isSorted = (a: readonly number[]): boolean => a.every((v, i) => i === 0 || a[i - 1] <= v);

/** `a[l] + a[r]` style arithmetic, with a minus sign shown as written for negatives. */
export const num = (v: number): string => (v < 0 ? `(${v})` : String(v));
