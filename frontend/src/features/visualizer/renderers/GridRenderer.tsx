import type { CSSProperties } from 'react';
import { VISUALIZER } from '../../../config/constants';
import { useFitScale, vizFont } from '../motion';
import styles from './GridRenderer.module.css';

export type GridCellState = 'open' | 'wall' | 'frontier' | 'visited' | 'current';

export interface GridView {
  rows: number;
  cols: number;
  walls: boolean[][];
  /** Steps from the nearest source; null = not reached yet. */
  dist: (number | null)[][];
  state: GridCellState[][];
  /** The neighbour being examined this step. */
  probe: [number, number] | null;
}

/** Size at scale 1 (CSS px), matching GridRenderer.module.css: 2.25rem cells 2px apart, in 1.25rem x 0.5rem of padding. The gaps do not scale, so they count with the padding. */
const CELL_PX = 36;
const GAP_PX = 2;
const PAD_X_PX = 16;
const PAD_Y_PX = 40;
/** A large grid narrows its cells to 1.375rem (the text keeps its size), then the canvas scrolls. */
const MIN_SCALE = 22 / CELL_PX;
/** Cell text is 13px (a value: it stops growing at TEXT_MAX_PX), and never shrinks with narrowed cells. */
const VALUE_FONT = vizFont(13);
const MAX_SCALE = VISUALIZER.TEXT_MAX_PX / 13;

/**
 * Cells keep their place; each carries `data-motion-key` with its state and distance as the value, so a
 * cell pulses as it joins the frontier or is visited. The probe is one outline that slides from cell to cell.
 */
export default function GridRenderer({ view }: { view: GridView }) {
  const { rows, cols, walls, dist, state, probe } = view;
  const fit = useFitScale(cols * CELL_PX, rows * CELL_PX, {
    min: MIN_SCALE,
    max: MAX_SCALE,
    insetX: PAD_X_PX + (cols - 1) * GAP_PX,
    insetY: PAD_Y_PX + (rows - 1) * GAP_PX,
  });
  return (
    <div className={styles.root} style={{ '--viz-fit': fit, '--viz-fit-text': Math.max(1, fit) } as CSSProperties}>
      <div
        className={styles.grid}
        role="img"
        aria-label={`Grid of ${rows} rows and ${cols} columns`}
        style={{ gridTemplateColumns: `repeat(${cols}, var(--viz-grid-cell))` }}
      >
        {Array.from({ length: rows }, (_, r) =>
          Array.from({ length: cols }, (_, c) => {
            const cls = [styles.cell, walls[r][c] ? styles.wall : styles[state[r][c]] ?? ''].filter(Boolean).join(' ');
            return (
              <div
                key={`${r}-${c}`}
                className={cls}
                data-testid="grid-cell"
                data-row={r}
                data-col={c}
                data-motion-key={`cell-${r}-${c}`}
                data-motion-value={walls[r][c] ? undefined : `${state[r][c]}:${dist[r][c] ?? ''}`}
                data-viz-text="value"
                style={VALUE_FONT}
              >
                {dist[r][c] ?? ''}
              </div>
            );
          }),
        )}
        {probe && (
          <div
            className={styles.probe}
            data-testid="grid-probe"
            data-row={probe[0]}
            data-col={probe[1]}
            data-motion-key="probe"
            // Both lines explicit: an absolutely positioned grid item with an auto end line spans to the grid's edge.
            style={{ gridRow: `${probe[0] + 1} / span 1`, gridColumn: `${probe[1] + 1} / span 1` }}
            aria-hidden="true"
          />
        )}
      </div>
    </div>
  );
}
