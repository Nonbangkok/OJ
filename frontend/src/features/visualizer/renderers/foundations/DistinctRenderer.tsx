import type { CSSProperties } from 'react';
import { useFitScale, vizFont } from '../../motion';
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
 * Size at scale 1 (CSS px), matching DistinctRenderer.module.css. Down, what grows with the drawing: the cnt
 * strip's margin and its two rows of values (STRIP_PX), the summary's margin; what stops at the 16px label cap
 * (LABELS_PX): the strip's rank row (its line and borders) and the summary line. Across, the strip's name column and cells are px at
 * scale 1.
 */
export const DISTINCT_LAYOUT = { STRIP_PX: 53, SUMMARY_PX: 8, LABELS_PX: 26 + 24, LABEL_PX: 56, CELL_PX: 36, PAD_X_PX: 16 } as const;

/** The strip's values (value, cnt) are values; its row names, ranks and the summary are labels (motion/text.ts). */
const STRIP_FONT = vizFont(13);
const SUMMARY_FONT = vizFont(14);

/** The window row (PointerRowRenderer), then the cnt strip with `distinct` and the output so far. */
export default function DistinctRenderer({ view }: { view: DistinctView }) {
  const { vals, counts, touched, distinct, printed } = view;
  const n = view.values.length;
  // The row, the strip (one column per distinct value, reserved from the start) and the summary share one scale.
  const stripW = DISTINCT_LAYOUT.LABEL_PX + vals.length * DISTINCT_LAYOUT.CELL_PX;
  const fit = useFitScale(Math.max(pointerRowNaturalWidth(n), stripW), POINTER_ROW.GROW_PX + DISTINCT_LAYOUT.STRIP_PX + DISTINCT_LAYOUT.SUMMARY_PX, {
    min: POINTER_ROW.MIN_SLOT_PX / POINTER_ROW.SLOT_PX,
    max: POINTER_ROW.MAX_SCALE,
    insetX: POINTER_ROW.PAD_X_PX,
    insetY: POINTER_ROW.LABELS_PX + DISTINCT_LAYOUT.LABELS_PX,
  });
  return (
    <div className={styles.root} style={{ '--distinct-text': Math.max(1, fit), '--viz-fit-text': Math.max(1, fit) } as CSSProperties}>
      <PointerRowRenderer view={view} scale={fit} />
      {counts.length === 0 && (
        // The strip's room before cnt exists (three rows tall, invisible), so the row above never re-centres when it comes.
        <table className={styles.strip} aria-hidden="true" style={{ visibility: 'hidden' }}>
          <tbody>
            {['rank', 'value', 'cnt'].map((name) => (
              <tr key={name}>
                <th scope="row" data-viz-text="label" style={STRIP_FONT}>{name}</th>
                <td data-viz-text={name === 'rank' ? 'label' : 'value'} style={STRIP_FONT}>0</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {counts.length > 0 && (
        <table className={styles.strip} aria-label="cnt by value rank">
          <tbody>
            <tr>
              <th scope="row" data-viz-text="label" style={STRIP_FONT}>rank</th>
              {counts.map((_, r) => <td key={r} className={styles.dim} data-viz-text="label" style={STRIP_FONT}>{r}</td>)}
            </tr>
            <tr>
              <th scope="row" data-viz-text="label" style={STRIP_FONT}>value</th>
              {counts.map((_, r) => <td key={r} data-viz-text="value" style={STRIP_FONT}>{vals[r]}</td>)}
            </tr>
            <tr>
              <th scope="row" data-viz-text="label" style={STRIP_FONT}>cnt</th>
              {counts.map((c, r) => (
                <td key={r} data-testid="count-cell" data-motion-key={`cnt-${r}`} data-motion-value={String(c)} data-state={r === touched ? 'touched' : c > 0 ? 'live' : 'empty'} data-viz-text="value" style={STRIP_FONT}>{c}</td>
              ))}
            </tr>
          </tbody>
        </table>
      )}
      <div className={styles.summary}>
        <span data-testid="distinct" data-viz-text="label" style={SUMMARY_FONT}>{`distinct = ${distinct}`}</span>
        <span data-testid="printed" data-viz-text="label" style={SUMMARY_FONT}>{`printed: ${printed.length === 0 ? '-' : printed.join(' ')}`}</span>
      </div>
    </div>
  );
}
