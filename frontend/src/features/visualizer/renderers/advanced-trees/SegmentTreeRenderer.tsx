import { useRef, type CSSProperties } from 'react';
import { FitSvg, fitScale, textScaleBounds, useCanvasSize, vizFont, type CanvasSize } from '../../motion';
import styles from './SegmentTreeRenderer.module.css';
import { useScrollActiveIntoView } from './useScrollActiveIntoView';

/**
 * blank: not built yet. idle: built, not touched by this operation. partial: the range overlaps [l, r] in part
 * (descended into). cover: inside [l, r] as a whole (its value is used). prune: outside [l, r] (skipped).
 * changed: this operation just wrote its value (or tag).
 */
export type SegState = 'blank' | 'idle' | 'partial' | 'cover' | 'prune' | 'changed';

export interface SegViewNode {
  v: number;
  l: number;
  r: number;
  depth: number;
  /** null until the node is built. */
  value: number | null;
  /** The lazy tag; null in a tree that has none. */
  lazy: number | null;
  state: SegState;
}

export interface SegView {
  n: number;
  /** Every node of the tree, parents first. */
  nodes: SegViewNode[];
  showLazy: boolean;
  /** The node whose call is executing this step. */
  active: number | null;
  /** [l, r] of the running operation, drawn as a bracket under the array. */
  range: [number, number] | null;
  /** A push(v) this step: the tag moves from `from` to its children. */
  pushed: { from: number; to: number[]; amount: number } | null;
  /** The real array when the code does not keep it (lazy propagation never updates its leaves in place). */
  actual: number[] | null;
  /** The operation being traced, e.g. "2 2 6" or "build". */
  label: string;
  /** The finished answer of a query. */
  result: number | null;
  /** Number positions and ranges from 0 (the bottom-up template is 0-indexed). */
  zeroBased?: boolean;
  /** Replaces the lines of the info block above the tree. */
  info?: string[];
  /** Replaces the bracket's text ("[l, r)" for the half-open bottom-up query). */
  rangeText?: string;
}

export const SLOT = 42;
export const PAD = 12;
/**
 * Text roles (motion/text.ts): a node's value and a cell of the actual array are values (15 units, about half of a
 * cell); a node's range and lazy tag, the index row, the bracket, a push amount and the row name are labels
 * (12 units). The info lines are labels too, at most 13px.
 */
export const VALUE_FONT = 15;
export const LABEL_FONT = 12;
export const INFO_FONT = 13;
const VALUE_STYLE = vizFont(VALUE_FONT);
const LABEL_STYLE = vizFont(LABEL_FONT);
const INFO_STYLE = vizFont(INFO_FONT);
export const MAX_W = 76;
export const INFO_H = 8;
export const LEVEL_GAP = 22;
export const MIN_W = 340;
const ROW_H = 28;
const GLYPH = 0.6;
/** Up to three info lines, line-height 1.45 (their room stays put from step to step). */
export const INFO_LINES = 3;
const INFO_LINE = 1.45;
const INFO_H_PX = Math.ceil(INFO_LINES * INFO_FONT * INFO_LINE);
/** Beside the drawing (a wide, short canvas), the info block is this wide, with a gap. */
export const INFO_SIDE_W = 176;
const INFO_SIDE_GAP = 16;
/**
 * CSS px per drawing unit: the largest that fits the canvas, the 12-unit labels at 11px or more (a wider tree
 * scrolls sideways inside the canvas) and the values at TEXT_MAX_PX at most. The root's padding (12px tall, 8px wide
 * each side) and the info block do not scale: it sits above the drawing, or beside it where that lets the drawing
 * grow (a wide, short canvas).
 */
const BOUNDS = textScaleBounds(LABEL_FONT, VALUE_FONT);
const FIT_STACK = { ...BOUNDS, insetX: 16, insetY: 24 + 4 + INFO_H_PX };
const FIT_SIDE = { ...BOUNDS, insetX: 16 + INFO_SIDE_W + INFO_SIDE_GAP, insetY: 24 };

/** Where the info block goes on this canvas (beside the drawing only when that makes it larger), and the fit. */
export function segPlacement(W: number, H: number, canvas: CanvasSize): { side: boolean; fit: typeof FIT_STACK } {
  if (!(canvas.width > 0) || canvas.phone) return { side: false, fit: FIT_STACK };
  const side = fitScale({ width: W, height: H }, canvas, FIT_SIDE) > fitScale({ width: W, height: H }, canvas, FIT_STACK);
  return { side, fit: side ? FIT_SIDE : FIT_STACK };
}

export const nodeHeight = (showLazy: boolean): number => (showLazy ? 50 : 38);

