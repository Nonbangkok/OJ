import type { CSSProperties } from 'react';
import { useFitScale, vizFont } from '../../motion';
import PointerRowRenderer, { POINTER_ROW, pointerRowNaturalWidth, type PointerRowView } from './PointerRowRenderer';
import styles from './MergeRenderer.module.css';

export interface MergeView {
  a: PointerRowView;
  b: PointerRowView;
  out: PointerRowView;
  readout: string;
}

/**
 * Size at scale 1 (CSS px), matching MergeRenderer.module.css and the compact rows of PointerRowRenderer. What
 * grows with the slots: a row with pointers is 46px (cell and margins), the output row 44px, the root's padding
 * 8px. The labels (index, pointer and readout lines, the name column) stop at 16px, so their room is an inset at
 * that size: NAME_PX across, LABELS_PX down, plus the rows' own fixed padding.
 */
export const MERGE_LAYOUT = { ROW_POINTERS_PX: 46, ROW_OUT_PX: 44, ROOT_PAD_PX: 8, LABELS_PX: 2 * 58 + 28 + 24, NAME_PX: 32, PAD_X_PX: 16 } as const;

/** The row names and the readout are labels (motion/text.ts). */
const NAME_FONT = vizFont(14);

/**
 * Three compact PointerRowRenderer rows: A with i, B with j, and the output so far. The rows share one
 * scale (the widest row, the output at its final length, decides it), passed to each compact row.
 */
export default function MergeRenderer({ view }: { view: MergeView }) {
  const total = view.a.values.length + view.b.values.length;
  const slots = Math.max(pointerRowNaturalWidth(total), pointerRowNaturalWidth(view.a.values.length), pointerRowNaturalWidth(view.b.values.length));
  const fit = useFitScale(slots, 2 * MERGE_LAYOUT.ROW_POINTERS_PX + MERGE_LAYOUT.ROW_OUT_PX + MERGE_LAYOUT.ROOT_PAD_PX, {
    min: POINTER_ROW.MIN_SLOT_PX / POINTER_ROW.SLOT_PX,
    max: POINTER_ROW.MAX_SCALE,
    insetX: MERGE_LAYOUT.PAD_X_PX + MERGE_LAYOUT.NAME_PX,
    insetY: MERGE_LAYOUT.LABELS_PX,
  });
  return (
    <div
      className={styles.root}
      role="group"
      aria-label={`Merging A and B. ${view.readout}`}
      style={{ '--merge-fit': fit, '--merge-text': Math.max(1, fit) } as CSSProperties}
    >
      {([['A', view.a], ['B', view.b], ['out', view.out]] as const).map(([name, row]) => (
        <section key={name} className={styles.row} data-testid={`merge-row-${name}`}>
          <h3 className={styles.name} data-viz-text="label" style={NAME_FONT}>{name}</h3>
          <div>
            <PointerRowRenderer view={row} compact={name === 'out' ? 'no-pointers' : true} scale={fit} />
          </div>
        </section>
      ))}
      <div className={styles.readout} data-testid="merge-readout" data-viz-text="label" style={NAME_FONT}>{view.readout}</div>
    </div>
  );
}
