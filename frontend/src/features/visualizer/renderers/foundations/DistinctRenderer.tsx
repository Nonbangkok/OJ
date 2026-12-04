import PointerRowRenderer, { type PointerRowView } from './PointerRowRenderer';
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

/** The window row (PointerRowRenderer), then the cnt strip with `distinct` and the output so far. */
export default function DistinctRenderer({ view }: { view: DistinctView }) {
  const { vals, counts, touched, distinct, printed } = view;
  return (
    <div className={styles.root}>
      {/* scale 1: the row shares the canvas with the cnt strip below (the W1 wave sizes this drawing). */}
      <PointerRowRenderer view={view} scale={1} />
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
                <td key={r} data-testid="count-cell" data-state={r === touched ? 'touched' : c > 0 ? 'live' : 'empty'}>{c}</td>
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
