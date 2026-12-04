import styles from './DpStripRenderer.module.css';

export interface DpStripView {
  /** The vector's contents; cells the loop has not reached are still 0. */
  values: number[];
  /** Cells below this index are done (the base case counts once it is set). */
  filled: number;
  /** The cell being built this step. */
  current: number | null;
  /** The cells the statement reads this step. */
  reads: number[];
  /** What the cells hold, e.g. "ways". */
  name: string;
}

export default function DpStripRenderer({ view }: { view: DpStripView }) {
  const { values, filled, current, reads, name } = view;
  return (
    <div className={styles.root}>
      <ol className={styles.strip} aria-label={`${name} array of ${values.length} cells`}>
        {values.map((value, i) => {
          const state = i === current ? 'current' : reads.includes(i) ? 'read' : i < filled ? 'filled' : 'empty';
          return (
            <li key={i} className={`${styles.slot} ${styles[state]}`} data-testid="dp-cell" data-state={state} data-index={i}>
              <span className={styles.index}>{i}</span>
              <span className={styles.cell}>{value}</span>
            </li>
          );
        })}
      </ol>
      <p className={styles.legend} aria-hidden="true">
        <span className={styles.keyCurrent}>building</span>
        <span className={styles.keyRead}>reading</span>
        <span className={styles.keyFilled}>done</span>
        <span className={styles.keyEmpty}>not yet (still 0)</span>
      </p>
    </div>
  );
}
