import type { CSSProperties } from 'react';
import { useFitScale } from '../../motion';
import PointerRowRenderer, { POINTER_ROW, pointerRowNaturalWidth, type PointerRowView } from './PointerRowRenderer';
import styles from './DistinctRenderer.module.css';

export interface DistinctView extends PointerRowView {
  /** The distinct values, sorted: vals[r] is the value with rank r. Empty before the compression step. */
  vals: number[];
  /** cnt[r] = how many times rank r is in the window. Empty before cnt is declared. */
  counts: number[];
  /** The rank add or remove just changed. */
  touched: number | null;
  distinct: number;
  /** What the program has printed so far. */
  printed: number[];
}

/**
 * Size at scale 1 (CSS px), matching DistinctRenderer.module.css: the cnt strip (three lines and its
 * margin) and the summary line under the row. The strip's name column and cells are px at scale 1.
 */
export const DISTINCT_LAYOUT = { STRIP_PX: 86, SUMMARY_PX: 30, LABEL_PX: 56, CELL_PX: 36, PAD_X_PX: 16 } as const;

/** The window row (PointerRowRenderer), then the cnt strip with `distinct` and the output so far. */
export default function DistinctRenderer({ view }: { view: DistinctView }) {
  const { vals, counts, touched, distinct, printed } = view;
  const n = view.values.length;
  // The row, the strip (one column per distinct value, reserved from the start) and the summary share one scale.
  const stripW = DISTINCT_LAYOUT.LABEL_PX + vals.length * DISTINCT_LAYOUT.CELL_PX;
  const fit = useFitScale(Math.max(pointerRowNaturalWidth(n), stripW), POINTER_ROW.HEIGHT_PX + DISTINCT_LAYOUT.STRIP_PX + DISTINCT_LAYOUT.SUMMARY_PX, {
    min: POINTER_ROW.MIN_SLOT_PX / POINTER_ROW.SLOT_PX,
    max: POINTER_ROW.MAX_SCALE,
    insetX: POINTER_ROW.PAD_X_PX,
  });
  return (
    <div className={styles.root} style={{ '--distinct-text': Math.max(1, fit) } as CSSProperties}>
      <PointerRowRenderer view={view} scale={fit} />
      {counts.length === 0 && (
        // The strip's room before cnt exists (three rows tall, invisible), so the row above never re-centres when it comes.
        <table className={styles.strip} aria-hidden="true" style={{ visibility: 'hidden' }}>
          <tbody>
            {['rank', 'value', 'cnt'].map((name) => (
              <tr key={name}>
                <th scope="row">{name}</th>
                <td>0</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {counts.length > 0 && (
        <table className={styles.strip} aria-label="cnt by value rank">
          <tbody>
            <tr>
              <th scope="row">rank</th>
              {counts.map((_, r) => <td key={r} className={styles.dim}>{r}</td>)}
            </tr>
            <tr>
              <th scope="row">value</th>
              {counts.map((_, r) => <td key={r}>{vals[r]}</td>)}
            </tr>
            <tr>
              <th scope="row">cnt</th>
              {counts.map((c, r) => (
                <td key={r} data-testid="count-cell" data-motion-key={`cnt-${r}`} data-motion-value={String(c)} data-state={r === touched ? 'touched' : c > 0 ? 'live' : 'empty'}>{c}</td>
              ))}
            </tr>
          </tbody>
        </table>
      )}
      <div className={styles.summary}>
        <span data-testid="distinct">{`distinct = ${distinct}`}</span>
        <span data-testid="printed">{`printed: ${printed.length === 0 ? '-' : printed.join(' ')}`}</span>
      </div>
    </div>
  );
}
