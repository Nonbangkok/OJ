import { useEffect, useRef } from 'react';
import { VISUALIZER } from '../../../../config/constants';
import { FitSvg, textScaleBounds, useCanvasSize, vizFont } from '../../motion';
import { LABEL_FONT, LABEL_GAP, layoutRootedTree, R, TAG_GAP } from './rootedTreeLayout';
import styles from './RootedTreeRenderer.module.css';

export type RootedNodeState = 'idle' | 'frontier' | 'current' | 'settled' | 'target' | 'result';
export type RootedEdgeState = 'idle' | 'active' | 'tree';

export interface RootedTreeView {
  /** parent[v] for v = 1..n (index 0 unused); 0 for the root, node 1. Fixes the drawing, so it stays the same all trace long. */
  parent: number[];
  /** One entry per node, in id order. `label` is drawn under the node, `tag` above it ("u", "v", "lca"). */
  nodes: { id: number; state: RootedNodeState; label: string; tag: string }[];
  /** One entry per node, in id order: the state of the edge between that node and its parent (the root's is ignored). */
  edges: RootedEdgeState[];
  /** A line under the drawing, e.g. what the labels mean. */
  caption: string;
}

/** Text roles (motion/text.ts): a node's id is a value (15 units, about half the circle); its label and tag are labels. */
export const NODE_FONT = 15;
const NODE_STYLE = vizFont(NODE_FONT);
const LABEL_STYLE = vizFont(LABEL_FONT);
const LABEL_DY = R + LABEL_GAP;
const TAG_DY = R + TAG_GAP;
/**
 * The caption under the drawing: a 13px note, line-height 1.4, and its 0.5rem gap. It is at most 40rem wide, where
 * the longest caption a tree entry has (about 85 characters, some 540px) takes one line; a narrower canvas keeps two.
 */
const CAPTION_MAX_W = 640;
const captionHeight = (canvasWidth: number): number => 8 + Math.ceil((canvasWidth - 16 >= CAPTION_MAX_W ? 1 : 2) * VISUALIZER.TEXT_NOTE_PX * 1.4);
/**
 * CSS px per drawing unit: the largest that fits the canvas, never so small that the 12-unit labels fall under 11px (a
 * bigger tree scrolls inside the canvas) and never so big that the ids pass TEXT_MAX_PX (labels stop at
 * TEXT_LABEL_MAX_PX on their own). The root's padding (12px tall, 8px wide on each side) and the caption do not scale.
 */
const BOUNDS = textScaleBounds(LABEL_FONT, NODE_FONT);

/** How far to scroll one axis so [start, end] sits inside [boxStart, boxEnd] (`block: 'nearest'`); 0 when it already does. */
export function nearestDelta(start: number, end: number, boxStart: number, boxEnd: number, margin: number): number {
  if (end - start + 2 * margin > boxEnd - boxStart) return start - margin - boxStart;
  if (start - margin < boxStart) return start - margin - boxStart;
  if (end + margin > boxEnd) return end + margin - boxEnd;
  return 0;
}

const SCROLL_MARGIN = 28;

export default function RootedTreeRenderer({ view }: { view: RootedTreeView }) {
  const { parent, nodes, edges, caption } = view;
  const g = layoutRootedTree(parent);
  const canvas = useCanvasSize();
  const fit = { ...BOUNDS, insetX: 16, insetY: 24 + captionHeight(canvas.width) };
  const rootRef = useRef<HTMLDivElement>(null);
  const activeId = nodes.find((nd) => nd.state === 'current')?.id ?? null;
  const layoutKey = parent.join(',');

  // Keep the node being processed in view inside this scroller only (never the window), when the node or the tree changes.
  useEffect(() => {
    const box = rootRef.current;
    if (!box || activeId === null) return;
    const el = box.querySelector(`[data-testid="tree-node"][data-id="${activeId}"]`);
    if (!el) return;
    const b = box.getBoundingClientRect();
    const n = el.getBoundingClientRect();
    const dy = nearestDelta(n.top, n.bottom, b.top, b.bottom, SCROLL_MARGIN);
    const dx = nearestDelta(n.left, n.right, b.left, b.right, SCROLL_MARGIN);
    if (dx === 0 && dy === 0) return;
    const smooth = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: no-preference)').matches;
    box.scrollTo({ top: box.scrollTop + dy, left: box.scrollLeft + dx, behavior: smooth ? 'smooth' : 'auto' });
  }, [activeId, layoutKey]);

  return (
    <div className={styles.root} ref={rootRef}>
      <FitSvg
        className={styles.svg}
        viewWidth={g.W}
        viewHeight={g.H}
        fit={fit}
        role="img"
        aria-label={`Rooted tree of ${nodes.length} ${nodes.length === 1 ? 'node' : 'nodes'}, root 1`}
      >
        {nodes.map(({ id }) =>
          id > 1 ? (
            <line
              key={`e${id}`}
              className={`${styles.edge} ${styles[`edge_${edges[id - 1]}`]}`}
              data-testid="tree-edge"
              data-state={edges[id - 1]}
              data-child={id}
              data-motion-key={`edge-${id}`}
              data-motion-value={edges[id - 1]}
              x1={g.x[parent[id]]}
              y1={g.y[parent[id]]}
              x2={g.x[id]}
              y2={g.y[id]}
            />
          ) : null,
        )}
        {nodes.map((nd) => (
          <g key={nd.id} className={`${styles.node} ${styles[`node_${nd.state}`]}`} data-testid="tree-node" data-state={nd.state} data-id={nd.id}>
            {/* Motion: the circle with its id pulses when the node's state changes; a label pulses when its text does, and a tag (u, v, lca) travels to the node that takes it. */}
            <g data-motion-key={`node-${nd.id}`} data-motion-value={nd.state}>
              <circle cx={g.x[nd.id]} cy={g.y[nd.id]} r={R} />
              <text x={g.x[nd.id]} y={g.y[nd.id]} className={styles.nodeId} data-viz-text="value" style={NODE_STYLE} textAnchor="middle" dominantBaseline="central">
                {nd.id}
              </text>
            </g>
            {nd.label !== '' && (
              <text
                x={g.x[nd.id]}
                y={g.y[nd.id] + LABEL_DY}
                className={styles.label}
                data-viz-text="label"
                style={LABEL_STYLE}
                textAnchor="middle"
                data-testid="tree-label"
                data-motion-key={`label-${nd.id}`}
                data-motion-value={nd.label}
              >
                {nd.label}
              </text>
            )}
            {nd.tag !== '' && (
              <text
                x={g.x[nd.id]}
                y={g.y[nd.id] - TAG_DY}
                className={styles.tag}
                data-viz-text="label"
                style={LABEL_STYLE}
                textAnchor="middle"
                data-testid="tree-tag"
                data-motion-key={`tag-${nd.tag}`}
              >
                {nd.tag}
              </text>
            )}
          </g>
        ))}
      </FitSvg>
      {caption !== '' && <p className={styles.caption} data-testid="tree-caption" data-viz-text="note">{caption}</p>}
    </div>
  );
}
