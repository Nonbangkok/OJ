import { useId, type CSSProperties } from 'react';
import { useFitScale, vizFont } from '../../motion';
import styles from './PointerRowRenderer.module.css';

export interface PointerRowView {
  values: number[];
  /** Labels under a cell; a pointer at index n (one past the end) sits on a dashed ghost cell. */
  pointers: { name: string; index: number }[];
  /** Inclusive [from, to], drawn as a bar under the cells; null (or to < from) draws none. */
  window: [number, number] | null;
  /** Cells that are ruled out. */
  dimmed: number[];
  /** Cells compared or written this step. */
  highlight: number[];
  /** Cells that answer the question. */
  result: number[];
  /** Short text over a cell, such as "+" for a cell entering the window. */
  badges: { index: number; text: string }[];
  /** One line under the row: the arithmetic of this step. */
  readout: string;
  /**
   * View only (withPointerRowReserve). `values`: the most values any step of the trace shows; the row's scale is set
   * by it, so it never zooms when the row shrinks. `slots`: the most slots (cells, plus the ghost cell) any step
   * shows; every step keeps that room, the slots it does not use invisible, so the row never re-centres when it
   * grows, shrinks (erase leaves the erased tail's room empty) or gains its ghost cell.
   */
  reserve?: { slots: number; values: number };
}

const slotsOf = (view: PointerRowView) => (view.pointers.some((p) => p.index >= view.values.length) ? view.values.length + 1 : view.values.length);

/** The room each step of a trace of these rows keeps, in step order (view only). */
export function pointerRowReserve(views: PointerRowView[]): { slots: number; values: number }[] {
  const values = Math.max(0, ...views.map((v) => v.values.length));
  const slots = Math.max(0, ...views.map(slotsOf));
  return views.map(() => ({ slots, values }));
}

/** Gives every step of a one-row trace its room (view only). */
export function withPointerRowReserve<V extends PointerRowView, S extends { view: V }>(steps: S[]): S[] {
  const reserve = pointerRowReserve(steps.map((s) => s.view));
  steps.forEach((step, i) => {
    step.view.reserve = reserve[i];
  });
  return steps;
}

export type CellState = 'result' | 'current' | 'window' | 'out' | 'idle';

export function cellState(view: PointerRowView, i: number): CellState {
  if (view.result.includes(i)) return 'result';
  if (view.highlight.includes(i)) return 'current';
  if (view.window && i >= view.window[0] && i <= view.window[1]) return 'window';
  if (view.dimmed.includes(i)) return 'out';
  return 'idle';
}

/**
 * Size at scale 1 (CSS px), matching PointerRowRenderer.module.css: a 2.75rem slot with a 0.25rem gap,
 * and the badge, cell, index, window bar, pointer and readout lines with the root's padding.
 */
export const POINTER_ROW = {
  SLOT_PX: 44,
  GAP_PX: 4,
  /** The narrowest a slot gets (1.6rem); a longer row scrolls in the canvas instead. */
  MIN_SLOT_PX: 25.6,
  /** The root's side padding, which does not scale. */
  PAD_X_PX: 16,
  HEIGHT_PX: 208,
  /**
   * HEIGHT_PX split for a drawing that stacks more under the row: GROW_PX grows with the row (padding, cell,
   * margins, window lane); LABELS_PX is the badge, index, pointer and readout lanes at their 16px label cap.
   */
  GROW_PX: 98,
  LABELS_PX: 128,
  /**
   * Cell values are 16px in a 40px cell (text roles: a value grows with the drawing to TEXT_MAX_PX, labels stop at
   * 16px). The row itself grows to 2x (80px cells, values capped at 26px): the owner asked for this row to fill its
   * canvas, and a value at a third of its cell still reads well.
   */
  MAX_SCALE: 2,
} as const;

/** Base sizes at fit 1 (motion/text.ts): the cell values, then the index, the pointer names and badges, the readout. */
const VALUE_FONT = vizFont(16);
const INDEX_FONT = vizFont(12);
const POINTER_FONT = vizFont(13);
const READOUT_FONT = vizFont(14);

/** The row's width at scale 1, with room for a ghost cell so the scale never changes within a trace. */
export function pointerRowNaturalWidth(n: number): number {
  const slots = n + 1;
  return slots * POINTER_ROW.SLOT_PX + (slots - 1) * POINTER_ROW.GAP_PX;
}

