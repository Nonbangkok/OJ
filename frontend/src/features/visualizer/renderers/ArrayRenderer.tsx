import type { CSSProperties } from 'react';
import { textScaleBounds, useFitScale, vizFont } from '../motion';
import styles from './ArrayRenderer.module.css';

export interface ArrayView {
  values: number[];
  pointers: { name: string; index: number }[];
  /** Half-open [lo, hi) still undecided; null when no range applies. */
  range: [number, number] | null;
  highlight: number[];
  result: number | null;
  /**
   * View only (withArrayReserve): the trace shows the slot one past the end, or the "not found" line, on some step.
   * Every step then keeps their room (invisible while unused), so the row never re-centres between steps.
   */
  reserve?: { ghost: boolean; notFound: boolean };
}

const ghostShown = (view: ArrayView) => view.pointers.some((p) => p.index >= view.values.length) || view.result === view.values.length;

/** Gives every step of a trace the room of the ghost slot and the "not found" line when any step shows them (view only). */
export function withArrayReserve<S extends { view: ArrayView }>(steps: S[]): S[] {
  const reserve = { ghost: steps.some((s) => ghostShown(s.view)), notFound: steps.some((s) => s.view.result === -1) };
  for (const step of steps) step.view.reserve = reserve;
  return steps;
}

/** Size at scale 1 (CSS px), matching ArrayRenderer.module.css: 2.75rem cells, 0.375rem apart. */
const SLOT_PX = 44;
const GAP_PX = 6;
const PAD_X_PX = 16;
/** Padding, cell, index, pointer labels and the "not found" line. */
const HEIGHT_PX = 188;
/** Index and pointer labels are 12px, cell values 16px (text roles: the values grow with the cells, the labels to 16px). */
const FIT_BOUNDS = textScaleBounds(12, 16);
const VALUE_FONT = vizFont(16);
const LABEL_FONT = vizFont(12);

export default function ArrayRenderer({ view }: { view: ArrayView }) {
  const { values, pointers, range, highlight, result, reserve } = view;
  const n = values.length;
  const hasGhost = ghostShown(view);
  const slots = hasGhost || reserve?.ghost ? n + 1 : n;
  // Room for the ghost cell is always counted, so the scale stays the same for the whole trace.
  const fit = useFitScale((n + 1) * SLOT_PX + n * GAP_PX, HEIGHT_PX, { ...FIT_BOUNDS, insetX: PAD_X_PX });

  return (
    <div className={styles.root} role="img" aria-label={`Array of ${n} values`} style={{ '--viz-fit': fit } as CSSProperties}>
      <div className={styles.row}>
        {Array.from({ length: slots }, (_, i) => {
          const ghost = i === n;
          // A reserved ghost slot no step uses yet: its room only, unkeyed, so it fades in when a pointer gets there.
          const spare = ghost && !hasGhost;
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
            <div key={i} className={styles.slot} data-index={i} aria-hidden={spare || undefined} style={spare ? { visibility: 'hidden' } : undefined}>
              <div
                className={cls}
                data-testid={spare ? undefined : ghost ? 'array-ghost' : 'array-cell'}
                data-motion-key={spare ? undefined : ghost ? 'ghost' : `cell-${i}`}
                data-motion-value={ghost ? undefined : String(values[i])}
                data-viz-text="value"
                style={VALUE_FONT}
              >
                {ghost ? '' : values[i]}
              </div>
              <div className={styles.index} data-viz-text="label" style={LABEL_FONT}>{i}</div>
              <div className={styles.pointers}>
                {here.map((p) => (
                  <span
                    key={p.name}
                    className={`${styles.pointer} ${styles[`p_${p.name}`] ?? ''}`}
                    data-testid={`pointer-${p.name}`}
                    data-motion-key={`ptr-${p.name}`}
                    data-viz-text="label"
                    style={LABEL_FONT}
                  >
                    {p.name}
                  </span>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      {result === -1 ? (
        <div className={styles.notFound} data-testid="not-found" data-motion-key="not-found" data-viz-text="label" style={VALUE_FONT}>
          not found
        </div>
      ) : (
        reserve?.notFound && (
          <div className={styles.notFound} aria-hidden="true" data-viz-text="label" style={{ ...VALUE_FONT, visibility: 'hidden' }}>
            not found
          </div>
        )
      )}
    </div>
  );
}
