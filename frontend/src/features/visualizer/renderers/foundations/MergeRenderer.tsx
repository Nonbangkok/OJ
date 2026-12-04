import PointerRowRenderer, { type PointerRowView } from './PointerRowRenderer';
import styles from './MergeRenderer.module.css';

export interface MergeView {
  a: PointerRowView;
  b: PointerRowView;
  out: PointerRowView;
  readout: string;
}

/** Three PointerRowRenderer rows: A with i, B with j, and the output so far. */
export default function MergeRenderer({ view }: { view: MergeView }) {
  return (
    <div className={styles.root} role="group" aria-label={`Merging A and B. ${view.readout}`}>
      {([['A', view.a], ['B', view.b], ['out', view.out]] as const).map(([name, row]) => (
        <section key={name} className={styles.row} data-testid={`merge-row-${name}`}>
          <h3 className={styles.name}>{name}</h3>
          <div>
            <PointerRowRenderer view={row} compact={name === 'out' ? 'no-pointers' : true} />
          </div>
        </section>
      ))}
      <div className={styles.readout} data-testid="merge-readout">{view.readout}</div>
    </div>
  );
}
