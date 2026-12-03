import styles from './TableRenderer.module.css';

export interface TableView {
  rowLabels: string[];
  colLabels: string[];
  /** null = not filled yet. */
  cells: (number | null)[][];
  /** The cell being filled or compared this step. */
  current: [number, number] | null;
  /** Cells the current one reads from. */
  reads: [number, number][];
  /** Rows (items) already picked by the trace-back. */
  chosenRows: number[];
}

export default function TableRenderer({ view }: { view: TableView }) {
  const { rowLabels, colLabels, cells, current, reads, chosenRows } = view;
  return (
    <div className={styles.root}>
      <table className={styles.table} aria-label={`Table of ${rowLabels.length} rows and ${colLabels.length} columns`}>
        <thead>
          <tr>
            <th className={styles.corner} scope="col" />
            {colLabels.map((label, c) => (
              <th key={c} scope="col" className={styles.colLabel}>{label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rowLabels.map((label, r) => (
            <tr key={r}>
              <th
                scope="row"
                className={[styles.rowLabel, chosenRows.includes(r) ? styles.chosen : ''].filter(Boolean).join(' ')}
                data-testid="table-row-label"
              >
                {label}
              </th>
              {colLabels.map((_, c) => {
                const isCurrent = current !== null && current[0] === r && current[1] === c;
                const isRead = reads.some(([rr, rc]) => rr === r && rc === c);
                const state = isCurrent
                  ? 'current'
                  : isRead
                    ? 'read'
                    : cells[r][c] === null
                      ? 'empty'
                      : chosenRows.includes(r)
                        ? 'chosen'
                        : 'filled';
                const cls = [styles.cell, isCurrent ? styles.current : '', isRead ? styles.read : '']
                  .filter(Boolean)
                  .join(' ');
                return (
                  <td key={c} className={cls} data-testid="table-cell" data-state={state} data-row={r} data-col={c}>
                    {cells[r][c] ?? ''}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
