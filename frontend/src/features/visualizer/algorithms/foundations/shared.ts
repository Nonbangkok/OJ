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

export interface ArrayProblemSpec {
  /** Names of the numbers after n on line 1, with their limits (`n` itself is always first). */
  extras: { name: string; min: number; max: number }[];
  n: { min: number; max: number };
  value: { min: number; max: number };
  /** The row must be sorted in non-decreasing order (and a "Sort it for me" fix is offered). */
  sorted: boolean;
  /** The row's own limit text for line-1 errors, e.g. "n and X". */
  head: string;
  /** A line-1 rule that needs several numbers at once (k <= n); returns the message, or null when fine. */
  refine?: (n: number, extras: number[]) => string | null;
}

export type ArrayProblemResult =
  | { ok: true; a: number[]; extras: number[] }
  | { ok: false; errors: ParseError[]; fix?: { label: string; text: string } };

/** The input shape shared by the array lessons: line 1 "n <extras...>", line 2 the n array values. */
export function parseArrayProblem(lines: string[], spec: ArrayProblemSpec): ArrayProblemResult {
  const errors: ParseError[] = [];
  const head = lines.length > 0 ? tokens(lines[0]) : [];
  let n: number | null = null;
  const extras: number[] = [];
  if (head.length !== 1 + spec.extras.length) {
    errors.push({ line: 1, message: `Line 1 must be "${spec.head}" (${1 + spec.extras.length} integers).` });
  } else {
    n = parseIntStrict(head[0], spec.n);
    if (n === null) errors.push({ line: 1, message: `n must be an integer between ${spec.n.min} and ${spec.n.max}.` });
    spec.extras.forEach((e, k) => {
      const v = parseIntStrict(head[k + 1], e);
      if (v === null) errors.push({ line: 1, message: `${e.name} must be an integer between ${e.min} and ${e.max}.` });
      else extras.push(v);
    });
  }

  if (n !== null && extras.length === spec.extras.length && spec.refine) {
    const message = spec.refine(n, extras);
    if (message) errors.push({ line: 1, message });
  }

  let a: number[] = [];
  let sortable = false;
  const row = parseRow(lines[1], 2, { noun: 'the array', minLen: spec.n.min, maxLen: spec.n.max, min: spec.value.min, max: spec.value.max });
  if (row.error) {
    errors.push(row.error);
  } else if (row.values) {
    a = row.values;
    if (n !== null && a.length !== n) {
      errors.push({ line: 2, message: `Line 2 must hold exactly n = ${n} integers; it has ${a.length}.` });
    } else if (spec.sorted && !isSorted(a)) {
      errors.push({ line: 2, message: 'The array must be sorted in non-decreasing order.' });
      sortable = true;
    }
  }
  if (lines.length > 2) errors.push({ line: 3, message: `Only two lines are expected: "${spec.head}", then the array.` });

  if (errors.length > 0) {
    const sorted = errors.slice().sort((p, q) => p.line - q.line);
    if (sortable && errors.length === 1) {
      return { ok: false, errors: sorted, fix: { label: 'Sort it for me', text: `${lines[0]}\n${[...a].sort((p, q) => p - q).join(' ')}` } };
    }
    return { ok: false, errors: sorted };
  }
  return { ok: true, a, extras };
}
