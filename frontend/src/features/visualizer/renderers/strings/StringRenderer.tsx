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
}

/** Size at scale 1 (CSS px), matching StringRenderer.module.css: a 3.5rem name column, 2rem cells 2px apart, rows 4px apart. */
const NAME_PX = 56;
const COL_PX = 34;
const ROW_PX = 36;
const PAD_PX = 32;
const TABLE_ROW_PX = 22;

/** Character cells with indices, pointers, an aligned second string, filling arrays and an optional table. */
export default function StringRenderer({ view }: { view: StringView }) {
  const { chars, charStates, pointers, overlay, rows, table } = view;
  const ghost = pointers.some((p) => p.index >= chars.length);
  const cols = chars.length + (ghost ? 1 : 0);
  // The scale holds for the whole trace: room for a pointer one past the end is always counted.
  const lines = 2 + (pointers.length > 0 ? 1 : 0) + (overlay ? 1 : 0) + rows.length;
  const natural = {
    width: (chars.length + 1) * COL_PX,
    height: PAD_PX + lines * ROW_PX + (table ? 12 + (table.rows.length + 1) * TABLE_ROW_PX : 0),
  };
  const options = { smallestPx: 12, largestPx: 16, minFit: 0.45 };
  // The name column (s, pi, s[0..0]) grows with the text, never narrower than 3.5rem: it is counted as room that does not scale.
  const first = useFill(natural, { ...options, insetX: NAME_PX + PAD_PX / 2 });
  const scales = useFill(natural, { ...options, insetX: NAME_PX * Math.max(1, first.text) + PAD_PX / 2 });
  const grid = { gridTemplateColumns: `calc(3.5rem * max(1, var(--viz-fit-text, 1))) repeat(${cols}, var(--cell))`, '--cols': cols } as React.CSSProperties;
  return (
    <div className={styles.root} role="img" aria-label={`String of ${chars.length} characters`} style={fillVars(scales) as React.CSSProperties}>
      <div className={styles.grid} style={grid}>
        {pointers.length > 0 && (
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
          <span key={c} className={styles.index}>{c}</span>
        ))}
        {overlay && (
          <>
            <span className={styles.name} data-testid="overlay-label">{overlay.label}</span>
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
      {table && (
        <table className={styles.table} data-testid="string-table">
          <thead>
            <tr>{table.head.map((h) => <th key={h}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {table.rows.map((r, i) => (
              <tr key={i} data-state={i === table.current ? 'current' : table.marked.includes(i) ? 'marked' : 'idle'} data-testid="table-row">
                {r.map((v, c) => <td key={c}>{v}</td>)}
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
