import type { CSSProperties } from 'react';
import { textScaleBounds, useFitScale, vizFont } from '../../motion';
import styles from './ContainerRenderer.module.css';

export type CellState = 'idle' | 'new' | 'changed' | 'removed';

export interface ContainerCell {
  /** The key (map), the value (set) or the element (priority_queue). */
  label: string;
  /** Under the label: a map's count, say "x2". */
  sub: string | null;
  state: CellState;
}

export interface ContainerView {
  kind: 'map' | 'set' | 'priority_queue';
  /** The declaration the cells stand for, e.g. "map<long long, int> cnt". */
  title: string;
  /** Contents in the order the container keeps them: sorted keys, or pop order for a priority_queue. */
  cells: ContainerCell[];
  /** Tag over the first cell: begin() for a set or map, top() for a priority_queue. */
  firstTag: string;
  /** An iterator under a cell; index === cells.length means end(). */
  pointer: { name: string; index: number } | null;
  /** The input values still to be read: `current` is the one this step reads, earlier ones are done. */
  stream: { label: string; items: string[]; current: number | null; done: number } | null;
  /** What the program has printed so far, one entry per line. */
  output: string[];
  /**
   * View-only size: the most cells (end() included) the container holds at any step of the trace. The
   * drawing reserves room for them from the first step, so its scale does not change as it fills.
   */
  capacity?: number;
}

/**
 * Size at scale 1 (CSS px), matching ContainerRenderer.module.css: a 3.25rem slot with a 0.375rem gap. Down, what
 * grows with the drawing (HEIGHT_PX): the gaps between the rows, the stream's chips, the cells and the pointer lane's
 * margin. What does not (FIXED_PX): the title and the caveat (13px notes) and the label lanes (tags, pointers, the
 * output line), counted at their 16px label cap.
 */
export const CONTAINER_LAYOUT = {
  SLOT_PX: 52,
  GAP_PX: 6,
  HEIGHT_PX: 3 * 14 + 26 + 50,
  FIXED_PX: 20 + 3 * 22,
  CAVEAT_PX: 20,
  PAD_X_PX: 24,
  PAD_Y_PX: 32,
  MIN_SLOTS: 4,
} as const;

/** Text roles (motion/text.ts): the cells and the stream's chips hold values (15 and 13px at fit 1); the rest are labels or notes. */
const FIT = { ...textScaleBounds(12, 15), insetX: CONTAINER_LAYOUT.PAD_X_PX };
const CELL_FONT = vizFont(15);
const SUB_FONT = vizFont(12);
const CHIP_FONT = vizFont(13);
const LABEL_FONT = vizFont(12);
const POINTER_FONT = vizFont(13);

export default function ContainerRenderer({ view }: { view: ContainerView }) {
  const { cells, pointer, stream, output } = view;
  const ghost = pointer !== null && pointer.index >= cells.length;
  const slots = ghost ? cells.length + 1 : cells.length;
  // The tag belongs to the first element still in the container, never to a removed ghost.
  const firstLive = cells.findIndex((c) => c.state !== 'removed');
  const reserved = Math.max(view.capacity ?? 0, slots, CONTAINER_LAYOUT.MIN_SLOTS);
  const fit = useFitScale(reserved * (CONTAINER_LAYOUT.SLOT_PX + CONTAINER_LAYOUT.GAP_PX) - CONTAINER_LAYOUT.GAP_PX, CONTAINER_LAYOUT.HEIGHT_PX, {
    ...FIT,
    insetY: CONTAINER_LAYOUT.PAD_Y_PX + CONTAINER_LAYOUT.FIXED_PX + (view.kind === 'priority_queue' ? CONTAINER_LAYOUT.CAVEAT_PX : 0),
  });
  // A cell keeps its key while it is in the container (a priority_queue may repeat a value: the n-th copy keeps its own).
  const seen = new Map<string, number>();
  const cellKey = (label: string): string => {
    const k = seen.get(label) ?? 0;
    seen.set(label, k + 1);
    return `cell-${label}#${k}`;
  };

  return (
    <div className={styles.root} style={{ '--viz-fit': fit } as CSSProperties} role="img" aria-label={`${view.title} holding ${cells.length} ${cells.length === 1 ? 'element' : 'elements'}`}>
      <div className={styles.title} data-viz-text="note">
        {view.title}
      </div>
      {view.kind === 'priority_queue' && (
        <div className={styles.caveat} data-testid="container-caveat" data-viz-text="note">
          sorted view (pop order), not the heap&apos;s internal array
        </div>
      )}
      {stream && (
        <div className={styles.streamRow}>
          <span className={styles.rowLabel} data-viz-text="label" style={LABEL_FONT}>
            {stream.label}
          </span>
          {stream.items.map((item, k) => {
            const state = stream.current === k ? 'current' : k < stream.done ? 'done' : 'pending';
            return (
              <span key={k} className={`${styles.streamItem} ${styles[`stream_${state}`]}`} data-testid="container-stream" data-state={state} data-viz-text="value" style={CHIP_FONT}>
                {item}
              </span>
            );
          })}
        </div>
      )}
      <div className={styles.cells}>
        {cells.length === 0 && !ghost && (
          <div className={styles.empty} data-testid="container-empty" data-viz-text="label" style={POINTER_FONT}>
            empty
          </div>
        )}
        {Array.from({ length: slots }, (_, i) => {
          const isGhost = i === cells.length;
          const cell = isGhost ? null : cells[i];
          return (
            <div key={i} className={styles.slot}>
              <div className={styles.tag} data-motion-key={i === firstLive && !isGhost ? 'first-tag' : undefined} data-viz-text="label" style={LABEL_FONT}>
                {i === firstLive && !isGhost ? view.firstTag : ''}
              </div>
              {cell ? (
                <div
                  className={`${styles.cell} ${styles[`cell_${cell.state}`]}`}
                  data-testid="container-cell"
                  data-state={cell.state}
                  data-motion-key={cellKey(cell.label)}
                  data-motion-value={cell.sub ?? undefined}
                >
                  <span className={styles.cellLabel} data-viz-text="value" style={CELL_FONT}>
                    {cell.label}
                  </span>
                  {cell.sub !== null && (
                    <span className={styles.cellSub} data-viz-text="value" style={SUB_FONT}>
                      {cell.sub}
                    </span>
                  )}
                </div>
              ) : (
                <div className={`${styles.cell} ${styles.cell_end}`} data-testid="container-end" data-state="end" data-motion-key="end">
                  <span className={styles.cellLabel} data-viz-text="value" style={SUB_FONT}>
                    end()
                  </span>
                </div>
              )}
              <div className={styles.pointers}>
                {pointer !== null && pointer.index === i && (
                  <span className={styles.pointer} data-testid="container-pointer" data-motion-key="ptr" data-viz-text="label" style={POINTER_FONT}>
                    {pointer.name}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <div className={styles.outputRow}>
        <span className={styles.rowLabel} data-viz-text="label" style={LABEL_FONT}>
          output
        </span>
        <span className={styles.output} data-testid="container-output" data-viz-text="label" style={POINTER_FONT}>
          {output.length === 0 ? '-' : output.join(' | ')}
        </span>
      </div>
    </div>
  );
}
