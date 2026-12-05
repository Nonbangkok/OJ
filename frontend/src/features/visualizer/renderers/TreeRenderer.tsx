import { FitSvg, textScaleBounds, vizFont } from '../motion';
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

const R = 17;
/** Horizontal room per leaf: a node plus the gap to its neighbour. */
const SLOT = 2 * R + 5;
const LEVEL_GAP = 58;
const TOP = 40;
const NODE_FONT = 14;
const CELL_FONT = 13;
/** Average glyph width as a fraction of the font size, for fitting values into cells. */
const GLYPH = 0.6;
const INDEX_FONT = 13;
const MAX_CELL = 40;
/** A short array row still gets this much width, so 1-7 slots are not squeezed under a small tree. */
const MIN_ROW = 240;
const CELL_H = 28;
const PAD = 8;
const TMP = { x: PAD, y: 8, w: 104, h: 52 };
/**
 * CSS px per drawing unit: text stays between 11px (13px cells and indices; a narrower canvas scrolls
 * instead) and 28px (tmp's 16px value). The root's padding is kept free.
 */
const FIT = { ...textScaleBounds(Math.min(CELL_FONT, INDEX_FONT), NODE_FONT + 2), insetX: 16, insetY: 24 };
/** Node, tmp and cell values are values; "tmp" and the indices are labels (text roles, motion/text.ts). */
const NODE_STYLE = vizFont(NODE_FONT);
const TMP_VALUE_STYLE = vizFont(NODE_FONT + 2);
const CELL_STYLE = vizFont(CELL_FONT);
const INDEX_STYLE = vizFont(INDEX_FONT);

type SlotState = 'idle' | 'compare' | 'gap' | 'unused';

const levelOf = (i: number): number => Math.floor(Math.log2(i + 1));

/**
 * Motion keys for values: a value keeps its key (its text and which occurrence of that text it is) as
 * it moves between slots, so a sift shows values travelling. Node values and tmp share one namespace,
 * so the value held in tmp flies into the gap it is written to.
 */
function valueKeys(texts: (string | null)[], prefix: string): (string | undefined)[] {
  const seen = new Map<string, number>();
  return texts.map((t) => {
    if (t === null || t === '') return undefined;
    const k = seen.get(t) ?? 0;
    seen.set(t, k + 1);
    return `${prefix}${t}#${k}`;
  });
}

/** The drawing is sized from the levels the heap actually uses, not a fixed 31-node canvas. */
function layout(slotCount: number) {
  const levels = slotCount > 0 ? levelOf(slotCount - 1) + 1 : 1;
  const treeW = 2 ** (levels - 1) * SLOT;
  const cellW = Math.min(MAX_CELL, Math.max(treeW, MIN_ROW) / Math.max(1, slotCount));
  const rowW = cellW * slotCount;
  // The root sits in the middle, clear of the tmp box in the top-left corner.
  const W = Math.max(treeW + 2 * PAD, rowW + 2 * PAD, 2 * (TMP.x + TMP.w + 8 + R));
  const arrayTop = TOP + (levels - 1) * LEVEL_GAP + R + 30;
  const H = arrayTop + CELL_H + INDEX_FONT + 12;
  const nodeX = (i: number): number => {
    const level = levelOf(i);
    const pos = i + 1 - 2 ** level;
    return (W - treeW) / 2 + ((pos + 0.5) / 2 ** level) * treeW;
  };
  const nodeY = (i: number): number => TOP + levelOf(i) * LEVEL_GAP;
  return { W, H, cellW, rowX: (W - rowW) / 2, arrayTop, nodeX, nodeY };
}

export default function TreeRenderer({ view }: { view: HeapView }) {
  const { slots, size, gap, tmp, compare } = view;
  const { W, H, cellW, rowX, arrayTop, nodeX, nodeY } = layout(slots.length);

  const stateOf = (i: number): SlotState =>
    i === gap ? 'gap' : i >= size ? 'unused' : compare !== null && compare.includes(i) ? 'compare' : 'idle';
  const tmpCompared = gap !== null && compare !== null && compare.includes(gap);
  const tmpState = tmp === null ? 'empty' : 'held';
  const shown = slots.map((_, i) => i < size || i === gap);
  const nodeTexts = slots.map((v, i) => (shown[i] && v !== null ? String(v) : null));
  const nodeKeys = valueKeys([...nodeTexts, tmp === null ? null : String(tmp)], 'v-');
  const tmpKey = nodeKeys[slots.length];
  const cellKeys = valueKeys(slots.map((v, i) => (i < size && v !== null ? String(v) : null)), 'cv-');

  return (
    <div className={styles.root}>
      <FitSvg
        className={styles.svg}
        viewWidth={W}
        viewHeight={H}
        fit={FIT}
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
              <circle cx={nodeX(i)} cy={nodeY(i)} r={R} data-motion-key={`slot-${i}`} />
              <text x={nodeX(i)} y={nodeY(i)} className={styles.nodeValue} data-viz-text="value" style={NODE_STYLE} textAnchor="middle" dominantBaseline="central" data-motion-key={nodeKeys[i]}>
                {v ?? ''}
              </text>
            </g>
          );
        })}

        <g className={`${styles.tmpBox} ${styles[`tmp_${tmpState}`]}`} data-testid="heap-tmp" data-state={tmpState} data-compare={tmpCompared ? 'true' : 'false'}>
          <rect x={TMP.x} y={TMP.y} width={TMP.w} height={TMP.h} rx={6} />
          <text x={TMP.x + TMP.w / 2} y={TMP.y + 15} className={styles.tmpLabel} data-viz-text="label" style={INDEX_STYLE} textAnchor="middle" dominantBaseline="central">
            tmp
          </text>
          <text
            x={TMP.x + TMP.w / 2}
            y={TMP.y + 36}
            className={styles.tmpValue}
            data-viz-text="value"
            style={TMP_VALUE_STYLE}
            textAnchor="middle"
            dominantBaseline="central"
            data-testid="heap-tmp-value"
            data-motion-key={tmpKey}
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
              <text
                x={x + cellW / 2}
                y={arrayTop + CELL_H / 2}
                className={styles.cellValue}
                data-viz-text="value"
                style={CELL_STYLE}
                textAnchor="middle"
                dominantBaseline="central"
                textLength={squeeze ? cellW - 6 : undefined}
                lengthAdjust={squeeze ? 'spacingAndGlyphs' : undefined}
                data-motion-key={cellKeys[i]}
              >
                {text}
              </text>
              <text x={x + cellW / 2} y={arrayTop + CELL_H + INDEX_FONT + 2} className={styles.cellIndex} data-viz-text="label" style={INDEX_STYLE} textAnchor="middle">
                {i}
              </text>
            </g>
          );
        })}
      </FitSvg>
    </div>
  );
}
