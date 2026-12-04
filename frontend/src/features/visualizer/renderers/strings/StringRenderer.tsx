import type React from 'react';
import { fillVars, useFill } from '../dp-search/fill';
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

/** Size at scale 1 (CSS px), matching StringRenderer.module.css: a 3.5rem name column, 2rem cells 2px apart, rows 4px apart. */
const NAME_PX = 56;
const COL_PX = 34;
const ROW_PX = 36;
const PAD_PX = 32;
const TABLE_ROW_PX = 24;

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
  const lines = 2 + (pointerRow ? 1 : 0) + (overlayRow ? 1 : 0) + rows.length;
  const natural = {
    width: (chars.length + 1) * COL_PX,
    height: PAD_PX + lines * ROW_PX + (tableHead ? 12 + (tableRows + 1) * TABLE_ROW_PX : 0),
  };
  const options = { smallestPx: 12, largestPx: 16, minFit: 0.45 };
  // The name column (s, pi, s[0..0]) grows with the text, never narrower than 3.5rem: it is counted as room that does not scale.
  const first = useFill(natural, { ...options, insetX: NAME_PX + PAD_PX / 2 });
  const scales = useFill(natural, { ...options, insetX: NAME_PX * Math.max(1, first.text) + PAD_PX / 2 });
  const grid = { gridTemplateColumns: `calc(3.5rem * max(1, var(--viz-fit-text, 1))) repeat(${cols}, var(--cell))`, '--cols': cols } as React.CSSProperties;
  return (
    <div className={styles.root} role="img" aria-label={`String of ${chars.length} characters`} style={fillVars(scales) as React.CSSProperties}>
      <div className={styles.grid} style={grid}>
        {pointerRow && (
          <>
            <span className={styles.name} />
            {Array.from({ length: cols }, (_, c) => (
              <span key={c} className={styles.pointers}>
                {pointers.filter((p) => p.index === c).map((p) => (
                  <b key={p.name} data-testid={`pointer-${p.name}`} data-motion-key={`ptr-${p.name}`}>{p.name}</b>
                ))}
              </span>
            ))}
          </>
        )}
        <span className={styles.name}>s</span>
        {chars.map((ch, c) => (
          <span
            key={c}
            className={styles.cell}
            data-testid="string-cell"
            data-state={charStates[c] ?? 'plain'}
            data-motion-key={`char-${c}`}
            data-motion-value={charStates[c] ?? 'plain'}
          >
            {ch}
          </span>
        ))}
        {ghost && <span className={styles.ghost} />}
        <span className={styles.name} />
        {Array.from({ length: cols }, (_, c) => (
          // The index of the column one past the end shows only while a pointer stands there.
          <span key={c} className={styles.index} style={c === chars.length && !ghostShown ? hidden : undefined}>{c}</span>
        ))}
        {overlay === null && overlayRow && (
          // The overlay row's room, kept while no second string is drawn.
          <>
            <span className={styles.name} aria-hidden="true">{BLANK}</span>
            <span className={styles.cell} aria-hidden="true" style={{ ...hidden, gridColumn: 2 }} />
          </>
        )}
        {overlay && (
          <>
            <span className={styles.name} data-testid="overlay-label">{overlay.label}</span>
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
                style={{ gridColumn: overlay.offset + c + 2 }}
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
            <tr>{tableHead.map((h) => <th key={h}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {table?.rows.map((r, i) => (
              <tr key={i} data-state={i === table.current ? 'current' : table.marked.includes(i) ? 'marked' : 'idle'} data-testid="table-row">
                {r.map((v, c) => <td key={c}>{v}</td>)}
              </tr>
            ))}
            {Array.from({ length: tableRows - (table?.rows.length ?? 0) }, (_, i) => (
              <tr key={`spare-${i}`} aria-hidden="true" style={hidden}>
                {tableHead.map((h) => <td key={h}>{BLANK}</td>)}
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
      <span className={styles.name}>{row.name}</span>
      {Array.from({ length: cols }, (_, c) => {
        const v = c < row.cells.length ? row.cells[c] : null;
        return (
          <span key={c} className={styles.value} data-testid={`${row.name}-cell`} data-state={row.current === c ? 'current' : v === null ? 'empty' : 'set'}
            data-motion-key={`${row.name}-${c}`}
            data-motion-value={v === null ? '' : String(v)}
          >
            {v === null ? '' : v}
          </span>
        );
      })}
    </>
  );
}
