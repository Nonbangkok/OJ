import { FitSvg, textScaleBounds } from '../../motion';
import styles from './CallTreeRenderer.module.css';

/** hidden = not called yet (its place is kept so the drawing does not jump); open = waiting for its children. */
export type CallState = 'hidden' | 'current' | 'open' | 'done' | 'hit';

export interface CallNode {
  /** Parents come before their children; a node's children are drawn left to right in id order. */
  id: number;
  parent: number | null;
  label: string;
  /** Shown under the label once known, e.g. "= 5" or "memo 2". */
  value: string | null;
  state: CallState;
}

export type StripState = 'idle' | 'empty' | 'filled' | 'current' | 'range' | 'left' | 'right' | 'out';

export interface StripCell {
  index: string;
  text: string;
  state: StripState;
}

export interface CallTreeView {
  nodes: CallNode[];
  strip: { label: string; cells: StripCell[]; dividerBefore: number | null } | null;
  note: string | null;
}

export const SLOT = 64;
export const NODE_W = 58;
export const NODE_H = 40;
export const LEVEL_GAP = 62;
export const PAD = 10;
export const CELL_W = 34;
export const CELL_H = 28;
const TOP = 6;
const STRIP_GAP = 34;
const FONT = 13;
/** The root's padding and the note line above the svg: canvas px that do not scale. */
const INSET_X = 16;
const INSET_Y = 24 + 22;

export interface Layout {
  W: number;
  H: number;
  x: number[];
  y: number[];
  stripTop: number;
  stripX: number;
}

/** Leaves take consecutive slots, a parent sits over the middle of its children. Pure function of the node list. */
export function layoutCallTree(nodes: CallNode[], stripCells: number): Layout {
  const kids: number[][] = nodes.map(() => []);
  nodes.forEach((node) => {
    if (node.parent !== null) kids[node.parent].push(node.id);
  });
  const x: number[] = nodes.map(() => 0);
  const depth: number[] = nodes.map(() => 0);
  let slot = 0;
  let maxDepth = 0;
  const place = (id: number, d: number): void => {
    depth[id] = d;
    maxDepth = Math.max(maxDepth, d);
    if (kids[id].length === 0) {
      x[id] = (slot + 0.5) * SLOT;
      slot += 1;
      return;
    }
    kids[id].forEach((child) => place(child, d + 1));
    x[id] = (x[kids[id][0]] + x[kids[id][kids[id].length - 1]]) / 2;
  };
  nodes.forEach((node) => {
    if (node.parent === null) place(node.id, 0);
  });
  const treeW = Math.max(slot, 1) * SLOT;
  const stripW = stripCells * CELL_W;
  const W = Math.max(treeW, stripW) + 2 * PAD;
  const shift = PAD + (Math.max(treeW, stripW) - treeW) / 2;
  const treeBottom = TOP + maxDepth * LEVEL_GAP + NODE_H;
  const stripTop = treeBottom + STRIP_GAP;
  const H = stripCells > 0 ? stripTop + CELL_H + 36 : treeBottom + 8;
  return {
    W,
    H,
    x: x.map((v) => v + shift),
    y: depth.map((d) => TOP + d * LEVEL_GAP),
    stripTop,
    // Left-aligned under a wider tree: on a phone the drawing scrolls sideways and the strip stays in the first view.
    stripX: PAD,
  };
}

export default function CallTreeRenderer({ view }: { view: CallTreeView }) {
  const { nodes, strip, note } = view;
  const L = layoutCallTree(nodes, strip ? strip.cells.length : 0);
  const shown = nodes.filter((n) => n.state !== 'hidden').length;
  return (
    <div className={styles.root}>
      {note !== null && (
        <p className={styles.note} data-testid="tree-note">
          {note}
        </p>
      )}
      <FitSvg
        viewWidth={L.W}
        viewHeight={L.H}
        fit={{ ...textScaleBounds(FONT, FONT), insetX: INSET_X, insetY: note !== null ? INSET_Y : INSET_Y - 22 }}
        className={styles.svg}
        role="img"
        aria-label={`Call tree with ${shown} ${shown === 1 ? 'call' : 'calls'}`}
        fontSize={FONT}
      >
        {nodes.map((n) =>
          n.parent !== null && n.state !== 'hidden' ? (
            <line
              key={`e${n.id}`}
              data-motion-key={`edge-${n.id}`}
              className={`${styles.edge} ${n.state === 'hit' ? styles.edgeHit : ''}`}
              x1={L.x[n.parent]}
              y1={L.y[n.parent] + NODE_H}
              x2={L.x[n.id]}
              y2={L.y[n.id]}
            />
          ) : null,
        )}
        {nodes.map((n) =>
          n.state === 'hidden' ? null : (
            <g key={`n${n.id}`} className={`${styles.node} ${styles[`node_${n.state}`]}`} data-testid="call-node" data-state={n.state} data-id={n.id} data-motion-key={`call-${n.id}`} data-motion-value={`${n.state}:${n.value ?? ''}`}>
              <rect x={L.x[n.id] - NODE_W / 2} y={L.y[n.id]} width={NODE_W} height={NODE_H} rx={8} />
              <text className={styles.label} x={L.x[n.id]} y={L.y[n.id] + 16} textAnchor="middle">
                {n.label}
              </text>
              <text className={styles.value} x={L.x[n.id]} y={L.y[n.id] + 32} textAnchor="middle">
                {n.value ?? ''}
              </text>
            </g>
          ),
        )}
        {strip && (
          <g data-testid="tree-strip">
            <text className={styles.stripLabel} x={L.stripX} y={L.stripTop - 8}>
              {strip.label}
            </text>
            {strip.cells.map((cell, i) => (
              <g key={i} className={`${styles.cell} ${styles[`cell_${cell.state}`]}`} data-testid="strip-cell" data-state={cell.state} data-motion-key={`strip-${i}`} data-motion-value={`${cell.text}:${cell.state}`}>
                <rect x={L.stripX + i * CELL_W + 1} y={L.stripTop} width={CELL_W - 2} height={CELL_H} rx={4} />
                <text className={styles.cellText} x={L.stripX + i * CELL_W + CELL_W / 2} y={L.stripTop + CELL_H / 2} textAnchor="middle" dominantBaseline="central">
                  {cell.text}
                </text>
                <text className={styles.cellIndex} x={L.stripX + i * CELL_W + CELL_W / 2} y={L.stripTop + CELL_H + 14} textAnchor="middle">
                  {cell.index}
                </text>
                {(cell.state === 'left' || cell.state === 'right') && (
                  <text className={styles.cellSide} x={L.stripX + i * CELL_W + CELL_W / 2} y={L.stripTop + CELL_H + 29} textAnchor="middle" data-testid="strip-side">
                    {cell.state === 'left' ? 'L' : 'R'}
                  </text>
                )}
              </g>
            ))}
            {strip.dividerBefore !== null && (
              <line
                className={styles.divider}
                data-motion-key="divider"
                data-testid="strip-divider"
                x1={L.stripX + strip.dividerBefore * CELL_W}
                y1={L.stripTop - 6}
                x2={L.stripX + strip.dividerBefore * CELL_W}
                y2={L.stripTop + CELL_H + 4}
              />
            )}
          </g>
        )}
      </FitSvg>
    </div>
  );
}