/**
 * One row of cells with pointer labels, a window bar, badges and a readout. As an entry's Renderer it
 * grows to fill the canvas. A row inside a bigger drawing passes `scale` (at most that size, narrower
 * only when the canvas is); compact rows keep `scale` (1 if none) and their slots share the width they are given. Motion: the cells, each pointer label, the window bar and the badges
 * carry `data-motion-key`, so pointers slide between cells and the bar moves and stretches.
 */
export default function PointerRowRenderer({
  view,
  compact = false,
  scale,
}: {
  view: PointerRowView;
  compact?: boolean | 'no-pointers';
  scale?: number;
}) {
  const { values, pointers, badges, readout, reserve } = view;
  const n = values.length;
  const used = slotsOf(view);
  const slots = Math.max(used, reserve?.slots ?? 0);
  // The scale follows the widest step's row (the ghost's room is always counted).
  const naturalN = Math.max(n, reserve?.values ?? 0);
  const scope = useId();
  const bounds = { min: POINTER_ROW.MIN_SLOT_PX / POINTER_ROW.SLOT_PX, insetX: POINTER_ROW.PAD_X_PX };
  const filled = useFitScale(pointerRowNaturalWidth(naturalN), POINTER_ROW.HEIGHT_PX, { ...bounds, max: POINTER_ROW.MAX_SCALE });
  // A row with a given scale keeps it, its slots narrowing only when the canvas is too narrow for it.
  const narrowed = useFitScale(pointerRowNaturalWidth(naturalN), POINTER_ROW.HEIGHT_PX, { ...bounds, max: scale ?? 1, axis: 'width' });
  const fit = compact ? (scale ?? 1) : scale === undefined ? filled : narrowed;
  const w = view.window;
  const bar = w && w[1] >= w[0] && w[0] < n ? { from: w[0], to: Math.min(w[1], n - 1) } : null;

  return (
    <div
      className={`${styles.root} ${compact ? styles.compact : ''} ${compact === 'no-pointers' ? styles.noPointers : ''}`}
      role="img"
      aria-label={`Array of ${n} values. ${readout}`}
      data-motion-scope={scope}
      style={{ '--viz-fit': fit, '--viz-fit-text': Math.max(1, fit) } as CSSProperties}
    >
      <div className={styles.row}>
        {Array.from({ length: slots }, (_, i) => {
          // A slot this step does not use (a reserved one): its room only, invisible and unkeyed.
          if (i >= used) {
            return (
              <div key={i} className={styles.slot} aria-hidden="true" style={{ visibility: 'hidden' }}>
                <div className={styles.badge} />
                <div className={styles.cell} />
                <div className={styles.index} data-viz-text="label" style={INDEX_FONT}>{i}</div>
                <div className={styles.windowLane} />
                <div className={styles.pointers} />
              </div>
            );
          }
          const ghost = i === n;
          const state = ghost ? 'idle' : cellState(view, i);
          return (
            <div key={i} className={styles.slot} data-index={i}>
              <div className={styles.badge}>
                {badges.filter((b) => b.index === i).map((b) => (
                  <span key={b.text} className={styles.badgeText} data-testid="cell-badge" data-motion-key={`badge-${i}-${b.text}`} data-viz-text="label" style={POINTER_FONT}>{b.text}</span>
                ))}
              </div>
              <div
                className={`${styles.cell} ${ghost ? styles.ghost : ''}`}
                data-testid={ghost ? 'ghost-cell' : 'cell'}
                data-state={state}
                data-motion-key={ghost ? 'ghost' : `cell-${i}`}
                data-motion-value={ghost ? undefined : String(values[i])}
                data-viz-text="value"
                style={VALUE_FONT}
              >
                {ghost ? '' : values[i]}
              </div>
              <div className={styles.index} data-viz-text="label" style={INDEX_FONT}>{i}</div>
              <div className={styles.windowLane}>
                {bar && bar.from === i && (
                  <div
                    className={styles.windowBar}
                    data-testid="window-bar"
                    data-from={bar.from}
                    data-to={bar.to}
                    data-motion-key="window"
                    style={{ '--viz-span': bar.to - bar.from + 1 } as CSSProperties}
                  />
                )}
              </div>
              <div className={styles.pointers}>
                {pointers.filter((p) => p.index === i).map((p) => (
                  <span
                    key={p.name}
                    className={`${styles.pointer} ${styles[`p_${p.name}`] ?? ''}`}
                    data-testid={`pointer-${p.name}`}
                    data-motion-key={`ptr-${p.name}`}
                    data-viz-text="label"
                    style={POINTER_FONT}
                  >
                    {p.name}
                  </span>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      {!compact && <div className={styles.readout} data-testid="readout" data-viz-text="label" style={READOUT_FONT}>{readout}</div>}
    </div>
  );
}
