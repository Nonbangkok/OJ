import type { CSSProperties } from 'react';
import { VISUALIZER } from '../../../../config/constants';
import { useFitScale, vizFont } from '../../motion';
import styles from './WallGridRenderer.module.css';

export type WallCellState = 'open' | 'frontier' | 'visited' | 'current';

export interface WallGridView {
  rows: number;
  cols: number;
  /** '#' cells cost 1 to enter (a wall that can be broken); '.' cells are free. */
  walls: boolean[][];
  /** Best cost so far; null = not reached yet. */
  dist: (number | null)[][];
  state: WallCellState[][];
  /** The neighbour being examined this step. */
  probe: [number, number] | null;
}

/** Size at scale 1 (CSS px), matching WallGridRenderer.module.css: 2.25rem cells 2px apart, in 1.25rem x 0.5rem of padding. The gaps do not scale, so they count with the padding. */
const CELL_PX = 36;
const GAP_PX = 2;
const PAD_X_PX = 16;
const PAD_Y_PX = 40;
/** A large grid narrows its cells to 1.375rem (the text keeps its size), then the canvas scrolls. */
const MIN_SCALE = 22 / CELL_PX;
/**
 * Cell text is 14px (a value, about 40% of the cell, and never shrinking with narrowed cells): the grid stops growing
 * where the text reaches TEXT_MAX_PX, so the cell never outgrows its text.
 */
const VALUE_PX = 14;
const VALUE_FONT = vizFont(VALUE_PX);
const MAX_SCALE = VISUALIZER.TEXT_MAX_PX / VALUE_PX;

/**
 * A wall is shown as '#' until it has a cost, and drawn dashed, so it never relies on colour alone. Cells keep
 * their place and carry their text as `data-motion-value`, so a cell pulses as it gets a cost; the probe ring is
 * one overlay that slides from cell to cell.
 */
export default function WallGridRenderer({ view }: { view: WallGridView }) {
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
            const cls = [styles.cell, styles[state[r][c]], walls[r][c] ? styles.wall : ''].filter(Boolean).join(' ');
            const text = dist[r][c] ?? (walls[r][c] ? '#' : '');
            return (
              <div
                key={`${r}-${c}`}
                className={cls}
                data-testid="wall-cell"
                data-row={r}
                data-col={c}
                data-wall={walls[r][c] ? 'true' : 'false'}
                data-state={state[r][c]}
                data-motion-key={`cell-${r}-${c}`}
                data-motion-value={String(text)}
                data-viz-text="value"
                style={VALUE_FONT}
              >
                {text}
              </div>
            );
          }),
        )}
        {probe && (
          <div
            className={styles.probe}
            data-testid="wall-probe"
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
