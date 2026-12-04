import { layoutRootedTree, R } from './rootedTreeLayout';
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

const NODE_FONT = 14;
const LABEL_FONT = 13;
const LABEL_DY = R + 14;
const TAG_DY = R + 6;
/** On-screen px per drawing unit when the canvas has room; never smaller than MIN_SCALE (narrower scrolls sideways). */
const DISPLAY_SCALE = 1.25;
const MIN_SCALE = 0.85;

export default function RootedTreeRenderer({ view }: { view: RootedTreeView }) {
  const { parent, nodes, edges, caption } = view;
  const g = layoutRootedTree(parent);
  return (
    <div className={styles.root}>
      <svg
        className={styles.svg}
        viewBox={`0 0 ${g.W} ${g.H}`}
        width={g.W * DISPLAY_SCALE}
        height={g.H * DISPLAY_SCALE}
        style={{ minWidth: `${Math.round(g.W * MIN_SCALE)}px` }}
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
              x1={g.x[parent[id]]}
              y1={g.y[parent[id]]}
              x2={g.x[id]}
              y2={g.y[id]}
            />
          ) : null,
        )}
        {nodes.map((nd) => (
          <g key={nd.id} className={`${styles.node} ${styles[`node_${nd.state}`]}`} data-testid="tree-node" data-state={nd.state} data-id={nd.id}>
            <circle cx={g.x[nd.id]} cy={g.y[nd.id]} r={R} />
            <text x={g.x[nd.id]} y={g.y[nd.id]} className={styles.nodeId} fontSize={NODE_FONT} textAnchor="middle" dominantBaseline="central">
              {nd.id}
            </text>
            {nd.label !== '' && (
              <text x={g.x[nd.id]} y={g.y[nd.id] + LABEL_DY} className={styles.label} fontSize={LABEL_FONT} textAnchor="middle" data-testid="tree-label">
                {nd.label}
              </text>
            )}
            {nd.tag !== '' && (
              <text x={g.x[nd.id]} y={g.y[nd.id] - TAG_DY} className={styles.tag} fontSize={LABEL_FONT} textAnchor="middle" data-testid="tree-tag">
                {nd.tag}
              </text>
            )}
          </g>
        ))}
      </svg>
      {caption !== '' && <p className={styles.caption} data-testid="tree-caption">{caption}</p>}
    </div>
  );
}
