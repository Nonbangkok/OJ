import styles from './MeetRenderer.module.css';

/**
 * idle = just a sum; new = added by the current allSums step; current = the s being tried; skip = s > cap;
 * done = an s already tried; fit = in R and <= cap - s; over = in R but too big; match = the one upper_bound picks.
 */
export type ChipState = 'idle' | 'new' | 'current' | 'skip' | 'done' | 'fit' | 'over' | 'match';

export interface MeetChip {
  text: string;
  state: ChipState;
}

export interface MeetHalf {
  /** "left" or "right". */
  name: string;
  weights: number[];
  /** The sums built so far; null before the half's allSums call has started. */
  sums: MeetChip[] | null;
  sorted: boolean;
}

export interface MeetView {
  cap: number;
  left: MeetHalf;
  right: MeetHalf;
  /** cap - s while a left sum is being matched. */
  target: number | null;
  best: number | null;
  note: string | null;
}

function Half({ half, letter }: { half: MeetHalf; letter: 'L' | 'R' }) {
  return (
    <section className={styles.half} data-testid={`meet-${half.name}`} aria-label={`${half.name} half`}>
      <h3 className={styles.title}>
        <span className={styles.name}>{half.name}</span>
        <span className={styles.weights}>{`{${half.weights.join(', ')}}`}</span>
      </h3>
      <div className={styles.sumsLabel}>
        {letter} = subset sums{half.sums !== null && ` (${half.sums.length})`}
        {half.sorted && ', sorted'}
      </div>
      {half.sums === null ? (
        <div className={styles.empty}>not built yet</div>
      ) : (
        <ul className={styles.chips}>
          {half.sums.map((chip, i) => (
            <li key={i} className={`${styles.chip} ${styles[`chip_${chip.state}`]}`} data-testid="meet-chip" data-state={chip.state}>
              {chip.text}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Two halves of subset sums, the sort of R, and the binary search that matches each s of L against it. */
export default function MeetRenderer({ view }: { view: MeetView }) {
  const { cap, left, right, target, best, note } = view;
  return (
    <div className={styles.root}>
      <dl className={styles.facts}>
        <div>
          <dt>cap</dt>
          <dd>{cap}</dd>
        </div>
        <div>
          <dt>cap - s</dt>
          <dd data-testid="meet-target">{target ?? '-'}</dd>
        </div>
        <div>
          <dt>best</dt>
          <dd data-testid="meet-best">{best ?? '-'}</dd>
        </div>
      </dl>
      {note !== null && (
        <p className={styles.note} data-testid="meet-note">
          {note}
        </p>
      )}
      <Half half={left} letter="L" />
      <Half half={right} letter="R" />
    </div>
  );
}
