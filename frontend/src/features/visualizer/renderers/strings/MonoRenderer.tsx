import type { CSSProperties } from 'react';
import { fillVars, useWrapFill } from '../dp-search/fill';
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
  /**
   * View only (withMonoReserve): the most chips the structure and the most results the outputs hold on any step, and
   * whether a window is ever shown. Every step keeps their room (invisible while unused), so the drawing keeps its
   * size and never re-centres from step to step.
   */
  reserve?: { struct: number; outputs: number; window: boolean };
}

/** Gives every step of a trace the room of its fullest structure and outputs (view only). */
export function withMonoReserve<S extends { view: MonoView }>(steps: S[]): S[] {
  const reserve = {
    struct: Math.max(0, ...steps.map((s) => s.view.struct.length)),
    outputs: Math.max(0, ...steps.map((s) => s.view.outputs?.length ?? 0)),
    window: steps.some((s) => s.view.window !== null),
  };
  for (const step of steps) step.view.reserve = reserve;
  return steps;
}

const hidden = { visibility: 'hidden' } as const;

/**
 * Geometry at scale 1 (CSS px), matching MonoRenderer.module.css (which sets the line heights): `f` scales boxes
 * (--viz-fit), `t` text (--viz-fit-text, kept at 11px or more).
 */
const LINE = 1.2;
const CHAR = 0.6;

export interface MonoDims {
  n: number;
  answers: number;
  /** A queue: the window lane, its label and the outputs row. */
  queue: boolean;
  chips: number;
  outputs: number;
}

/** Lines a row of `count` boxes `w` wide (after a lead `first` wide) wraps to in `width`, `gap` apart. */
function lines(first: number, count: number, w: number, gap: number, width: number): number {
  let n = 1;
  let x = first;
  for (let i = 0; i < count; i += 1) {
    if (x > 0 && x + gap + w > width) {
      n += 1;
      x = w;
    } else x += (x > 0 ? gap : 0) + w;
  }
  return n;
}

/** The drawing's width at box scale `f`: the cells and the root's padding. */
export const monoWidthAt = (n: number, f: number): number => (n * 44 - 4 + 16) * f;

/** The drawing's height at box scale `f`, text scale `t`, in a canvas `width` wide. */
export function monoHeightAt(d: MonoDims, f: number, t: number, width: number): number {
  const text = (px: number) => px * t * LINE;
  const tag = Math.max(16 * f, text(12));
  const inner = width - 16 * f;
  let h = 32 * f + tag + 40 * f + 2 * f + text(12) + tag;
  h += d.answers * (4 * f + Math.max(24 * f, text(13)) + 2 + 4 * f + text(12));
  const chipW = Math.max(32 * f, 3 * 14 * t * CHAR) + 12 * f + 4;
  const chipH = 4 * f + 4 + text(14) + text(12);
  const structLines = lines(text(13) * 2 + 6 * f + 6 * 12 * t * CHAR + 6 * f, Math.max(1, d.chips) + 1, chipW, 6 * f, inner);
  h += 12 * f + structLines * chipH + (structLines - 1) * 6 * f;
  if (d.queue) {
    h += 10 * f + 4 * f + text(12);
    const outW = 28 * f + 12 * f + 4;
    const outH = 4 * f + 4 + 16 * LINE;
    const outLines = lines(3 * 13 * t * CHAR + 6 * f, Math.max(1, d.outputs), outW, 6 * f, inner);
    h += 12 * f + outLines * outH + (outLines - 1) * 6 * f;
  }
  return h;
}

export default function MonoRenderer({ view }: { view: MonoView }) {
  const { a, current, struct, structName, structKind, popped, poppedLabel, answers, window, outputs, reserve } = view;
  const rowsOfAnswers = answers ? [answers, ...(view.moreAnswers ?? [])] : [];
  const n = a.length;
  const dims: MonoDims = {
    n,
    answers: rowsOfAnswers.length,
    queue: outputs !== null,
    chips: Math.max(struct.length, reserve?.struct ?? 0),
    outputs: Math.max(outputs?.length ?? 0, reserve?.outputs ?? 0),
  };
  const textAt = (f: number) => Math.min(28 / 16, Math.max(11 / 12, f));
  const scales = useWrapFill((f, width) => monoHeightAt(dims, f, textAt(f), width), {
    smallestPx: 12,
    largestPx: 16,
    minFit: 0.7,
    widthAt: (f) => monoWidthAt(n, f),
  });
  const spareChips = dims.chips - struct.length;
  const spareOutputs = dims.outputs - (outputs?.length ?? 0);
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
      {window ? (
        <div className={styles.rowLabel} data-testid="mono-window">
          window [{window[0]}, {window[1]}]
        </div>
      ) : (
        reserve?.window && (
          <div className={styles.rowLabel} aria-hidden="true" style={hidden}>
            window [0, 0]
          </div>
        )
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
        {/* The room of the fullest structure of the trace, after its end label: the row wraps the same on every step. */}
        {Array.from({ length: spareChips }, (_, i) => (
          <span key={`spare-${i}`} className={styles.chip} aria-hidden="true" style={hidden}>
            <b>0</b>
            <i>0</i>
          </span>
        ))}
      </div>
      {outputs && (
        <div className={styles.outputs} data-testid="mono-outputs">
          <span className={styles.structName}>max</span>
          {outputs.length === 0 && <span className={styles.empty}>none yet</span>}
          {outputs.map((o, p) => (
            <span key={p} className={styles.out} data-motion-key={`out-${p}`}>{o}</span>
          ))}
          {Array.from({ length: spareOutputs }, (_, i) => (
            <span key={`spare-${i}`} className={styles.out} aria-hidden="true" style={hidden}>0</span>
          ))}
        </div>
      )}
    </div>
  );
}
