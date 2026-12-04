import type { CSSProperties } from 'react';
import { textScaleBounds, useFitScale } from '../motion';
import styles from './ArrayRenderer.module.css';

export interface ArrayView {
  values: number[];
  pointers: { name: string; index: number }[];
  /** Half-open [lo, hi) still undecided; null when no range applies. */
  range: [number, number] | null;
  highlight: number[];
  result: number | null;
}

/** Size at scale 1 (CSS px), matching ArrayRenderer.module.css: 2.75rem cells, 0.375rem apart. */
const SLOT_PX = 44;
const GAP_PX = 6;
const PAD_X_PX = 16;
/** Padding, cell, index, pointer labels and the "not found" line. */
const HEIGHT_PX = 188;
/** Index and pointer labels are 12px, cell values 16px: text stays between TEXT_MIN_PX and TEXT_MAX_PX. */
const FIT_BOUNDS = textScaleBounds(12, 16);

export default function ArrayRenderer({ view }: { view: ArrayView }) {
  const { values, pointers, range, highlight, result } = view;
  const n = values.length;
  const hasGhost = pointers.some((p) => p.index >= n) || result === n;
  const slots = hasGhost ? n + 1 : n;
  // Room for the ghost cell is always counted, so the scale stays the same for the whole trace.
  const fit = useFitScale((n + 1) * SLOT_PX + n * GAP_PX, HEIGHT_PX, { ...FIT_BOUNDS, insetX: PAD_X_PX });

  return (
    <div className={styles.root} role="img" aria-label={`Array of ${n} values`} style={{ '--viz-fit': fit } as CSSProperties}>
      <div className={styles.row}>
        {Array.from({ length: slots }, (_, i) => {
          const ghost = i === n;
          const here = pointers.filter((p) => p.index === i);
          const inRange = range !== null && i >= range[0] && i < range[1];
          const cls = [
            styles.cell,
            ghost ? styles.ghost : '',
            !ghost && range !== null && !inRange ? styles.out : '',
            !ghost && highlight.includes(i) ? styles.highlight : '',
            result === i ? styles.result : '',
          ]
            .filter(Boolean)
            .join(' ');
          return (
            <div key={i} className={styles.slot} data-index={i}>
              <div
                className={cls}
                data-testid={ghost ? 'array-ghost' : 'array-cell'}
                data-motion-key={ghost ? 'ghost' : `cell-${i}`}
                data-motion-value={ghost ? undefined : String(values[i])}
              >
                {ghost ? '' : values[i]}
              </div>
              <div className={styles.index}>{i}</div>
              <div className={styles.pointers}>
                {here.map((p) => (
                  <span
                    key={p.name}
                    className={`${styles.pointer} ${styles[`p_${p.name}`] ?? ''}`}
                    data-testid={`pointer-${p.name}`}
                    data-motion-key={`ptr-${p.name}`}
                  >
                    {p.name}
                  </span>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      {result === -1 && (
        <div className={styles.notFound} data-testid="not-found" data-motion-key="not-found">
          not found
        </div>
      )}
    </div>
  );
}
