import type { CSSProperties } from 'react';
import { vizFont } from '../../motion';
import { fillVars, roleSize, useWrapFill } from './fill';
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
 * Text roles (motion/text.ts): a sum in its chip is a 15px value (about 55% of the chip), the facts (cap 10) and the
 * halves' titles 14px labels, the sums' names 12px labels; the step line and "not built yet" are notes (13px).
 */
const VALUE_BASE = 15;
const TITLE_BASE = 14;
const LABEL_BASE = 12;
const VALUE_FONT = vizFont(VALUE_BASE);
const TITLE_FONT = vizFont(TITLE_BASE);
const LABEL_FONT = vizFont(LABEL_BASE);
/** The text scale at box scale `f`, as useWrapFill clamps it for these bases. */
const textAt = (f: number) => Math.min(26 / VALUE_BASE, Math.max(11 / LABEL_BASE, f));

/**
 * Geometry at box scale `f` (CSS px), matching MeetRenderer.module.css (which sets the line height and the chip's
 * height): the chips wrap, so the height is worked out per scale.
 */
const LINE = 1.3;
const ROOT_PAD_Y = 28;
const ROOT_PAD_X = 16;
const GAP = 4;
const CHAR = 0.6;

export interface MeetHalfDims {
  /** 2^k: the sums a half ends with. */
  count: number;
  /** Characters of its largest sum. */
  chars: number;
}

/** The drawing's height at box scale `f`, text scale `t`, in a canvas `width` wide: header, then each half's title and its wrapped chips. */
export function meetHeightAt(halves: MeetHalfDims[], f: number, t: number, width: number): number {
  const value = roleSize.value(VALUE_BASE, t);
  const chipH = VALUE_BASE * LINE * t + 4 * f + 4;
  let height = ROOT_PAD_Y * f + roleSize.label(TITLE_BASE, t) * LINE + 8 * f + roleSize.note() * LINE + 12 * f;
  for (const half of halves) {
    const chipW = Math.max(36 * f, half.chars * value * CHAR + 12 * f + 4);
    const perRow = Math.max(1, Math.floor((width - ROOT_PAD_X * f + GAP * f) / (chipW + GAP * f)));
    const rows = Math.ceil(half.count / perRow);
    height += roleSize.label(TITLE_BASE, t) * LINE + 4 * f + roleSize.label(LABEL_BASE, t) * LINE + 6 * f;
    height += rows * chipH + (rows - 1) * GAP * f + 16 * f;
  }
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
      <h3 className={styles.title} data-viz-text="label" style={TITLE_FONT}>
        <span className={styles.name}>{half.name}</span>
        <span className={styles.weights}>{`{${half.weights.join(', ')}}`}</span>
      </h3>
      <div className={styles.sumsLabel} data-viz-text="label" style={LABEL_FONT}>
        {letter} = subset sums{half.sums !== null && ` (${half.sums.length})`}
        {half.sorted && ', sorted'}
      </div>
      {/* Every half keeps the room of all its 2^k sums (invisible until built), so the drawing keeps its height. */}
      {half.sums === null ? (
        <div className={styles.unbuilt}>
          <ul className={styles.chips} aria-hidden="true" style={hidden}>
            {Array.from({ length: 2 ** half.weights.length }, (_, i) => (
              <li key={i} className={styles.chip} data-viz-text="value" style={VALUE_FONT}>0</li>
            ))}
          </ul>
          <div className={styles.empty} data-viz-text="note">not built yet</div>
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
              data-viz-text="value"
              style={VALUE_FONT}
            >
              {chip.text}
            </li>
          ))}
          {Array.from({ length: 2 ** half.weights.length - half.sums.length }, (_, i) => (
            <li key={`spare-${i}`} className={styles.chip} aria-hidden="true" data-viz-text="value" style={{ ...VALUE_FONT, ...hidden }}>0</li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Two halves of subset sums, the sort of R, and the binary search that matches each s of L against it. */
export default function MeetRenderer({ view }: { view: MeetView }) {
  const { cap, left, right, target, best, note } = view;
  const halves = [left, right].map((h) => ({ count: 2 ** h.weights.length, chars: String(h.weights.reduce((x, y) => x + y, 0)).length }));
  const scales = useWrapFill((f, width) => meetHeightAt(halves, f, textAt(f), width), { smallestPx: LABEL_BASE, largestPx: VALUE_BASE, minFit: 0.7 });
  return (
    <div className={styles.root} style={fillVars(scales) as CSSProperties}>
      <dl className={styles.facts}>
        <div>
          <dt data-viz-text="label" style={LABEL_FONT}>cap</dt>
          <dd data-viz-text="label" style={TITLE_FONT}>{cap}</dd>
        </div>
        <div>
          <dt data-viz-text="label" style={LABEL_FONT}>cap - s</dt>
          <dd data-testid="meet-target" data-viz-text="label" style={TITLE_FONT}>{target ?? '-'}</dd>
        </div>
        <div>
          <dt data-viz-text="label" style={LABEL_FONT}>best</dt>
          <dd data-testid="meet-best" data-viz-text="label" style={TITLE_FONT}>{best ?? '-'}</dd>
        </div>
      </dl>
      {note !== null ? (
        <p className={styles.note} data-testid="meet-note" data-viz-text="note">
          {note}
        </p>
      ) : (
        <p className={styles.note} aria-hidden="true" data-viz-text="note">{'\u00a0'}</p>
      )}
      <Half half={left} letter="L" />
      <Half half={right} letter="R" />
    </div>
  );
}
