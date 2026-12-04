import type { CSSProperties } from 'react';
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

/** A wall is shown as '#' until it has a cost, and drawn dashed, so it never relies on colour alone. */
export default function WallGridRenderer({ view }: { view: WallGridView }) {
  const { rows, cols, walls, dist, state, probe } = view;
  return (
    <div className={styles.root} style={{ '--viz-grid-cols': cols, '--viz-grid-rows': rows } as CSSProperties}>
      <div
        className={styles.grid}
        role="img"
        aria-label={`Grid of ${rows} rows and ${cols} columns`}
        style={{ gridTemplateColumns: `repeat(${cols}, var(--viz-grid-cell))` }}
      >
        {Array.from({ length: rows }, (_, r) =>
          Array.from({ length: cols }, (_, c) => {
            const isProbe = probe !== null && probe[0] === r && probe[1] === c;
            const cls = [styles.cell, styles[state[r][c]], walls[r][c] ? styles.wall : '', isProbe ? styles.probe : ''].filter(Boolean).join(' ');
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
              >
                {text}
              </div>
            );
          }),
        )}
      </div>
    </div>
  );
}
