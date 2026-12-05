import type React from 'react';
import { VISUALIZER } from '../../../../config/constants';
import { vizFont } from '../../motion';
import { fillVars, roleSize, useWrapFill } from '../dp-search/fill';
import styles from './StringRenderer.module.css';

export type CharState = 'plain' | 'sep' | 'match' | 'mismatch' | 'current' | 'box' | 'rangeA' | 'rangeB' | 'rangeAB';

export interface StringView {
  chars: string[];
  /** One state per char of `chars`. */
  charStates: CharState[];
  /** Pointer labels above the string (i, k, l, r); an index equal to chars.length draws on one extra column. */
  pointers: { name: string; index: number }[];
  /** A second string drawn under `chars`, its first char under column `offset` (a pattern, or a prefix being compared). */
  overlay: { label: string; chars: string[]; offset: number; states: CharState[] } | null;
  /** Arrays aligned to the columns of `chars` (pi, z); a null cell is not computed yet. */
  rows: { name: string; cells: (number | string | null)[]; current: number | null }[];
  /** A small table under the string (the prefix hashes); `marked` rows are the ones the step reads. */
  table: { head: string[]; rows: string[][]; current: number | null; marked: number[] } | null;
  /**
   * View only (withStringReserve): what any step of the trace shows. Every step keeps the room of the pointer row,
   * the overlay row, the column one past the end and the table rows, so the drawing never re-centres between steps.
   */
  reserve?: StringReserve;
}

export interface StringReserve {
  pointers: boolean;
  overlay: boolean;
  ghost: boolean;
  table: { head: string[]; rows: number } | null;
}

const hasGhost = (view: StringView) => view.pointers.some((p) => p.index >= view.chars.length);

/** Gives every step of a trace the room of the parts any of its steps shows (view only). */
export function withStringReserve<S extends { view: StringView }>(steps: S[]): S[] {
  const withTable = steps.map((s) => s.view.table).filter((t) => t !== null);
  const reserve: StringReserve = {
    pointers: steps.some((s) => s.view.pointers.length > 0),
    overlay: steps.some((s) => s.view.overlay !== null),
    ghost: steps.some((s) => hasGhost(s.view)),
    table: withTable.length > 0 ? { head: withTable[0].head, rows: Math.max(...withTable.map((t) => t.rows.length)) } : null,
  };
  for (const step of steps) step.view.reserve = reserve;
  return steps;
}

const BLANK = '\u00a0';
const hidden = { visibility: 'hidden' } as const;

/**
 * Text roles (motion/text.ts): a character and an array's number are 16px values (half the 2rem cell), the table's
 * numbers 13px values; the row names, the pointers and the table's head are 13px labels, the indices 12px labels.
 */
const VALUE_BASE = 16;
const TABLE_BASE = 13;
const NAME_BASE = 13;
const INDEX_BASE = 12;
const VALUE_FONT = vizFont(VALUE_BASE);
const TABLE_FONT = vizFont(TABLE_BASE);
const NAME_FONT = vizFont(NAME_BASE);
const INDEX_FONT = vizFont(INDEX_BASE);
/** The text scale at box scale `f`, as useWrapFill clamps it for these bases. */
const textAt = (f: number) => Math.min(26 / VALUE_BASE, Math.max(11 / INDEX_BASE, f));

/**
 * Geometry at box scale `f`, text scale `t` (CSS px), matching StringRenderer.module.css: a name column of 3.5rem (it
 * grows with its labels), 2rem cells 2px apart (never shorter than their text), rows 4px apart, 1rem x 0.5rem of
 * padding, and the table under the grid.
 */
const LINE = 1.25;
const TABLE_LINE = 1.3;

export interface StringDims {
  /** Columns counted for the scale: the characters and the one past the end. */
  cols: number;
  pointerRow: boolean;
  overlayRow: boolean;
  rows: number;
  /** The table's rows under its head; null without a table. */
  tableRows: number | null;
}

export const stringNameColAt = (t: number): number => 56 * Math.max(1, roleSize.label(NAME_BASE, t) / NAME_BASE);

export function stringWidthAt(d: StringDims, f: number, t: number): number {
  return stringNameColAt(t) + d.cols * 34 * f + 16 * f;
}

export function stringHeightAt(d: StringDims, f: number, t: number): number {
  const cell = Math.max(32 * f, roleSize.value(VALUE_BASE, t) * LINE);
  const lines = [
    ...(d.pointerRow ? [Math.max(18 * f, roleSize.label(NAME_BASE, t) * LINE)] : []),
    cell,
    roleSize.label(INDEX_BASE, t) * LINE,
    ...(d.overlayRow ? [cell] : []),
    ...Array.from({ length: d.rows }, () => cell),
  ];
  let h = 32 * f + lines.reduce((x, y) => x + y, 0) + (lines.length - 1) * 4 * f;
  if (d.tableRows !== null) {
    const row = Math.max(roleSize.label(NAME_BASE, t), roleSize.value(TABLE_BASE, t)) * TABLE_LINE + 4 * f + 3;
    h += 12 * f + (d.tableRows + 1) * row;
  }
  return h;
}

