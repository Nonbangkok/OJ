import type { CSSProperties } from 'react';
import { VISUALIZER } from '../../../../config/constants';
import { textScaleBounds, useFitScale } from '../../motion';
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

/** Cell width and the row-label column in rem at fit 1; n <= 8 keeps the table inside the 26rem canvas. */
export const CELL_REM = 2.25;
export const LABEL_REM = 2.75;
export const GAP_REM = 0.125;

/** Size at scale 1 (CSS px), matching the CSS: 36px cells 32px tall, 2px spacing, 12px bold labels, a 13px caption. */
const CELL_W_PX = CELL_REM * 16;
const CELL_H_PX = 32;
const SPACING_PX = GAP_REM * 16;
const HEADER_H_PX = 20;
const LABEL_CHAR_PX = 7.2;
const LABEL_PAD_PX = 8;
/** The root's padding (16 + 16 tall, 8 + 8 wide), the caption's gap above it and up to two lines of it: none of it scales. */
const PAD_X_PX = 16;
const PAD_Y_PX = 32 + 12 + 2 * 18;
/** Labels are 12px and cell text 13px: text stays between TEXT_MIN_PX and TEXT_MAX_PX (the cells themselves may grow to the full cap). */
const FIT_BOUNDS = textScaleBounds(12, 13);
const TEXT_MAX_SCALE = FIT_BOUNDS.max;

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
  const labelW = (Math.max(0, ...labels.map((l) => l.length)) + 2) * LABEL_CHAR_PX + LABEL_PAD_PX;
  const fit = useFitScale(labelW + n * (CELL_W_PX + SPACING_PX) + SPACING_PX, HEADER_H_PX + n * (CELL_H_PX + SPACING_PX) + SPACING_PX, {
    ...FIT_BOUNDS,
    max: VISUALIZER.SCALE_MAX,
    insetX: PAD_X_PX,
    insetY: PAD_Y_PX,
  });
  return (
    <div className={styles.root} style={{ '--viz-fit': fit, '--viz-fit-text': Math.min(fit, TEXT_MAX_SCALE) } as CSSProperties}>
      <table className={styles.table} aria-label={`Distance matrix of ${labels.length} nodes`}>
        <thead>
          <tr>
            {/* The label column is as wide as its longest label ("k=" and a name) on every step, so "k=" never widens the table. */}
            <th className={styles.corner} scope="col" style={{ minWidth: Math.ceil(labelW * fit) }} />
            {labels.map((label, c) => (
              <th key={c} scope="col" className={`${styles.label} ${c === k ? styles.kLabel : ''}`} data-testid="dist-col-label" data-k={c === k ? 'true' : 'false'} data-motion-key={`col-${c}`} data-motion-value={c === k ? 'k' : ''}>
                {c === k ? `k=${label}` : label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {labels.map((label, r) => (
            <tr key={r}>
              <th scope="row" className={`${styles.rowLabel} ${r === k ? styles.kLabel : ''}`} data-testid="dist-row-label" data-k={r === k ? 'true' : 'false'} data-motion-key={`row-${r}`} data-motion-value={r === k ? 'k' : ''}>
                {r === k ? `k=${label}` : label}
              </th>
              {labels.map((_, c) => {
                const state = cellState(view, r, c);
                return (
                  <td key={c} className={`${styles.cell} ${styles[`cell_${state.replace('-', '_')}`]}`} data-testid="dist-cell" data-state={state} data-row={r} data-col={c} data-motion-key={`cell-${r}-${c}`} data-motion-value={String(cells[r][c] ?? '∞')}>
                    {cells[r][c] === null ? '∞' : cells[r][c]}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className={styles.caption} data-testid="dist-caption">{caption}</p>
    </div>
  );
}
