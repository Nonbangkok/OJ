import type { CSSProperties } from 'react';
import { fillVars, useFill } from '../dp-search/fill';
import styles from './MonoRenderer.module.css';

/** One step of a monotonic stack or deque: the array, the structure of indices, and what just left it. */
export interface MonoView {
  a: number[];
  /** The index i the loop is on. */
  current: number | null;
  /** Indices held by the structure, bottom / front first. */
  struct: number[];
  structName: string;
  structKind: 'stack' | 'deque';
  /** Indices that left the structure on this step. */
  popped: number[];
  /** Tag drawn under a popped cell, e.g. "pop" or "pop_back". */
  poppedLabel: string;
  /** A row of results aligned to the cells (nge[i]); null entries are not decided yet. */
  answers: { label: string; values: (number | null)[] } | null;
  /** Further result rows under `answers` (the right-hand R[i] next to L[i]). */
  moreAnswers?: { label: string; values: (number | null)[] }[];
  /** Inclusive window [i-k+1, i] for the queue. */
  window: [number, number] | null;
  /** Results printed so far (one per full window). */
  outputs: number[] | null;
}

/** Size at scale 1 (CSS px), matching MonoRenderer.module.css: 2.5rem cells 4px apart, then the structure's chips and the outputs. */
const SLOT_PX = 44;
const PAD_X_PX = 16;
const PAD_Y_PX = 32;
const COLUMN_PX = 16 + 40 + 16 + 16;
const ANSWER_PX = 28 + 20;
const WINDOW_PX = 24;
const STRUCT_PX = 12 + 40;
const OUTPUTS_PX = 12 + 28;

export default function MonoRenderer({ view }: { view: MonoView }) {
  const { a, current, struct, structName, structKind, popped, poppedLabel, answers, window, outputs } = view;
  const rowsOfAnswers = answers ? [answers, ...(view.moreAnswers ?? [])] : [];
  const n = a.length;
  const scales = useFill(
    {
      width: n * SLOT_PX - 4 + PAD_X_PX,
      height: PAD_Y_PX + COLUMN_PX + rowsOfAnswers.length * ANSWER_PX + (outputs ? WINDOW_PX + OUTPUTS_PX : 0) + STRUCT_PX,
    },
    { smallestPx: 12, largestPx: 16, minFit: 0.7 },
  );
  const bar = window && window[1] >= window[0] ? { from: window[0], to: Math.min(window[1], n - 1) } : null;
  const stateOf = (i: number): string => {
    if (popped.includes(i)) return 'popped';
    if (struct.includes(i)) return i === current ? 'current' : 'kept';
    return i === current ? 'current' : 'idle';
  };
  return (
    <div
      className={styles.root}
      role="img"
      aria-label={`Array of ${a.length} values and the ${structKind} ${structName} of indices`}
      style={{ ...fillVars(scales), '--mono-n': n } as CSSProperties}
    >
      <div className={styles.row}>
        {a.map((v, i) => {
          const inWindow = window !== null && i >= window[0] && i <= window[1];
          const outWindow = window !== null && !inWindow;
          return (
            <div key={i} className={styles.slot} data-index={i} data-window={inWindow ? 'in' : outWindow ? 'out' : undefined}>
              <div className={styles.tag}>
                {i === current && <span className={styles.pointer} data-motion-key="ptr-i">i</span>}
              </div>
              <div className={styles.cell} data-testid="mono-cell" data-state={stateOf(i)} data-motion-key={`cell-${i}`} data-motion-value={stateOf(i)}>{v}</div>
              <div className={styles.index}>{i}</div>
              <div className={styles.tag} data-testid="mono-pop">{popped.includes(i) ? poppedLabel : ''}</div>
              {rowsOfAnswers.map((row) => (
                <div
                  key={row.label}
                  className={styles.answer}
                  data-testid="mono-answer"
                  data-set={row.values[i] !== null ? 'yes' : 'no'}
                  data-motion-key={`answer-${row.label}-${i}`}
                  data-motion-value={String(row.values[i] ?? '')}
                >
                  {row.values[i] === null ? '' : row.values[i]}
                </div>
              ))}
            </div>
          );
        })}
      </div>
      {rowsOfAnswers.map((row) => (
        <div key={row.label} className={styles.rowLabel}>{row.label}</div>
      ))}
      {outputs && (
        <div className={styles.windowLane}>
          {bar && (
            <span
              className={styles.windowBar}
              data-motion-key="window"
              style={{ left: `calc(${bar.from} * 2.75rem * var(--viz-fit, 1))`, width: `calc(${bar.to - bar.from + 1} * 2.75rem * var(--viz-fit, 1) - 0.25rem * var(--viz-fit, 1))` }}
            />
          )}
        </div>
      )}
      {window && (
        <div className={styles.rowLabel} data-testid="mono-window">
          window [{window[0]}, {window[1]}]
        </div>
      )}
      <div className={styles.struct} data-testid="mono-struct" data-kind={structKind}>
        <span className={styles.structName}>{structName}</span>
        <span className={styles.end}>{structKind === 'stack' ? 'bottom' : 'front'}</span>
        {struct.length === 0 && <span className={styles.empty}>empty</span>}
        {struct.map((idx, p) => (
          <span key={`${idx}`} className={styles.chip} data-testid="mono-chip" data-top={p === struct.length - 1 ? 'yes' : 'no'} data-motion-key={`chip-${idx}`}>
            <b>{a[idx]}</b>
            <i>{idx}</i>
          </span>
        ))}
        <span className={styles.end}>{structKind === 'stack' ? 'top' : 'back'}</span>
      </div>
      {outputs && (
        <div className={styles.outputs} data-testid="mono-outputs">
          <span className={styles.structName}>max</span>
          {outputs.length === 0 && <span className={styles.empty}>none yet</span>}
          {outputs.map((o, p) => (
            <span key={p} className={styles.out} data-motion-key={`out-${p}`}>{o}</span>
          ))}
        </div>
      )}
    </div>
  );
}
