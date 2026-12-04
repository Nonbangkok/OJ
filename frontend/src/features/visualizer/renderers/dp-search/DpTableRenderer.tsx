import { useEffect, useRef, type CSSProperties } from 'react';
import { fillVars, useFill } from './fill';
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

/** Size at scale 1 (CSS px), matching DpTableRenderer.module.css: 2rem cells 2px apart, a header row, a note line. */
const COL_PX = 34;
const ROW_PX = 34;
const HEAD_PX = 26;
const NOTE_PX = 28;
const LABEL_CHAR_PX = 7.5;
const LABEL_PAD_PX = 28;
/** The root's own padding (1rem above and below), which does not scale. */
const PAD_Y_PX = 32;

/** A small dp table: input rows on top, dp rows below; the cell being written and the cells it reads are marked. */
export default function DpTableRenderer({ view }: { view: DpTableView }) {
  const { corner, colLabels, rows, note } = view;
  const rootRef = useRef<HTMLDivElement>(null);
  const labelW = Math.max(corner.length, ...rows.map((row) => row.label.length)) * LABEL_CHAR_PX + LABEL_PAD_PX;
  const scales = useFill(
    { width: labelW + colLabels.length * COL_PX + 2, height: HEAD_PX + rows.length * ROW_PX + NOTE_PX },
    { smallestPx: 12, largestPx: 13, minFit: 0.7, insetY: PAD_Y_PX },
  );

  // A wide table scrolls inside its own box; keep the cell being written in view (scrolls this box only, never the page).
  useEffect(() => {
    const root = rootRef.current;
    const cell = root?.querySelector<HTMLElement>('[data-state="current"], [data-state="best"]');
    if (!root || !cell || root.scrollWidth <= root.clientWidth) return;
    const left = cell.offsetLeft - root.clientWidth / 2 + cell.offsetWidth / 2;
    root.scrollLeft = Math.max(0, left);
  }, [view]);

  return (
    <div className={styles.root} ref={rootRef} style={fillVars(scales) as CSSProperties}>
      {note !== null ? (
        <p className={styles.note} data-testid="dp-note">
          {note}
        </p>
      ) : (
        // Keeps the note line's height, so a note appearing on a later step does not move the table.
        <p className={styles.note} aria-hidden="true">
          {'\u00a0'}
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
                  data-motion-key={`cell-${r}-${c}`}
                  data-motion-value={`${cell.text}${cell.state === 'current' || cell.state === 'best' ? '*' : ''}`}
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
