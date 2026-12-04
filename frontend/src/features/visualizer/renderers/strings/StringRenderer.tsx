import type React from 'react';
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

/** Character cells with indices, pointers, an aligned second string, filling arrays and an optional table. */
export default function StringRenderer({ view }: { view: StringView }) {
  const { chars, charStates, pointers, overlay, rows, table } = view;
  const ghost = pointers.some((p) => p.index >= chars.length);
  const cols = chars.length + (ghost ? 1 : 0);
  const grid = { gridTemplateColumns: `3.5rem repeat(${cols}, var(--cell))`, '--cols': cols } as React.CSSProperties;
  return (
    <div className={styles.root} role="img" aria-label={`String of ${chars.length} characters`}>
      <div className={styles.grid} style={grid}>
        {pointers.length > 0 && (
          <>
            <span className={styles.name} />
            {Array.from({ length: cols }, (_, c) => (
              <span key={c} className={styles.pointers}>
                {pointers.filter((p) => p.index === c).map((p) => (
                  <b key={p.name} data-testid={`pointer-${p.name}`}>{p.name}</b>
                ))}
              </span>
            ))}
          </>
        )}
        <span className={styles.name}>s</span>
        {chars.map((ch, c) => (
          <span key={c} className={styles.cell} data-testid="string-cell" data-state={charStates[c] ?? 'plain'}>{ch}</span>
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
          <span key={c} className={styles.value} data-testid={`${row.name}-cell`} data-state={row.current === c ? 'current' : v === null ? 'empty' : 'set'}>
            {v === null ? '' : v}
          </span>
        );
      })}
    </>
  );
}
