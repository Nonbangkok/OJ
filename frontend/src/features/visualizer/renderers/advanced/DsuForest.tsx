import { FitSvg, textScaleBounds, vizFont } from '../../motion';
import styles from './DsuForest.module.css';

export interface DsuForestView {
  /** parent[x] for x = 1..n (index 0 is the unused slot of the C++ vector); a root has parent[x] === x. */
  parent: number[];
  /** Nodes find walked through this step. */
  path: number[];
  /** The root find reached this step, or the winner of a union. */
  root: number | null;
  /** Nodes whose parent pointer was rewritten this step (path compression or a union). */
  hot: number[];
  /**
   * View-only: the deepest any tree gets over the whole trace, so the drawing keeps one height (and fit) from step to
   * step and is no taller than the trace needs. Absent: room for three levels (FOREST_H).
   */
  depth?: number;
}

export const FOREST_W = 400;
/** The least viewBox height without a depth reserve; a tree deeper than this holds stretches it (see forestHeight). */
export const FOREST_H = 140;
export const FOREST_R = 13;
const MARGIN = 20;
/** A node's id is a value (text roles, motion/text.ts): 15 units, a little over half the circle, like the graph's ids. */
export const FOREST_FONT = 15;
const FONT_STYLE = vizFont(FOREST_FONT);
/** CSS px per unit: the ids between 11px (0.73) and TEXT_MAX_PX. */
export const FOREST_FIT = textScaleBounds(FOREST_FONT, FOREST_FONT);
const FIT = { ...FOREST_FIT, insetX: 16 };
/** Vertical distance between levels: never below two radii plus a gap, so circles on adjacent levels cannot touch. */
const MIN_GAP = 2 * FOREST_R + 4;
const MAX_GAP = 36;
/** The level gap a depth reserve gets: a little over MIN_GAP, so a compact forest leaves its room to the graph. */
const RESERVE_GAP = 32;
const PAD = FOREST_R + 4;

/** The deepest tree of the forest: 0 when every node is its own root. */
export const depthOfForest = (parent: number[]): number => {
  let deepest = 0;
  for (let x = 1; x < parent.length; x++) {
    let d = 0;
    for (let y = x; parent[y] !== y && d <= parent.length; y = parent[y]) d++;
    deepest = Math.max(deepest, d);
  }
  return deepest;
};

/**
 * viewBox height. With the trace's depth reserve: RESERVE_GAP per level it holds (at least one). Without: FOREST_H, or
 * taller when the deepest tree needs MIN_GAP per level (never for union by size on 12 nodes: depth <= 3).
 */
export function forestHeight(parent: number[], depth?: number): number {
  if (depth !== undefined) return 2 * PAD + Math.max(1, depth, depthOfForest(parent)) * RESERVE_GAP;
  return Math.max(FOREST_H, 2 * PAD + depthOfForest(parent) * MIN_GAP);
}

export interface ForestPlacement {
  id: number;
  x: number;
  y: number;
}

/** Tidy layout: leaves take consecutive slots left to right, a parent sits above the mean of its children. */
export function layoutForest(parent: number[], depth?: number): ForestPlacement[] {
  const n = parent.length - 1;
  const children: number[][] = Array.from({ length: n + 1 }, () => []);
  const roots: number[] = [];
  for (let x = 1; x <= n; x++) {
    if (parent[x] === x) roots.push(x);
    else children[parent[x]].push(x);
  }
  const slotOf = new Map<number, number>();
  const depthOf = new Map<number, number>();
  let leaves = 0;
  let maxDepth = 0;
  const place = (x: number, depth: number): number => {
    depthOf.set(x, depth);
    maxDepth = Math.max(maxDepth, depth);
    if (children[x].length === 0) {
      slotOf.set(x, leaves++);
      return slotOf.get(x) as number;
    }
    const slots = children[x].map((c) => place(c, depth + 1));
    const mid = (Math.min(...slots) + Math.max(...slots)) / 2;
    slotOf.set(x, mid);
    return mid;
  };
  for (const r of roots) place(r, 0);
  const slotW = Math.min(46, (FOREST_W - 2 * MARGIN) / Math.max(leaves, 8));
  const offset = (FOREST_W - leaves * slotW) / 2;
  const gap = Math.min(MAX_GAP, (forestHeight(parent, depth) - 2 * PAD) / Math.max(maxDepth, 1));
  const out: ForestPlacement[] = [];
  for (let x = 1; x <= n; x++) {
    out.push({
      id: x,
      x: offset + ((slotOf.get(x) as number) + 0.5) * slotW,
      y: PAD + (depthOf.get(x) as number) * gap,
    });
  }
  return out;
}

/** The DSU as the forest it is: one tree per group, child -> parent links, roots on the top row. */
export default function DsuForest({ view }: { view: DsuForestView }) {
  const { parent, path, root, hot } = view;
  const places = layoutForest(parent, view.depth);
  const height = forestHeight(parent, view.depth);
  const at = (id: number) => places[id - 1];
  const stateOf = (id: number): 'root' | 'path' | 'idle' => (id === root ? 'root' : path.includes(id) ? 'path' : 'idle');
  return (
    <div className={styles.root}>
      <FitSvg
        className={styles.svg}
        viewWidth={FOREST_W}
        viewHeight={height}
        fit={FIT}
        role="img"
        aria-label={`DSU forest of ${parent.length - 1} nodes`}
      >
        {places.map((p) =>
          parent[p.id] === p.id ? null : (
            <line
              key={`l${p.id}`}
              className={`${styles.link} ${hot.includes(p.id) ? styles.link_changed : ''}`}
              data-testid="dsu-link"
              data-state={hot.includes(p.id) ? 'changed' : 'idle'}
              data-motion-key={`link-${p.id}`}
              data-motion-value={hot.includes(p.id) ? 'changed' : 'idle'}
              x1={p.x}
              y1={p.y}
              x2={at(parent[p.id]).x}
              y2={at(parent[p.id]).y}
            />
          ),
        )}
        {places.map((p) => (
          <g
            key={p.id}
            className={`${styles.node} ${styles[`node_${stateOf(p.id)}`]}`}
            data-testid="dsu-node"
            data-state={stateOf(p.id)}
            data-id={p.id}
            data-top={parent[p.id] === p.id}
            // A node slides to its new place when a union or a compression moves it, and pulses when its role changes.
            data-motion-key={`node-${p.id}`}
            data-motion-value={stateOf(p.id)}
          >
            <circle cx={p.x} cy={p.y} r={FOREST_R} />
            <text x={p.x} y={p.y} data-viz-text="value" style={FONT_STYLE} textAnchor="middle" dominantBaseline="central">
              {p.id}
            </text>
          </g>
        ))}
      </FitSvg>
    </div>
  );
}