export function layout(view: Pick<SegView, 'n' | 'nodes' | 'showLazy' | 'actual'>) {
  const levels = Math.max(...view.nodes.map((nd) => nd.depth)) + 1;
  const nh = nodeHeight(view.showLazy);
  const W = Math.max(view.n * SLOT + 2 * PAD, MIN_W);
  const x0 = (W - view.n * SLOT) / 2;
  const treeTop = INFO_H;
  const rowTop = treeTop + levels * (nh + LEVEL_GAP) - LEVEL_GAP + 12;
  const actualTop = rowTop + LABEL_FONT + 6;
  const captionY = actualTop + ROW_H + LABEL_FONT + 3;
  const bracketTop = view.actual ? captionY + 6 : rowTop + LABEL_FONT + 8;
  const H = bracketTop + 8 + LABEL_FONT + 6;
  const cx = (nd: Pick<SegViewNode, 'l' | 'r'>): number => x0 + ((nd.l - 1 + nd.r) / 2) * SLOT;
  const top = (nd: Pick<SegViewNode, 'depth'>): number => treeTop + nd.depth * (nh + LEVEL_GAP);
  const width = (nd: Pick<SegViewNode, 'l' | 'r'>): number => Math.min(MAX_W, (nd.r - nd.l + 1) * SLOT - 4);
  return { W, H, x0, nh, cx, top, width, rowTop, actualTop, bracketTop, captionY };
}

const fit = (text: string, width: number, font: number) =>
  text.length * font * GLYPH > width ? { textLength: width, lengthAdjust: 'spacingAndGlyphs' as const } : {};

const rangeLabel = (nd: Pick<SegViewNode, 'l' | 'r'>, d = 0): string => (nd.l === nd.r ? `[${nd.l - d}]` : `[${nd.l - d},${nd.r - d}]`);

