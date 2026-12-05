import type { CSSProperties } from 'react';
import { VISUALIZER } from '../../../../config/constants';
import { textScaleBounds, useCanvasSize, vizFont, type CanvasSize } from '../../motion';
import styles from './DpStripRenderer.module.css';

export interface DpStripView {
  /** The vector's contents; cells the loop has not reached are still 0. */
  values: number[];
  /** Cells below this index are done (the base case counts once it is set). */
  filled: number;
  /** The cell being built this step. */
  current: number | null;
  /** The cells the statement reads this step. */
  reads: number[];
  /** What the cells hold, e.g. "ways". */
  name: string;
  /** The most digits any cell shows in the whole trace (view only: it keeps the cell width, and so the fit, the same at every step). */
  maxDigits?: number;
}

/** Sizes at scale 1 (CSS px), matching DpStripRenderer.module.css. */
const SLOT_MIN_W = 50;
const CELL_H = 32;
const SLOT_H = 15 + 4 + CELL_H; // index line (12px, line height 1.25) + gap + cell
const GAP = 6;
const PAD_X = 16;
const PAD_Y = 40;
/** Margin above the legend, at scale 1; it grows with the cells. */
const LEGEND_GAP = 12;
/** The legend: one row of 13px notes (two on a narrow canvas), the same at every scale. */
const LEGEND_PX = 20;
/**
 * A cell's number is a value (13px at scale 1, 40% of the cell's height), its index a label (12px). The fit keeps the
 * index at 11px or more and the number at 26px or less.
 */
const VALUE = 13;
const LABEL = 12;
const VALUE_STYLE = vizFont(VALUE);
const LABEL_STYLE = vizFont(LABEL);
const BOUNDS = textScaleBounds(LABEL, VALUE);

export const dpCellWidth = (maxDigits: number): number => Math.max(SLOT_MIN_W, maxDigits * 8 + 18);

/**
 * How the strip lays out on this canvas: the scale and the cells per row. It tries one row, then two, and so
 * on (rows of an even length), and takes the fewest rows that stay within 75% of the best scale, so a short
 * strip is not split for a few pixels of size. A pure function of the cell count, the digits and the canvas,
 * so it is the same at every step.
 */
export function dpStripLayout(cells: number, cellW: number, canvas: CanvasSize): { fit: number; cols: number } {
  if (!(canvas.width > 0)) return { fit: 1, cols: cells };
  const cap = canvas.phone ? Math.min(BOUNDS.max, VISUALIZER.PHONE_SCALE_MAX) : BOUNDS.max;
  const options: { fit: number; cols: number }[] = [];
  for (let rows = 1; rows <= cells; rows += 1) {
    const cols = Math.ceil(cells / rows);
    const byWidth = (canvas.width - PAD_X) / (cols * cellW + (cols - 1) * GAP);
    let byHeight = Infinity;
    if (!canvas.phone && canvas.height > 0) {
      // height(s) = (rows * SLOT_H + (rows - 1) * GAP + LEGEND_GAP) * s + LEGEND_PX + PAD_Y: the legend is a note and does not grow.
      byHeight = (canvas.height - PAD_Y - LEGEND_PX) / (rows * SLOT_H + (rows - 1) * GAP + LEGEND_GAP);
    }
    options.push({ fit: Math.floor(Math.min(byWidth, byHeight, cap) * 100) / 100, cols });
  }
  // The raw fit is compared (below the floor a layout scrolls, and the one that comes closest wins); the floor applies last.
  const best = Math.max(...options.map((o) => o.fit));
  const pick = options.find((o) => o.fit >= best * 0.75) ?? options[0];
  return { fit: Math.max(BOUNDS.min, pick.fit), cols: pick.cols };
}

export default function DpStripRenderer({ view }: { view: DpStripView }) {
  const { values, filled, current, reads, name } = view;
  const canvas = useCanvasSize();
  const cellW = dpCellWidth(view.maxDigits ?? Math.max(...values.map((v) => String(v).length)));
  const { fit, cols } = dpStripLayout(values.length, cellW, canvas);
  return (
    <div className={styles.root} style={{ '--viz-fit': fit, '--viz-cell-w': cellW, '--viz-cols': cols } as CSSProperties}>
      <ol className={styles.strip} aria-label={`${name} array of ${values.length} cells`}>
        {values.map((value, i) => {
          const state = i === current ? 'current' : reads.includes(i) ? 'read' : i < filled ? 'filled' : 'empty';
          return (
            <li key={i} className={`${styles.slot} ${styles[state]}`} data-testid="dp-cell" data-state={state} data-index={i}>
              <span className={styles.index} data-viz-text="label" style={LABEL_STYLE}>{i}</span>
              <span className={styles.cell} data-viz-text="value" style={VALUE_STYLE} data-motion-key={`cell-${i}`} data-motion-value={String(value)}>{value}</span>
            </li>
          );
        })}
      </ol>
      <p className={styles.legend} data-viz-text="note" aria-hidden="true">
        <span className={styles.keyCurrent}>building</span>
        <span className={styles.keyRead}>reading</span>
        <span className={styles.keyFilled}>done</span>
        <span className={styles.keyEmpty}>not yet (still 0)</span>
      </p>
    </div>
  );
}
