import type { CSSProperties } from 'react';
import { fillVars, useWrapFill } from './fill';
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

/**
 * Size at scale 1 (CSS px), matching MeetRenderer.module.css (which sets the line height and the chip's height): the
 * chips wrap, so the height is worked out per scale.
 */
const CHIP_W = 40;
const CHIP_ROW = 29;
const ROOT_PAD_Y = 28;
const ROOT_PAD_X = 16;
const GAP = 4;
/** The facts line and the note line. */
const HEAD = 29 + 29;
/** A half's title, its sums label and its bottom margin. */
const HALF_FIXED = 60;

/** The drawing's height at `fit` in a canvas `width` wide: header, then each half's title and its wrapped chips. */
export function meetHeightAt(counts: number[], fit: number, width: number): number {
  const perRow = Math.max(1, Math.floor((width - 2 * ROOT_PAD_X * fit + GAP * fit) / (CHIP_W * fit)));
  let height = (ROOT_PAD_Y + HEAD) * fit;
  for (const count of counts) height += (HALF_FIXED + Math.ceil(count / perRow) * CHIP_ROW) * fit;
  return height;
}

const hidden = { visibility: 'hidden' } as const;

function Half({ half, letter }: { half: MeetHalf; letter: 'L' | 'R' }) {
  // A sum is told by its value; equal sums look the same, so they are told by their order. A sorted list keeps every chip's key.
  const seen = new Map<string, number>();
  const keys = (half.sums ?? []).map((chip) => {
    const k = seen.get(chip.text) ?? 0;
    seen.set(chip.text, k + 1);
    return `${chip.text}#${k}`;
  });
  return (
    <section className={styles.half} data-testid={`meet-${half.name}`} aria-label={`${half.name} half`} data-motion-scope={letter}>
      <h3 className={styles.title}>
        <span className={styles.name}>{half.name}</span>
        <span className={styles.weights}>{`{${half.weights.join(', ')}}`}</span>
      </h3>
      <div className={styles.sumsLabel}>
        {letter} = subset sums{half.sums !== null && ` (${half.sums.length})`}
        {half.sorted && ', sorted'}
      </div>
      {/* Every half keeps the room of all its 2^k sums (invisible until built), so the drawing keeps its height. */}
      {half.sums === null ? (
        <div className={styles.unbuilt}>
          <ul className={styles.chips} aria-hidden="true" style={hidden}>
            {Array.from({ length: 2 ** half.weights.length }, (_, i) => (
              <li key={i} className={styles.chip}>0</li>
            ))}
          </ul>
          <div className={styles.empty}>not built yet</div>
        </div>
      ) : (
        <ul className={styles.chips}>
          {half.sums.map((chip, i) => (
            <li
              key={keys[i]}
              className={`${styles.chip} ${styles[`chip_${chip.state}`]}`}
              data-testid="meet-chip"
              data-state={chip.state}
              data-motion-key={`sum-${keys[i]}`}
              data-motion-value={chip.state === 'current' || chip.state === 'match' ? chip.state : undefined}
            >
              {chip.text}
            </li>
          ))}
          {Array.from({ length: 2 ** half.weights.length - half.sums.length }, (_, i) => (
            <li key={`spare-${i}`} className={styles.chip} aria-hidden="true" style={hidden}>0</li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Two halves of subset sums, the sort of R, and the binary search that matches each s of L against it. */
export default function MeetRenderer({ view }: { view: MeetView }) {
  const { cap, left, right, target, best, note } = view;
  const counts = [2 ** left.weights.length, 2 ** right.weights.length];
  const scales = useWrapFill((fit, width) => meetHeightAt(counts, fit, width), { smallestPx: 12, largestPx: 16, minFit: 0.7 });
  return (
    <div className={styles.root} style={fillVars(scales) as CSSProperties}>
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
      {note !== null ? (
        <p className={styles.note} data-testid="meet-note">
          {note}
        </p>
      ) : (
        <p className={styles.note} aria-hidden="true">{'\u00a0'}</p>
      )}
      <Half half={left} letter="L" />
      <Half half={right} letter="R" />
    </div>
  );
}
