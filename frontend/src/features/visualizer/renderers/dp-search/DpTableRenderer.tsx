import { useEffect, useRef } from 'react';
import styles from './DpTableRenderer.module.css';

export type DpCellState = 'empty' | 'filled' | 'current' | 'read' | 'best';

export interface DpCell {
  /** What the cell shows; an unfilled cell is ''. */
  text: string;
  state: DpCellState;
}

export interface DpRow {
  label: string;
  /** Input rows (the array a, the costs c) are drawn quieter than dp rows. */
  kind: 'input' | 'dp';
  cells: DpCell[];
}

export interface DpTableView {
  /** Top-left label, e.g. "i". */
  corner: string;
  colLabels: string[];
  rows: DpRow[];
  /** One short line above the table (the coin being used, the day being filled, ...). */
  note: string | null;
}

/** A small dp table: input rows on top, dp rows below; the cell being written and the cells it reads are marked. */
export default function DpTableRenderer({ view }: { view: DpTableView }) {
  const { corner, colLabels, rows, note } = view;
  const rootRef = useRef<HTMLDivElement>(null);

  // A wide table scrolls inside its own box; keep the cell being written in view (scrolls this box only, never the page).
  useEffect(() => {
    const root = rootRef.current;
    const cell = root?.querySelector<HTMLElement>('[data-state="current"], [data-state="best"]');
    if (!root || !cell || root.scrollWidth <= root.clientWidth) return;
    const left = cell.offsetLeft - root.clientWidth / 2 + cell.offsetWidth / 2;
    root.scrollLeft = Math.max(0, left);
  }, [view]);

  return (
    <div className={styles.root} ref={rootRef}>
      {note !== null && (
        <p className={styles.note} data-testid="dp-note">
          {note}
        </p>
      )}
      <table className={styles.table} aria-label={`dp table of ${rows.length} ${rows.length === 1 ? 'row' : 'rows'} and ${colLabels.length} columns`}>
        <thead>
          <tr>
            <th className={styles.corner} scope="col">{corner}</th>
            {colLabels.map((label, c) => (
              <th key={c} scope="col" className={styles.colLabel}>{label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, r) => (
            <tr key={r}>
              <th scope="row" className={styles.rowLabel}>{row.label}</th>
              {row.cells.map((cell, c) => (
                <td
                  key={c}
                  className={[styles.cell, styles[`state_${cell.state}`], row.kind === 'input' ? styles.input : ''].filter(Boolean).join(' ')}
                  data-testid="dp-cell"
                  data-state={cell.state}
                  data-row={r}
                  data-col={c}
                >
                  {cell.text}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
