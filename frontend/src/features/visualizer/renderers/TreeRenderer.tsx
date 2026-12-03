import styles from './TreeRenderer.module.css';

export interface HeapView {
  /** The backing array, sized to the largest heap of the trace. `null` at `gap` and past `size`. */
  slots: (number | null)[];
  /** Number of slots that belong to the heap (mSize). */
  size: number;
  /** The empty slot tmp will be written back to; null outside a sift. */
  gap: number | null;
  /** The value held in tmp while the gap moves; null outside a sift. */
  tmp: number | null;
  /** Slot indices compared this step. When one of them is the gap, the comparison involves tmp. */
  compare: [number, number] | null;
  /** The operation being traced, e.g. "push 7" or "pop". */
  op: string;
}

const W = 800;
const R = 18;
const LEVEL_GAP = 58;
const TOP = 40;
const NODE_FONT = 12;
const CELL_FONT = 10;
/** Average glyph width as a fraction of the font size, for fitting values into cells. */
const GLYPH = 0.6;
const INDEX_FONT = 10;
const MAX_CELL = 48;
const CELL_H = 26;
const PAD = 12;
const TMP = { x: PAD, y: 12, w: 104, h: 48 };

type SlotState = 'idle' | 'compare' | 'gap' | 'unused';

const levelOf = (i: number): number => Math.floor(Math.log2(i + 1));
const nodeX = (i: number): number => {
  const level = levelOf(i);
  const pos = i + 1 - 2 ** level;
  return ((pos + 0.5) / 2 ** level) * W;
};
const nodeY = (i: number): number => TOP + levelOf(i) * LEVEL_GAP;

export default function TreeRenderer({ view }: { view: HeapView }) {
  const { slots, size, gap, tmp, compare } = view;
  const levels = slots.length > 0 ? levelOf(slots.length - 1) + 1 : 1;
  const arrayTop = TOP + (levels - 1) * LEVEL_GAP + R + 30;
  const H = arrayTop + CELL_H + INDEX_FONT + 14;
  const cellW = Math.min(MAX_CELL, (W - 2 * PAD) / Math.max(1, slots.length));
  const rowX = (W - cellW * slots.length) / 2;

  const stateOf = (i: number): SlotState =>
    i === gap ? 'gap' : i >= size ? 'unused' : compare !== null && compare.includes(i) ? 'compare' : 'idle';
  const tmpCompared = gap !== null && compare !== null && compare.includes(gap);
  const tmpState = tmp === null ? 'empty' : 'held';
  const shown = slots.map((_, i) => i < size || i === gap);

  return (
    <div className={styles.root}>
      <svg
        className={styles.svg}
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Binary heap of ${size} ${size === 1 ? 'element' : 'elements'}: ${view.op}`}
      >
        {slots.map((_, i) =>
          i > 0 && shown[i] && shown[(i - 1) >> 1] ? (
            <line
              key={`e${i}`}
              className={`${styles.edge} ${i === gap ? styles.edgeGap : ''}`}
              x1={nodeX((i - 1) >> 1)}
              y1={nodeY((i - 1) >> 1)}
              x2={nodeX(i)}
              y2={nodeY(i)}
            />
          ) : null,
        )}

        {slots.map((v, i) => {
          if (!shown[i]) return null;
          const state = stateOf(i);
          return (
            <g
              key={`n${i}`}
              className={`${styles.node} ${styles[`node_${state}`]} ${state === 'gap' ? styles.gap : ''}`}
              data-testid="heap-node"
              data-state={state}
              data-index={i}
            >
              <circle cx={nodeX(i)} cy={nodeY(i)} r={R} />
              <text x={nodeX(i)} y={nodeY(i)} className={styles.nodeValue} fontSize={NODE_FONT} textAnchor="middle" dominantBaseline="central">
                {v ?? ''}
              </text>
            </g>
          );
        })}

        <g className={`${styles.tmpBox} ${styles[`tmp_${tmpState}`]}`} data-testid="heap-tmp" data-state={tmpState} data-compare={tmpCompared ? 'true' : 'false'}>
          <rect x={TMP.x} y={TMP.y} width={TMP.w} height={TMP.h} rx={6} />
          <text x={TMP.x + TMP.w / 2} y={TMP.y + 14} className={styles.tmpLabel} fontSize={INDEX_FONT + 1} textAnchor="middle" dominantBaseline="central">
            tmp
          </text>
          <text
            x={TMP.x + TMP.w / 2}
            y={TMP.y + 33}
            className={styles.tmpValue}
            fontSize={NODE_FONT + 2}
            textAnchor="middle"
            dominantBaseline="central"
            data-testid="heap-tmp-value"
          >
            {tmp ?? ''}
          </text>
        </g>

        {slots.map((v, i) => {
          const state = stateOf(i);
          const x = rowX + i * cellW;
          const text = i < size ? String(v ?? '') : '';
          // Squeeze only when the value would not fit; the squeeze is bounded by the cell, never a smaller font.
          const squeeze = text.length * CELL_FONT * GLYPH > cellW - 2 - 2;
          return (
            <g
              key={`c${i}`}
              className={`${styles.cell} ${styles[`cell_${state}`]} ${state === 'gap' ? styles.gap : ''}`}
              data-testid="heap-cell"
              data-state={state}
              data-index={i}
            >
              <rect x={x + 1} y={arrayTop} width={cellW - 2} height={CELL_H} rx={3} />
              <text x={x + cellW / 2} y={arrayTop + CELL_H / 2} className={styles.cellValue} fontSize={CELL_FONT} textAnchor="middle" dominantBaseline="central" textLength={squeeze ? cellW - 6 : undefined} lengthAdjust={squeeze ? 'spacingAndGlyphs' : undefined}>
                {text}
              </text>
              <text x={x + cellW / 2} y={arrayTop + CELL_H + INDEX_FONT + 3} className={styles.cellIndex} fontSize={INDEX_FONT} textAnchor="middle">
                {i}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
