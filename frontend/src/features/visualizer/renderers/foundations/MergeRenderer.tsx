import type { CSSProperties } from 'react';
import { useFitScale } from '../../motion';
import PointerRowRenderer, { POINTER_ROW, pointerRowNaturalWidth, type PointerRowView } from './PointerRowRenderer';
import styles from './MergeRenderer.module.css';

export interface MergeView {
  a: PointerRowView;
  b: PointerRowView;
  out: PointerRowView;
  readout: string;
}

/**
 * Size at scale 1 (CSS px), matching MergeRenderer.module.css and the compact rows of PointerRowRenderer:
 * a row with pointers is 92px, the output row 66px, plus the readout. The name column and the root's
 * padding do not scale with the slots, so they are insets.
 */
export const MERGE_LAYOUT = { ROW_POINTERS_PX: 92, ROW_OUT_PX: 66, READOUT_PX: 40, NAME_PX: 28, PAD_X_PX: 16, PAD_Y_PX: 16 } as const;

/**
 * Three compact PointerRowRenderer rows: A with i, B with j, and the output so far. The rows share one
 * scale (the widest row, the output at its final length, decides it); the rows' own CSS variables are
 * overridden from here because a compact row keeps scale 1 on its own.
 */
export default function MergeRenderer({ view }: { view: MergeView }) {
  const total = view.a.values.length + view.b.values.length;
  const slots = Math.max(pointerRowNaturalWidth(total), pointerRowNaturalWidth(view.a.values.length), pointerRowNaturalWidth(view.b.values.length));
  const fit = useFitScale(slots, 2 * MERGE_LAYOUT.ROW_POINTERS_PX + MERGE_LAYOUT.ROW_OUT_PX + MERGE_LAYOUT.READOUT_PX, {
    min: POINTER_ROW.MIN_SLOT_PX / POINTER_ROW.SLOT_PX,
    max: POINTER_ROW.MAX_SCALE,
    insetX: MERGE_LAYOUT.PAD_X_PX + MERGE_LAYOUT.NAME_PX,
    insetY: MERGE_LAYOUT.PAD_Y_PX,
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
          <h3 className={styles.name}>{name}</h3>
          <div>
            <PointerRowRenderer view={row} compact={name === 'out' ? 'no-pointers' : true} />
          </div>
        </section>
      ))}
      <div className={styles.readout} data-testid="merge-readout">{view.readout}</div>
    </div>
  );
}