/** Character cells with indices, pointers, an aligned second string, filling arrays and an optional table. */
export default function StringRenderer({ view }: { view: StringView }) {
  const { chars, charStates, pointers, overlay, rows, table, reserve } = view;
  const ghostShown = hasGhost(view);
  const ghost = ghostShown || reserve?.ghost === true;
  const pointerRow = pointers.length > 0 || reserve?.pointers === true;
  const overlayRow = overlay !== null || reserve?.overlay === true;
  const tableRows = Math.max(table?.rows.length ?? 0, reserve?.table?.rows ?? 0);
  const tableHead = table?.head ?? reserve?.table?.head ?? null;
  const cols = chars.length + (ghost ? 1 : 0);
  // The scale holds for the whole trace: room for a pointer one past the end is always counted.
  const dims: StringDims = { cols: chars.length + 1, pointerRow, overlayRow, rows: rows.length, tableRows: tableHead ? tableRows : null };
  // The name column (s, pi, s[0..0]) grows with its labels, never narrower than 3.5rem; a long string narrows the cells, then scrolls.
  const scales = useWrapFill((f) => stringHeightAt(dims, f, textAt(f)), {
    smallestPx: INDEX_BASE,
    largestPx: VALUE_BASE,
    minFit: 0.45,
    // A short string on a wide, short canvas: the cells grow on past the 26px values, so the drawing fills it.
    maxFit: VISUALIZER.SCALE_MAX,
    widthAt: (f) => stringWidthAt(dims, f, textAt(f)),
  });
  const grid = { gridTemplateColumns: `${stringNameColAt(scales.text)}px repeat(${cols}, var(--cell))`, '--cols': cols } as React.CSSProperties;
  return (
    <div className={styles.root} role="img" aria-label={`String of ${chars.length} characters`} style={fillVars(scales) as React.CSSProperties}>
      <div className={styles.grid} style={grid}>
        {pointerRow && (
          <>
            <span className={styles.name} />
            {Array.from({ length: cols }, (_, c) => (
              <span key={c} className={styles.pointers} data-viz-text="label" style={NAME_FONT}>
                {pointers.filter((p) => p.index === c).map((p) => (
                  <b key={p.name} data-testid={`pointer-${p.name}`} data-motion-key={`ptr-${p.name}`}>{p.name}</b>
                ))}
              </span>
            ))}
          </>
        )}
        <span className={styles.name} data-viz-text="label" style={NAME_FONT}>s</span>
        {chars.map((ch, c) => (
          <span
            key={c}
            className={styles.cell}
            data-testid="string-cell"
            data-state={charStates[c] ?? 'plain'}
            data-motion-key={`char-${c}`}
            data-motion-value={charStates[c] ?? 'plain'}
            data-viz-text="value"
            style={VALUE_FONT}
          >
            {ch}
          </span>
        ))}
        {ghost && <span className={styles.ghost} />}
        <span className={styles.name} />
        {Array.from({ length: cols }, (_, c) => (
          // The index of the column one past the end shows only while a pointer stands there.
          <span key={c} className={styles.index} data-viz-text="label" style={c === chars.length && !ghostShown ? { ...INDEX_FONT, ...hidden } : INDEX_FONT}>{c}</span>
        ))}
        {overlay === null && overlayRow && (
          // The overlay row's room, kept while no second string is drawn.
          <>
            <span className={styles.name} aria-hidden="true" data-viz-text="label" style={NAME_FONT}>{BLANK}</span>
            <span className={styles.cell} aria-hidden="true" style={{ ...hidden, gridColumn: 2 }} />
          </>
        )}
        {overlay && (
          <>
            <span className={styles.name} data-testid="overlay-label" data-viz-text="label" style={NAME_FONT}>{overlay.label}</span>
            {/* An empty second string (a prefix of length 0) keeps the row's height. */}
            {overlay.chars.length === 0 && <span className={styles.cell} aria-hidden="true" style={{ ...hidden, gridColumn: 2 }} />}
            {overlay.chars.map((ch, c) => (
              <span
                key={c}
                className={styles.cell}
                data-testid="overlay-cell"
                data-state={overlay.states[c] ?? 'plain'}
                data-motion-key={`overlay-${c}`}
                data-motion-value={overlay.states[c] ?? 'plain'}
                data-viz-text="value"
                style={{ ...VALUE_FONT, gridColumn: overlay.offset + c + 2 }}
              >
                {ch}
              </span>
            ))}
          </>
        )}
        {rows.map((row) => (
          <RowCells key={row.name} row={row} cols={cols} />
        ))}
      </div>
      {tableHead && (
        <table className={styles.table} data-testid={table ? 'string-table' : undefined} aria-hidden={table ? undefined : true} style={table ? undefined : hidden}>
          <thead>
            <tr>{tableHead.map((h) => <th key={h} data-viz-text="label" style={NAME_FONT}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {table?.rows.map((r, i) => (
              <tr key={i} data-state={i === table.current ? 'current' : table.marked.includes(i) ? 'marked' : 'idle'} data-testid="table-row">
                {r.map((v, c) => <td key={c} data-viz-text="value" style={TABLE_FONT}>{v}</td>)}
              </tr>
            ))}
            {Array.from({ length: tableRows - (table?.rows.length ?? 0) }, (_, i) => (
              <tr key={`spare-${i}`} aria-hidden="true" style={hidden}>
                {tableHead.map((h) => <td key={h} data-viz-text="value" style={TABLE_FONT}>{BLANK}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

function RowCells({ row, cols }: { row: StringView['rows'][number]; cols: number }) {
  return (
    <>
      <span className={styles.name} data-viz-text="label" style={NAME_FONT}>{row.name}</span>
      {Array.from({ length: cols }, (_, c) => {
        const v = c < row.cells.length ? row.cells[c] : null;
        return (
          <span key={c} className={styles.value} data-testid={`${row.name}-cell`} data-state={row.current === c ? 'current' : v === null ? 'empty' : 'set'}
            data-motion-key={`${row.name}-${c}`}
            data-motion-value={v === null ? '' : String(v)}
            data-viz-text="value"
            style={VALUE_FONT}
          >
            {v === null ? '' : v}
          </span>
        );
      })}
    </>
  );
}
