import type { CSSProperties } from 'react';
import { VISUALIZER } from '../../../../config/constants';
import { textScaleBounds, useCanvasSize, type CanvasSize } from '../../motion';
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
const SLOT_MIN_W = 44;
const SLOT_H = 66; // index line + gap + 44px cell
const GAP = 6;
const PAD_X = 16;
const PAD_Y = 40;
const LEGEND_H = 40; // margin + one or two lines
// Text is 12px (index, legend) to 13px (cells): the fit keeps it between 11 and 28px.
const BOUNDS = textScaleBounds(12, 13);

export const dpCellWidth = (maxDigits: number): number => Math.max(SLOT_MIN_W, maxDigits * 8 + 18);

/** The legend text grows with the cells only up to this factor (it is a key, not the drawing). */
const LEGEND_MAX = 1.4;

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
      // height(s) = rows * SLOT_H * s + (rows - 1) * GAP * s + LEGEND_H * s + PAD_Y, the legend growing only up to LEGEND_MAX.
      const rest = rows * SLOT_H + (rows - 1) * GAP + LEGEND_H;
      byHeight = (canvas.height - PAD_Y) / rest;
      if (byHeight > LEGEND_MAX) byHeight = (canvas.height - PAD_Y + LEGEND_H * (byHeight - LEGEND_MAX)) / rest;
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
              <span className={styles.index}>{i}</span>
              <span className={styles.cell} data-motion-key={`cell-${i}`} data-motion-value={String(value)}>{value}</span>
            </li>
          );
        })}
      </ol>
      <p className={styles.legend} aria-hidden="true">
        <span className={styles.keyCurrent}>building</span>
        <span className={styles.keyRead}>reading</span>
        <span className={styles.keyFilled}>done</span>
        <span className={styles.keyEmpty}>not yet (still 0)</span>
      </p>
    </div>
  );
}
