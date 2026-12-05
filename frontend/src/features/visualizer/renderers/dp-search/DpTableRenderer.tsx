import { useEffect, useRef, type CSSProperties } from 'react';
import { useCanvasSize, vizFont } from '../../motion';
import { fillVars, roleSize, useWrapFill } from './fill';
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

/**
 * Geometry at box scale `f` (CSS px), matching DpTableRenderer.module.css: 2rem cells 2px apart, a header row, a row
 * label column and the note line (a note: 13px at every scale) above, in 1rem of padding above and below.
 */
const CELL_PX = 32;
const SPACING_PX = 2;
const PAD_Y_PX = 32;
const NOTE_LINE = 1.3;
const NOTE_MARGIN_PX = 12;
const LABEL_LINE = 1.3;
/** A label's width per character, in ems of its (UI font, semibold) text. */
const LABEL_CHAR_EM = 0.625;
/** Cell values are 14px at scale 1 (about 45% of the cell), headers 12px: values grow to 26px, headers to 16px. */
const VALUE_BASE = 14;
const LABEL_BASE = 12;
const VALUE_FONT = vizFont(VALUE_BASE);
const LABEL_FONT = vizFont(LABEL_BASE);

export interface DpTableDims {
  cols: number;
  rows: number;
  /** The longest row label (or the corner), in characters. */
  labelChars: number;
}

/** The table's width at box scale `f`, text scale `t`: the label column, the cells and their spacing. */
export function dpTableWidthAt(d: DpTableDims, f: number, t: number): number {
  const labelCol = d.labelChars * LABEL_CHAR_EM * roleSize.label(LABEL_BASE, t) + 16 * f;
  return labelCol + d.cols * CELL_PX * f + (d.cols + 2) * SPACING_PX;
}

/** The drawing's height at box scale `f`, text scale `t`: padding, the note line, the header row and the cell rows. */
export function dpTableHeightAt(d: DpTableDims, f: number, t: number): number {
  const note = roleSize.note() * NOTE_LINE + NOTE_MARGIN_PX;
  const head = roleSize.label(LABEL_BASE, t) * LABEL_LINE + 4 * f;
  return PAD_Y_PX + note + head + d.rows * CELL_PX * f + (d.rows + 2) * SPACING_PX;
}

const textAt = (f: number) => Math.min(26 / VALUE_BASE, Math.max(11 / LABEL_BASE, f));
/** A column may widen to this many times its cell's height, to use a wide canvas the table's height cannot fill. */
const COL_STRETCH = 1.75;
/** Room kept free beside a widened table (the label column is an estimate). */
const STRETCH_SLACK_PX = 24;

/** A column's width at box scale `f` in a canvas `width` wide: 2rem, widened (up to COL_STRETCH) into the room the table leaves. */
export function dpColWidthAt(d: DpTableDims, f: number, width: number): number {
  const cell = CELL_PX * f;
  const room = (width - dpTableWidthAt(d, f, textAt(f)) - STRETCH_SLACK_PX) / Math.max(1, d.cols);
  return Math.min(COL_STRETCH * cell, cell + Math.max(0, room));
}

/** A small dp table: input rows on top, dp rows below; the cell being written and the cells it reads are marked. */
export default function DpTableRenderer({ view }: { view: DpTableView }) {
  const { corner, colLabels, rows, note } = view;
  const rootRef = useRef<HTMLDivElement>(null);
  const canvas = useCanvasSize();
  const dims: DpTableDims = { cols: colLabels.length, rows: rows.length, labelChars: Math.max(corner.length, ...rows.map((row) => row.label.length)) };
  // The table's width binds on a narrow canvas (phones too: it shrinks to minFit before the canvas scrolls), its height on a short one.
  const scales = useWrapFill((f) => dpTableHeightAt(dims, f, textAt(f)), {
    smallestPx: LABEL_BASE,
    largestPx: VALUE_BASE,
    minFit: 0.7,
    widthAt: (f) => dpTableWidthAt(dims, f, textAt(f)),
  });

  // A wide table scrolls inside its own box; keep the cell being written in view (scrolls this box only, never the page).
  useEffect(() => {
    const root = rootRef.current;
    const cell = root?.querySelector<HTMLElement>('[data-state="current"], [data-state="best"]');
    if (!root || !cell || root.scrollWidth <= root.clientWidth) return;
    const left = cell.offsetLeft - root.clientWidth / 2 + cell.offsetWidth / 2;
    root.scrollLeft = Math.max(0, left);
  }, [view]);

  const colW = canvas.width > 0 ? dpColWidthAt(dims, scales.fit, canvas.width) : CELL_PX * scales.fit;
  return (
    <div className={styles.root} ref={rootRef} style={{ ...fillVars(scales), '--dp-col': `${colW}px` } as CSSProperties}>
      {note !== null ? (
        <p className={styles.note} data-testid="dp-note" data-viz-text="note">
          {note}
        </p>
      ) : (
        // Keeps the note line's height, so a note appearing on a later step does not move the table.
        <p className={styles.note} aria-hidden="true" data-viz-text="note">
          {'\u00a0'}
        </p>
      )}
      <table className={styles.table} aria-label={`dp table of ${rows.length} ${rows.length === 1 ? 'row' : 'rows'} and ${colLabels.length} columns`}>
        <thead>
          <tr>
            <th className={styles.corner} scope="col" data-viz-text="label" style={LABEL_FONT}>{corner}</th>
            {colLabels.map((label, c) => (
              <th key={c} scope="col" className={styles.colLabel} data-viz-text="label" style={LABEL_FONT}>{label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, r) => (
            <tr key={r}>
              <th scope="row" className={styles.rowLabel} data-viz-text="label" style={LABEL_FONT}>{row.label}</th>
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
                  data-viz-text="value"
                  style={VALUE_FONT}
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
