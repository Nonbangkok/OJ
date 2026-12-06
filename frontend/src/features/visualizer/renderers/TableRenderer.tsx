import type { CSSProperties } from 'react';
import { textScaleBounds, useFitScale, vizFont } from '../motion';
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

/** Size at scale 1 (CSS px), matching TableRenderer.module.css; labels are estimated from their length. */
const CELL_W_PX = 36;
const CELL_H_PX = 32;
const SPACING_PX = 2;
const HEADER_H_PX = 20;
const LABEL_CHAR_PX = 7.2;
const LABEL_PAD_PX = 16;
const PAD_X_PX = 16;
const PAD_Y_PX = 40;
/** Labels are 12px (to at most 16px) and cell values 13px (to at most TEXT_MAX_PX). */
const FIT_BOUNDS = textScaleBounds(12, 13);
const LABEL_FONT = vizFont(12);
const VALUE_FONT = vizFont(13);

function naturalSize(rowLabels: string[], colLabels: string[]): { width: number; height: number } {
  const labelW = Math.max(0, ...rowLabels.map((l) => l.length)) * LABEL_CHAR_PX + LABEL_PAD_PX;
  return {
    width: labelW + colLabels.length * (CELL_W_PX + SPACING_PX) + SPACING_PX,
    height: HEADER_H_PX + rowLabels.length * (CELL_H_PX + SPACING_PX) + SPACING_PX,
  };
}

/** Cells keep their place and carry their value as `data-motion-value`, so a cell pulses as it is filled. */
export default function TableRenderer({ view }: { view: TableView }) {
  const { rowLabels, colLabels, cells, current, reads, chosenRows } = view;
  const natural = naturalSize(rowLabels, colLabels);
  const fit = useFitScale(natural.width, natural.height, { ...FIT_BOUNDS, insetX: PAD_X_PX, insetY: PAD_Y_PX });
  return (
    <div className={styles.root} style={{ '--viz-fit': fit } as CSSProperties}>
      <table className={styles.table} aria-label={`Table of ${rowLabels.length} rows and ${colLabels.length} columns`}>
        <thead>
          <tr>
            <th className={styles.corner} scope="col" />
            {colLabels.map((label, c) => (
              <th key={c} scope="col" className={styles.colLabel} data-viz-text="label" style={LABEL_FONT}>{label}</th>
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
                data-viz-text="label"
                style={LABEL_FONT}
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
                  <td
                    key={c}
                    className={cls}
                    data-testid="table-cell"
                    data-state={state}
                    data-row={r}
                    data-col={c}
                    data-motion-key={`cell-${r}-${c}`}
                    data-motion-value={String(cells[r][c] ?? '')}
                    data-viz-text="value"
                    style={VALUE_FONT}
                  >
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
