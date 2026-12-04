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
