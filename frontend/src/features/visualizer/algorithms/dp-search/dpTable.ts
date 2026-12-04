import type { ParseError } from '../../types';
import { byLine, parseIntStrict, splitLines, tokens } from '../../parseUtil';
import type { DpCell, DpCellState, DpRow } from '../../renderers/dp-search/DpTableRenderer';

/** What a dp cell holds: a number, Infinity (drawn ∞), a literal such as '-' (impossible), or null (not filled yet). */
export type CellValue = number | string | null;

export const cellText = (v: CellValue): string => (v === null ? '' : v === Infinity ? '∞' : String(v));

/** A set of [row, col] cells, for the states a step marks. */
export type Marks = ReadonlyArray<readonly [number, number]>;

const has = (marks: Marks | undefined, r: number, c: number) => marks?.some(([mr, mc]) => mr === r && mc === c) ?? false;

/**
 * Builds the rows of a table from raw values. A cell is 'current' / 'read' / 'best' when listed in the
 * matching marks, otherwise 'filled' (it has a value) or 'empty' (null).
 */
export function buildRows(
  rows: ReadonlyArray<{ label: string; kind: 'input' | 'dp'; values: ReadonlyArray<CellValue> }>,
  marks: { current?: Marks; reads?: Marks; best?: Marks } = {},
): DpRow[] {
  return rows.map((row, r) => ({
    label: row.label,
    kind: row.kind,
    cells: row.values.map<DpCell>((v, c) => {
      const state: DpCellState = has(marks.current, r, c)
        ? 'current'
        : has(marks.best, r, c)
          ? 'best'
          : has(marks.reads, r, c)
            ? 'read'
            : v === null
              ? 'empty'
              : 'filled';
      return { text: cellText(v), state };
    }),
  }));
}

type Limit = { min: number; max: number };

/**
 * "n" on line 1 and n values on line 2 (the shape the lesson's programs read with `cin >> n` and a loop).
 * Errors name the 1-based input line; one message per kind of mistake per line.
 */
export function parseCountAndList(text: string, nLimit: Limit, vLimit: Limit, noun: string): { ok: true; value: number[] } | { ok: false; errors: ParseError[] } {
  const lines = splitLines(text);
  if (lines.length === 0) return { ok: false, errors: [{ line: 0, message: `Enter n on the first line and the n ${noun} on the second.` }] };
  const errors: ParseError[] = [];
  const head = tokens(lines[0]);
  const n = head.length === 1 ? parseIntStrict(head[0], nLimit) : null;
  if (head.length !== 1) errors.push({ line: 1, message: 'The first line must be one integer n.' });
  else if (n === null) errors.push({ line: 1, message: `n must be an integer between ${nLimit.min} and ${nLimit.max}.` });
  if (lines.length < 2) errors.push({ line: 2, message: `Expected a second line with the n ${noun}.` });
  if (lines.length > 2) errors.push({ line: 3, message: `Expected 2 lines, found ${lines.length}.` });
  const values: number[] = [];
  if (lines.length >= 2) {
    const t = tokens(lines[1]);
    if (n !== null && t.length !== n) errors.push({ line: 2, message: `Expected ${n} ${noun}, found ${t.length}.` });
    let bad = false;
    for (const tok of t) {
      const v = parseIntStrict(tok, vLimit);
      if (v === null) bad = true;
      else values.push(v);
    }
    if (bad) errors.push({ line: 2, message: `Each value must be an integer between ${vLimit.min} and ${vLimit.max}.` });
  }
  if (errors.length > 0) return { ok: false, errors: byLine(errors) };
  return { ok: true, value: values };
}
