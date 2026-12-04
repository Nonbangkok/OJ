import styles from './PointerRowRenderer.module.css';

export interface PointerRowView {
  values: number[];
  /** Labels under a cell; a pointer at index n (one past the end) sits on a dashed ghost cell. */
  pointers: { name: string; index: number }[];
  /** Inclusive [from, to], drawn as a bar under the cells; null (or to < from) draws none. */
  window: [number, number] | null;
  /** Cells that are ruled out. */
  dimmed: number[];
  /** Cells compared or written this step. */
  highlight: number[];
  /** Cells that answer the question. */
  result: number[];
  /** Short text over a cell, such as "+" for a cell entering the window. */
  badges: { index: number; text: string }[];
  /** One line under the row: the arithmetic of this step. */
  readout: string;
}

export type CellState = 'result' | 'current' | 'window' | 'out' | 'idle';

export function cellState(view: PointerRowView, i: number): CellState {
  if (view.result.includes(i)) return 'result';
  if (view.highlight.includes(i)) return 'current';
  if (view.window && i >= view.window[0] && i <= view.window[1]) return 'window';
  if (view.dimmed.includes(i)) return 'out';
  return 'idle';
}

function windowPart(view: PointerRowView, i: number): string | undefined {
  const w = view.window;
  if (!w || w[1] < w[0] || i < w[0] || i > w[1]) return undefined;
  if (w[0] === w[1]) return 'only';
  return i === w[0] ? 'start' : i === w[1] ? 'end' : 'mid';
}

/** `compact` trims the vertical room for pointer labels and the readout, for several rows on one canvas; 'no-pointers' also drops the pointer space of a row that never has any. */
export default function PointerRowRenderer({ view, compact = false }: { view: PointerRowView; compact?: boolean | 'no-pointers' }) {
  const { values, pointers, badges, readout } = view;
  const n = values.length;
  const slots = pointers.some((p) => p.index >= n) ? n + 1 : n;

  return (
    <div className={`${styles.root} ${compact ? styles.compact : ''} ${compact === 'no-pointers' ? styles.noPointers : ''}`} role="img" aria-label={`Array of ${n} values. ${readout}`}>
      <div className={styles.row}>
        {Array.from({ length: slots }, (_, i) => {
          const ghost = i === n;
          const state = ghost ? 'idle' : cellState(view, i);
          const part = ghost ? undefined : windowPart(view, i);
          return (
            <div key={i} className={styles.slot} data-index={i}>
              <div className={styles.badge}>
                {badges.filter((b) => b.index === i).map((b) => (
                  <span key={b.text} data-testid="cell-badge">{b.text}</span>
                ))}
              </div>
              <div className={`${styles.cell} ${ghost ? styles.ghost : ''}`} data-testid={ghost ? 'ghost-cell' : 'cell'} data-state={state}>
                {ghost ? '' : values[i]}
              </div>
              <div className={styles.index}>{i}</div>
              <div className={styles.windowBar} data-testid={part ? 'window-bar' : undefined} data-window={part} />
              <div className={styles.pointers}>
                {pointers.filter((p) => p.index === i).map((p) => (
                  <span key={p.name} className={`${styles.pointer} ${styles[`p_${p.name}`] ?? ''}`} data-testid={`pointer-${p.name}`}>
                    {p.name}
                  </span>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      {!compact && <div className={styles.readout} data-testid="readout">{readout}</div>}
    </div>
  );
}
