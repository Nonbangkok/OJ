import type { CSSProperties } from 'react';
import { VISUALIZER } from '../../../../config/constants';
import { textScaleBounds, useFitScale, vizFont } from '../../motion';
import styles from './DistMatrixRenderer.module.css';

export interface DistMatrixView {
  /** Node names, one per row and column. */
  labels: string[];
  /** Distances; null = INF (drawn as an infinity sign). */
  cells: (number | null)[][];
  /** The middle node k of the running pass (row k and column k are tinted); null outside the k loop. */
  k: number | null;
  /** The (i, j) cell the loop is on; null between cells. */
  current: [number, number] | null;
  /** True when `current` just became smaller. */
  improved: boolean;
  /** A row the final scan is measuring (its largest value is the "far" city); null otherwise. */
  scanRow: number | null;
  /** One line under the table, e.g. the formula with its numbers. */
  caption: string;
}

/**
 * Cell width at fit 1, and the most the row-label column takes (a short name with "k=" at any label size), in rem;
 * n <= 8 keeps the table inside the 26rem canvas.
 */
export const CELL_REM = 2.25;
export const LABEL_REM = 2.75;
export const GAP_REM = 0.125;

/** Size at scale 1 (CSS px), matching the CSS: 36px cells 32px tall, 2px spacing. */
const CELL_W_PX = CELL_REM * 16;
const CELL_H_PX = 32;
const SPACING_PX = GAP_REM * 16;
/**
 * Text roles (motion/text.ts): a distance is a value, 14px at fit 1 (about 45% of the cell, three digits fit its
 * width), up to TEXT_MAX_PX; a header is a label, 12px up to TEXT_LABEL_MAX_PX; the caption is a note.
 */
export const VALUE_PX = 14;
export const LABEL_PX = 12;
const VALUE_FONT = vizFont(VALUE_PX);
const LABEL_FONT = vizFont(LABEL_PX);
/** A header glyph is about 0.6em wide; a header cell has 0.25rem of padding on each side and 0.125rem above and below. */
const LABEL_GLYPH = 0.6;
const LABEL_PAD_X_PX = 8;
const LABEL_PAD_Y_PX = 4;
const LABEL_LINE = 1.3;
/**
 * What does not scale with the cells: the root's padding (16 + 16 tall, 8 + 8 wide), the caption's gap and two lines
 * of it, and the header row and column at the largest a label gets (it stops growing at TEXT_LABEL_MAX_PX, so the
 * cells take the room it no longer needs).
 */
const PAD_X_PX = 16;
const PAD_Y_PX = 32 + 12 + 2 * VISUALIZER.TEXT_NOTE_PX * 1.4;
const HEADER_H_PX = Math.ceil(VISUALIZER.TEXT_LABEL_MAX_PX * LABEL_LINE + LABEL_PAD_Y_PX);
/** The smallest text is a 12px header, the largest value 14px: never under TEXT_MIN_PX; the cells may grow past the value cap. */
const FIT_BOUNDS = textScaleBounds(LABEL_PX, VALUE_PX);

/** Width of the header column for labels of `chars` characters with "k=" in front, in CSS px at a label size. */
const labelColumn = (chars: number, labelPx: number): number => Math.ceil((chars + 2) * LABEL_GLYPH * labelPx + LABEL_PAD_X_PX);

type CellState = 'current' | 'improved' | 'read' | 'k-line' | 'scan' | 'filled' | 'infinite';

export function cellState(view: DistMatrixView, r: number, c: number): CellState {
  const { current, k, improved, scanRow, cells } = view;
  if (current !== null && current[0] === r && current[1] === c) return improved ? 'improved' : 'current';
  if (current !== null && k !== null && ((r === current[0] && c === k) || (r === k && c === current[1]))) return 'read';
  if (k !== null && (r === k || c === k)) return 'k-line';
  if (scanRow !== null && r === scanRow) return 'scan';
  return cells[r][c] === null ? 'infinite' : 'filled';
}

export default function DistMatrixRenderer({ view }: { view: DistMatrixView }) {
  const { labels, cells, k, caption } = view;
  const n = labels.length;
  // k=<name> is the longest a header gets, so the size never depends on the step.
  const chars = Math.max(0, ...labels.map((l) => l.length));
  const fit = useFitScale(n * (CELL_W_PX + SPACING_PX) + SPACING_PX, n * (CELL_H_PX + SPACING_PX) + SPACING_PX, {
    ...FIT_BOUNDS,
    max: VISUALIZER.SCALE_MAX,
    insetX: PAD_X_PX + labelColumn(chars, VISUALIZER.TEXT_LABEL_MAX_PX),
    insetY: PAD_Y_PX + HEADER_H_PX,
  });
  const labelPx = Math.min(LABEL_PX * fit, VISUALIZER.TEXT_LABEL_MAX_PX);
  return (
    <div className={styles.root} style={{ '--viz-fit': fit } as CSSProperties}>
      <table className={styles.table} aria-label={`Distance matrix of ${labels.length} nodes`}>
        <thead>
          <tr>
            {/* The label column is as wide as its longest label ("k=" and a name) on every step, so "k=" never widens the table. */}
            <th className={styles.corner} scope="col" style={{ minWidth: labelColumn(chars, labelPx) }} />
            {labels.map((label, c) => (
              <th key={c} scope="col" className={`${styles.label} ${c === k ? styles.kLabel : ''}`} data-testid="dist-col-label" data-k={c === k ? 'true' : 'false'} data-motion-key={`col-${c}`} data-motion-value={c === k ? 'k' : ''} data-viz-text="label" style={LABEL_FONT}>
                {c === k ? `k=${label}` : label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {labels.map((label, r) => (
            <tr key={r}>
              <th scope="row" className={`${styles.rowLabel} ${r === k ? styles.kLabel : ''}`} data-testid="dist-row-label" data-k={r === k ? 'true' : 'false'} data-motion-key={`row-${r}`} data-motion-value={r === k ? 'k' : ''} data-viz-text="label" style={LABEL_FONT}>
                {r === k ? `k=${label}` : label}
              </th>
              {labels.map((_, c) => {
                const state = cellState(view, r, c);
                return (
                  <td key={c} className={`${styles.cell} ${styles[`cell_${state.replace('-', '_')}`]}`} data-testid="dist-cell" data-state={state} data-row={r} data-col={c} data-motion-key={`cell-${r}-${c}`} data-motion-value={String(cells[r][c] ?? '∞')} data-viz-text="value" style={VALUE_FONT}>
                    {cells[r][c] === null ? '∞' : cells[r][c]}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className={styles.caption} data-testid="dist-caption" data-viz-text="note">{caption}</p>
    </div>
  );
}
