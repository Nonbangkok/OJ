import type { CSSProperties } from 'react';
import { vizFont } from '../../motion';
import { fillVars, roleSize, useWrapFill } from '../dp-search/fill';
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

/**
 * Text roles (motion/text.ts): an array value is a 16px value (40% of its 2.5rem cell), the answers, the chips' values
 * and the outputs 14px values; the pointer, the indices, the pop tags, the row names and the structure's ends are 12px
 * labels (the structure's name 13px); "empty" and "none yet" are notes (13px at every size).
 */
const CELL_BASE = 16;
const VALUE_BASE = 14;
const LABEL_BASE = 12;
const NAME_BASE = 13;
const CELL_FONT = vizFont(CELL_BASE);
const VALUE_FONT = vizFont(VALUE_BASE);
const LABEL_FONT = vizFont(LABEL_BASE);
const NAME_FONT = vizFont(NAME_BASE);
/** The text scale at box scale `f`, as useWrapFill clamps it for these bases. */
const textAt = (f: number) => Math.min(26 / CELL_BASE, Math.max(11 / LABEL_BASE, f));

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
  const label = roleSize.label(LABEL_BASE, t);
  const name = roleSize.label(NAME_BASE, t);
  const value = roleSize.value(VALUE_BASE, t);
  const tag = Math.max(16 * f, label * LINE);
  const inner = width - 16 * f;
  let h = 32 * f + tag + 40 * f + 2 * f + label * LINE + tag;
  h += d.answers * (4 * f + Math.max(24 * f, value * LINE) + 2 + 4 * f + label * LINE);
  const chipW = Math.max(32 * f, 3 * value * CHAR) + 12 * f + 4;
  const chipH = 4 * f + 4 + (value + label) * LINE;
  const structLines = lines(3 * name * CHAR + 6 * f + 6 * label * CHAR + 6 * f, Math.max(1, d.chips) + 1, chipW, 6 * f, inner);
  h += 12 * f + structLines * chipH + (structLines - 1) * 6 * f;
  if (d.queue) {
    h += 10 * f + 4 * f + label * LINE;
    const outW = Math.max(28 * f, 3 * value * CHAR) + 12 * f + 4;
    const outH = 4 * f + 4 + value * LINE;
    const outLines = lines(3 * name * CHAR + 6 * f, Math.max(1, d.outputs), outW, 6 * f, inner);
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
  const scales = useWrapFill((f, width) => monoHeightAt(dims, f, textAt(f), width), {
    smallestPx: LABEL_BASE,
    largestPx: CELL_BASE,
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
              <div className={styles.tag} data-viz-text="label" style={LABEL_FONT}>
                {i === current && <span className={styles.pointer} data-motion-key="ptr-i">i</span>}
              </div>
              <div className={styles.cell} data-testid="mono-cell" data-state={stateOf(i)} data-motion-key={`cell-${i}`} data-motion-value={stateOf(i)} data-viz-text="value" style={CELL_FONT}>{v}</div>
              <div className={styles.index} data-viz-text="label" style={LABEL_FONT}>{i}</div>
              <div className={styles.tag} data-testid="mono-pop" data-viz-text="label" style={LABEL_FONT}>{popped.includes(i) ? poppedLabel : ''}</div>
              {rowsOfAnswers.map((row) => (
                <div
                  key={row.label}
                  className={styles.answer}
                  data-testid="mono-answer"
                  data-set={row.values[i] !== null ? 'yes' : 'no'}
                  data-motion-key={`answer-${row.label}-${i}`}
                  data-motion-value={String(row.values[i] ?? '')}
                  data-viz-text="value"
                  style={VALUE_FONT}
                >
                  {row.values[i] === null ? '' : row.values[i]}
                </div>
              ))}
            </div>
          );
        })}
      </div>
      {rowsOfAnswers.map((row) => (
        <div key={row.label} className={styles.rowLabel} data-viz-text="label" style={LABEL_FONT}>{row.label}</div>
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
        <div className={styles.rowLabel} data-testid="mono-window" data-viz-text="label" style={LABEL_FONT}>
          window [{window[0]}, {window[1]}]
        </div>
      ) : (
        reserve?.window && (
          <div className={styles.rowLabel} aria-hidden="true" data-viz-text="label" style={{ ...LABEL_FONT, ...hidden }}>
            window [0, 0]
          </div>
        )
      )}
      <div className={styles.struct} data-testid="mono-struct" data-kind={structKind}>
        <span className={styles.structName} data-viz-text="label" style={NAME_FONT}>{structName}</span>
        <span className={styles.end} data-viz-text="label" style={LABEL_FONT}>{structKind === 'stack' ? 'bottom' : 'front'}</span>
        {struct.length === 0 && <span className={styles.empty} data-viz-text="note">empty</span>}
        {struct.map((idx, p) => (
          <span key={`${idx}`} className={styles.chip} data-testid="mono-chip" data-top={p === struct.length - 1 ? 'yes' : 'no'} data-motion-key={`chip-${idx}`}>
            <b data-viz-text="value" style={VALUE_FONT}>{a[idx]}</b>
            <i data-viz-text="label" style={LABEL_FONT}>{idx}</i>
          </span>
        ))}
        <span className={styles.end} data-viz-text="label" style={LABEL_FONT}>{structKind === 'stack' ? 'top' : 'back'}</span>
        {/* The room of the fullest structure of the trace, after its end label: the row wraps the same on every step. */}
        {Array.from({ length: spareChips }, (_, i) => (
          <span key={`spare-${i}`} className={styles.chip} aria-hidden="true" style={hidden}>
            <b data-viz-text="value" style={VALUE_FONT}>0</b>
            <i data-viz-text="label" style={LABEL_FONT}>0</i>
          </span>
        ))}
      </div>
      {outputs && (
        <div className={styles.outputs} data-testid="mono-outputs">
          <span className={styles.structName} data-viz-text="label" style={NAME_FONT}>max</span>
          {outputs.length === 0 && <span className={styles.empty} data-viz-text="note">none yet</span>}
          {outputs.map((o, p) => (
            <span key={p} className={styles.out} data-motion-key={`out-${p}`} data-viz-text="value" style={VALUE_FONT}>{o}</span>
          ))}
          {Array.from({ length: spareOutputs }, (_, i) => (
            <span key={`spare-${i}`} className={styles.out} aria-hidden="true" data-viz-text="value" style={{ ...VALUE_FONT, ...hidden }}>0</span>
          ))}
        </div>
      )}
    </div>
  );
}
