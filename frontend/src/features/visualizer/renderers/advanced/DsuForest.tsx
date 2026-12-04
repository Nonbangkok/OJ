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
}

export const FOREST_W = 400;
export const FOREST_H = 152;
export const FOREST_R = 12;
const MARGIN = 20;
const FONT = 14;

export interface ForestPlacement {
  id: number;
  x: number;
  y: number;
}

/** Tidy layout: leaves take consecutive slots left to right, a parent sits above the mean of its children. */
export function layoutForest(parent: number[]): ForestPlacement[] {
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
  const gap = Math.min(40, (FOREST_H - 2 * (FOREST_R + 4)) / Math.max(maxDepth, 1));
  const out: ForestPlacement[] = [];
  for (let x = 1; x <= n; x++) {
    out.push({
      id: x,
      x: offset + ((slotOf.get(x) as number) + 0.5) * slotW,
      y: FOREST_R + 4 + (depthOf.get(x) as number) * gap,
    });
  }
  return out;
}

/** The DSU as the forest it is: one tree per group, child -> parent links, roots on the top row. */
export default function DsuForest({ view }: { view: DsuForestView }) {
  const { parent, path, root, hot } = view;
  const places = layoutForest(parent);
  const at = (id: number) => places[id - 1];
  const stateOf = (id: number): 'root' | 'path' | 'idle' => (id === root ? 'root' : path.includes(id) ? 'path' : 'idle');
  return (
    <div className={styles.root}>
      <svg
        className={styles.svg}
        viewBox={`0 0 ${FOREST_W} ${FOREST_H}`}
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
          >
            <circle cx={p.x} cy={p.y} r={FOREST_R} />
            <text x={p.x} y={p.y} fontSize={FONT} textAnchor="middle" dominantBaseline="central">
              {p.id}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}
