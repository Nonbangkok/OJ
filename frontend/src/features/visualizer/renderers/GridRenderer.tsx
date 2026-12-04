import type { CSSProperties } from 'react';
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

export default function GridRenderer({ view }: { view: GridView }) {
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
            const cls = [
              styles.cell,
              walls[r][c] ? styles.wall : styles[state[r][c]] ?? '',
              isProbe ? styles.probe : '',
            ]
              .filter(Boolean)
              .join(' ');
            return (
              <div key={`${r}-${c}`} className={cls} data-testid="grid-cell" data-row={r} data-col={c}>
                {dist[r][c] ?? ''}
              </div>
            );
          }),
        )}
      </div>
    </div>
  );
}