export default function SegmentTreeRenderer({ view }: { view: SegView }) {
  const { n, nodes, showLazy, active, range, pushed, actual } = view;
  const { W, H, x0, nh, cx, top, width, rowTop, actualTop, bracketTop, captionY } = layout(view);
  const byV = new Map(nodes.map((nd) => [nd.v, nd]));
  const d = view.zeroBased ? 1 : 0;
  const infoLines = view.info ?? [view.label, view.result !== null ? `result = ${view.result}` : ''];
  const rootRef = useRef<HTMLDivElement>(null);
  useScrollActiveIntoView(rootRef, view);
  const canvas = useCanvasSize();
  const placement = segPlacement(W, H, canvas);
  // The info lines are readouts (labels): never above INFO_FONT, so their room is fixed, and never above the values.
  const scale = fitScale({ width: W, height: H }, canvas, placement.fit);
  const infoFit = { '--viz-fit-text': Math.min(1, scale), minHeight: INFO_H_PX } as CSSProperties;

  return (
    <div className={`${styles.root} ${placement.side ? styles.side : ''}`} data-layout={placement.side ? 'side' : 'stack'}>
      <div className={styles.info} data-testid="seg-info" style={infoFit}>
        {infoLines.map((line, k) => (
          <div key={k} className={k === 0 ? styles.infoHead : styles.infoLine} data-viz-text="label" style={INFO_STYLE}>
            {line || '\u00a0'}
          </div>
        ))}
      </div>
      <div className={styles.scroller} ref={rootRef}>
      <FitSvg
        className={styles.svg}
        viewWidth={W}
        viewHeight={H}
        fit={placement.fit}
        role="img"
        aria-label={`${showLazy ? 'Lazy segment tree' : 'Segment tree'} over ${n} ${n === 1 ? 'element' : 'elements'}: ${view.label}`}
      >
        {nodes.map((nd) => {
          const parent = byV.get(Math.floor(nd.v / 2));
          if (nd.v === 1 || !parent) return null;
          const taken = nd.state !== 'blank' && nd.state !== 'idle';
          return (
            <line
              key={`e${nd.v}`}
              className={`${styles.edge} ${taken ? styles.edgeTaken : ''}`}
              data-taken={taken ? 'true' : 'false'}
              data-motion-key={`edge-${nd.v}`}
              data-motion-value={taken ? 'taken' : 'idle'}
              x1={cx(parent)}
              y1={top(parent) + nh}
              x2={cx(nd)}
              y2={top(nd)}
            />
          );
        })}

        {nodes.map((nd) => {
          const w = width(nd);
          const x = cx(nd) - w / 2;
          const y = top(nd);
          const isActive = nd.v === active;
          const value = nd.value === null ? '' : String(nd.value);
          return (
            <g
              key={`n${nd.v}`}
              className={`${styles.node} ${styles[`node_${nd.state}`]}`}
              data-testid="seg-node"
              data-state={nd.state}
              data-active={isActive ? 'true' : 'false'}
              data-v={nd.v}
            >
              {/* Motion: the one active ring slides (and resizes) to the node whose call runs; the box pulses with its state, the texts with their values. */}
              {isActive && <rect x={x - 4} y={y - 4} width={w + 8} height={nh + 8} rx={9} className={styles.ring} data-motion-key="ring" />}
              <rect x={x} y={y} width={w} height={nh} rx={6} className={styles.box} data-motion-key={`box-${nd.v}`} data-motion-value={nd.state} />
              <text x={cx(nd)} y={y + 13} textAnchor="middle" className={styles.range} data-viz-text="label" style={LABEL_STYLE} {...fit(rangeLabel(nd, d), w - 4, LABEL_FONT)}>
                {rangeLabel(nd, d)}
              </text>
              <text
                x={cx(nd)}
                y={y + 31}
                textAnchor="middle"
                className={styles.value}
                data-viz-text="value"
                style={VALUE_STYLE}
                data-motion-key={`value-${nd.v}`}
                data-motion-value={value}
                {...fit(value, w - 4, VALUE_FONT)}
              >
                {value}
              </text>
              {showLazy && (
                <text
                  x={cx(nd)}
                  y={y + 45}
                  textAnchor="middle"
                  className={nd.lazy ? styles.lazyOn : styles.lazyOff}
                  data-viz-text="label"
                  style={LABEL_STYLE}
                  data-testid="seg-lazy"
                  data-motion-key={`lazy-${nd.v}`}
                  data-motion-value={String(nd.lazy ?? 0)}
                  {...fit(`lz ${nd.lazy ?? 0}`, w - 4, LABEL_FONT)}
                >
                  {`lz ${nd.lazy ?? 0}`}
                </text>
              )}
            </g>
          );
        })}

        {pushed &&
          pushed.to.map((child) => {
            const from = byV.get(pushed.from);
            const to = byV.get(child);
            if (!from || !to) return null;
            const x1 = cx(from);
            const y1 = top(from) + nh;
            const x2 = cx(to);
            const y2 = top(to);
            const dx = x2 - x1;
            const dy = y2 - y1;
            const len = Math.hypot(dx, dy);
            const ux = dx / len;
            const uy = dy / len;
            const tipX = x2 - ux * 2;
            const tipY = y2 - uy * 2;
            const head = `${tipX},${tipY} ${tipX - ux * 9 - uy * 5},${tipY - uy * 9 + ux * 5} ${tipX - ux * 9 + uy * 5},${tipY - uy * 9 - ux * 5}`;
            return (
              <g key={`p${child}`} className={styles.push} data-testid="seg-push" data-to={child} data-motion-key={`push-${child}`}>
                <line x1={x1} y1={y1} x2={tipX} y2={tipY} />
                <polygon points={head} />
                <text x={(x1 + x2) / 2 + (child % 2 === 0 ? -8 : 8)} y={(y1 + y2) / 2 + 4} textAnchor={child % 2 === 0 ? 'end' : 'start'} className={styles.pushLabel} data-viz-text="label" style={LABEL_STYLE}>
                  {`+${pushed.amount}`}
                </text>
              </g>
            );
          })}

        {Array.from({ length: n }, (_, k) => {
          const x = x0 + k * SLOT;
          const inRange = range !== null && k + 1 >= range[0] && k + 1 <= range[1];
          return (
            <g key={`i${k}`} data-testid="seg-index" data-in-range={inRange ? 'true' : 'false'}>
              <text x={x + SLOT / 2} y={rowTop + LABEL_FONT} textAnchor="middle" className={inRange ? styles.indexOn : styles.index} data-viz-text="label" style={LABEL_STYLE}>
                {k + 1 - d}
              </text>
              {actual && (
                <g data-testid="seg-actual" className={styles.actual} data-motion-key={`actual-${k}`} data-motion-value={String(actual[k])}>
                  <rect x={x + 2} y={actualTop} width={SLOT - 4} height={ROW_H} rx={4} />
                  <text x={x + SLOT / 2} y={actualTop + ROW_H / 2 + 1} textAnchor="middle" dominantBaseline="central" data-viz-text="value" style={VALUE_STYLE} {...fit(String(actual[k]), SLOT - 8, VALUE_FONT)}>
                    {actual[k]}
                  </text>
                </g>
              )}
            </g>
          );
        })}

        {range && (
          <g data-testid="seg-range" className={styles.bracket}>
            {/* The bracket (a shape) stretches to the new range; its text slides to the middle of it. */}
            <path d={`M${x0 + (range[0] - 1) * SLOT + 3} ${bracketTop} v8 h${(range[1] - range[0] + 1) * SLOT - 6} v-8`} data-motion-key="bracket" />
            <text x={x0 + ((range[0] - 1 + range[1]) / 2) * SLOT} y={bracketTop + 8 + LABEL_FONT} textAnchor="middle" data-motion-key="bracket-text" data-viz-text="label" style={LABEL_STYLE}>
              {view.rangeText ?? `[${range[0] - d}, ${range[1] - d}]`}
            </text>
          </g>
        )}
        {actual && (
          <text x={PAD} y={captionY} className={styles.caption} data-viz-text="label" style={LABEL_STYLE}>
            actual a[i]
          </text>
        )}
      </FitSvg>
      </div>
    </div>
  );
}
