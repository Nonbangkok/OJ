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

/** Cell width and the row-label column in rem; n <= 8 keeps the table inside the 26rem canvas. */
export const CELL_REM = 2.25;
export const LABEL_REM = 2.75;
export const GAP_REM = 0.125;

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
  return (
    <div className={styles.root}>
      <table className={styles.table} aria-label={`Distance matrix of ${labels.length} nodes`}>
        <thead>
          <tr>
            <th className={styles.corner} scope="col" />
            {labels.map((label, c) => (
              <th key={c} scope="col" className={`${styles.label} ${c === k ? styles.kLabel : ''}`} data-testid="dist-col-label" data-k={c === k ? 'true' : 'false'}>
                {c === k ? `k=${label}` : label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {labels.map((label, r) => (
            <tr key={r}>
              <th scope="row" className={`${styles.rowLabel} ${r === k ? styles.kLabel : ''}`} data-testid="dist-row-label" data-k={r === k ? 'true' : 'false'}>
                {r === k ? `k=${label}` : label}
              </th>
              {labels.map((_, c) => {
                const state = cellState(view, r, c);
                return (
                  <td key={c} className={`${styles.cell} ${styles[`cell_${state.replace('-', '_')}`]}`} data-testid="dist-cell" data-state={state} data-row={r} data-col={c}>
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
