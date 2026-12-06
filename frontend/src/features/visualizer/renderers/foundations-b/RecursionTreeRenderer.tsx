import { useEffect, useRef } from 'react';
import { FitSvg, textScaleBounds, vizFont } from '../../motion';
import styles from './RecursionTreeRenderer.module.css';

export type RecState = 'active' | 'waiting' | 'returned';

export interface RecNode {
  id: number;
  parent: number | null;
  /** First line of the box, e.g. "f(4)". */
  label: string;
  /** Second line: the returned value (or what the call printed); null until there is one. */
  value: string | null;
  /** The value in full when `value` is an abbreviation (it did not fit the box); shown as a tooltip and in the label. */
  full?: string | null;
  /** Text on the edge from the parent ("take" / "skip"), if any. */
  edge: string | null;
  /** active = the frame on top of the stack, waiting = deeper in the stack, returned = popped. */
  state: RecState;
  /** Column in leaf-slot units (a leaf takes one slot; a parent sits between its first and last child). */
  x: number;
  depth: number;
}

export interface RecursionView {
  /** Only the calls made so far; positions come from the finished tree, so nothing moves as it grows. */
  nodes: RecNode[];
  /** Leaf slots and levels of the finished tree. */
  cols: number;
  levels: number;
}

export const REC = {
  NODE_W: 84,
  NODE_H: 42,
  SLOT: 92,
  LEVEL: 72,
  PAD: 14,
  MIN_W: 280,
  LABEL_FONT: 13,
  VALUE_FONT: 12,
  /** Smallest font in the drawing; FIT (textScaleBounds) keeps it at 11px or more as rendered. */
  EDGE_FONT: 12,
  /** Average glyph width as a fraction of the font size. */
  GLYPH: 0.6,
} as const;

/**
 * CSS px per drawing unit: text stays between 11px (the 12-unit edge and value fonts; a wider tree scrolls
 * instead of shrinking further) and 28px. The root's padding is kept free.
 */
const FIT = { ...textScaleBounds(REC.EDGE_FONT, REC.LABEL_FONT), insetX: 16, insetY: 24 };
/** Text roles (motion/text.ts): a box's call and its value are values; the take / skip on an edge is a label. */
const LABEL_STYLE = vizFont(REC.LABEL_FONT);
const VALUE_STYLE = vizFont(REC.VALUE_FONT);
const EDGE_STYLE = vizFont(REC.EDGE_FONT);

/** Drawing size of a finished tree with `cols` leaf slots and `levels` levels; `cx(x)` / `cy(depth)` are box centres. */
export function recursionGeometry(cols: number, levels: number) {
  const treeW = Math.max(1, cols) * REC.SLOT;
  const W = Math.max(treeW + 2 * REC.PAD, REC.MIN_W);
  const H = Math.max(1, levels) * REC.LEVEL + 2 * REC.PAD - (REC.LEVEL - REC.NODE_H);
  return {
    W,
    H,
    cx: (x: number) => (W - treeW) / 2 + (x + 0.5) * REC.SLOT,
    cy: (depth: number) => REC.PAD + REC.NODE_H / 2 + depth * REC.LEVEL,
  };
}

/** How many characters of the value row fit a box at the value font (the module abbreviates anything longer). */
export const VALUE_CHARS = Math.floor((REC.NODE_W - 8) / (REC.VALUE_FONT * REC.GLYPH));

/** Squeeze text only when it would not fit the box, bounded by the box. */
function fit(text: string, font: number, width: number): { textLength?: number; lengthAdjust?: 'spacingAndGlyphs' } {
  return text.length * font * REC.GLYPH > width ? { textLength: width, lengthAdjust: 'spacingAndGlyphs' } : {};
}

export default function RecursionTreeRenderer({ view }: { view: RecursionView }) {
  const { nodes, cols, levels } = view;
  const { W, H, cx, cy } = recursionGeometry(cols, levels);
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const inner = REC.NODE_W - 8;
  const rootRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  // A tree wider than the canvas scrolls sideways; keep the running call in view (the root once everything has returned).
  useEffect(() => {
    const box = rootRef.current;
    const svg = svgRef.current;
    if (!box || !svg || nodes.length === 0) return;
    const focus = nodes.find((n) => n.state === 'active') ?? nodes[0];
    const scale = svg.getBoundingClientRect().width / W || 1;
    const left = recursionGeometry(cols, levels).cx(focus.x) * scale - box.clientWidth / 2;
    box.scrollLeft = Math.max(0, left);
  }, [nodes, cols, levels, W]);

  return (
    <div className={styles.root} ref={rootRef}>
      <FitSvg
        ref={svgRef}
        className={styles.svg}
        viewWidth={W}
        viewHeight={H}
        fit={FIT}
        role="img"
        aria-label={`Recursion tree with ${nodes.length} ${nodes.length === 1 ? 'call' : 'calls'}`}
      >
        {nodes.map((n) => {
          const p = n.parent === null ? undefined : byId.get(n.parent);
          if (!p) return null;
          const x1 = cx(p.x);
          const y1 = cy(p.depth) + REC.NODE_H / 2;
          const x2 = cx(n.x);
          const y2 = cy(n.depth) - REC.NODE_H / 2;
          // The label sits beside the edge, on the side the child lies, so sibling labels never meet.
          const side = x2 < x1 - 1 ? -1 : x2 > x1 + 1 ? 1 : 0;
          return (
            <g key={`e${n.id}`} data-testid="rec-edge">
              <line className={styles.edge} data-motion-key={`edge-${n.id}`} x1={x1} y1={y1} x2={x2} y2={y2} />
              {n.edge && (
                <text
                  className={styles.edgeLabel}
                  data-motion-key={`edge-label-${n.id}`}
                  x={x1 + (x2 - x1) * 0.55 + side * 5}
                  y={y1 + (y2 - y1) * 0.55}
                  data-viz-text="label"
                  style={EDGE_STYLE}
                  textAnchor={side < 0 ? 'end' : side > 0 ? 'start' : 'middle'}
                  dominantBaseline="central"
                >
                  {n.edge}
                </text>
              )}
            </g>
          );
        })}
        {nodes.map((n) => {
          const x = cx(n.x);
          const y = cy(n.depth);
          return (
            <g key={`n${n.id}`} className={`${styles.node} ${styles[`node_${n.state}`] ?? ''}`} data-testid="rec-node" data-state={n.state} data-id={n.id}>
              {n.full && n.full !== n.value && <title>{n.full}</title>}
              <rect x={x - REC.NODE_W / 2} y={y - REC.NODE_H / 2} width={REC.NODE_W} height={REC.NODE_H} rx={8} data-motion-key={`box-${n.id}`} data-motion-value={n.state} />
              <text className={styles.label} data-motion-key={`label-${n.id}`} x={x} y={y - 8} data-viz-text="value" style={LABEL_STYLE} textAnchor="middle" dominantBaseline="central" {...fit(n.label, REC.LABEL_FONT, inner)}>
                {n.label}
              </text>
              <text className={styles.value} x={x} y={y + 10} data-viz-text="value" style={VALUE_STYLE} textAnchor="middle" dominantBaseline="central" data-testid="rec-value" data-motion-key={`value-${n.id}`} data-motion-value={n.value ?? ''} {...fit(n.value ?? '', REC.VALUE_FONT, inner)}>
                {n.value ?? ''}
              </text>
            </g>
          );
        })}
      </FitSvg>
    </div>
  );
}
