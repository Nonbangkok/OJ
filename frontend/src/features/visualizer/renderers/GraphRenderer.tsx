import { useId } from 'react';
import { FitSvg, textScaleBounds, vizFont } from '../motion';
import { LAYOUT_HI, LAYOUT_LO } from './graphLayout';
import styles from './GraphRenderer.module.css';

export type GraphNodeState = 'idle' | 'frontier' | 'settled' | 'current';
export type GraphEdgeState = 'idle' | 'active' | 'tree';

export interface GraphView {
  /** x, y in [0, 1], normally within graphLayout's [LAYOUT_LO, LAYOUT_HI] box, which fills the drawing. */
  nodes: { id: number; x: number; y: number; label: string; state: GraphNodeState }[];
  edges: { u: number; v: number; w: number; state: GraphEdgeState }[];
  directed: boolean;
}

/**
 * Drawing units. 400 wide renders at ~0.8 on a 320px phone (14px labels stay ~11px) and fills the
 * desktop canvas; wider than tall to match it.
 */
const W = 400;
const H = 380;
const R = 18;
const NODE_FONT = 15;
const LABEL_FONT = 14;
/** The dist label's baseline sits this far below the node centre. */
const DIST_DY = R + 14;
/**
 * Margins around the node box: parallel lanes bulge up to LANE_BUDGET / 2 past a border node and their
 * weights must stay half a label height inside; the bottom also holds the dist label under the node.
 */
const PAD_X = 34;
const PAD_TOP = 34;
const PAD_BOTTOM = DIST_DY + 6;
const LOOP = 26;
const LANE = 30;
/** Parallel lanes (and self-loop growth) share a fixed budget so apexes and labels stay on the canvas. */
const LANE_BUDGET = 48;
const LOOP_STEP = 12;
const LOOP_BUDGET = 24;
/** CSS px per unit: text stays between 11px (14px labels) and 28px (15px ids); the root's padding is kept free. */
const FIT = { ...textScaleBounds(LABEL_FONT, NODE_FONT), insetX: 16, insetY: 24 };
/** Node ids are values, edge weights and distances labels (text roles, motion/text.ts). */
const NODE_STYLE = vizFont(NODE_FONT);
const LABEL_STYLE = vizFont(LABEL_FONT);
const EDGE_STATES: GraphEdgeState[] = ['idle', 'active', 'tree'];

interface Geometry {
  d: string;
  lx: number;
  ly: number;
}

/** Shortens a segment end so it stops at the node circle instead of its centre. */
function toward(from: [number, number], to: [number, number], by: number): [number, number] {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const len = Math.hypot(dx, dy) || 1;
  return [from[0] + (dx / len) * by, from[1] + (dy / len) * by];
}

function edgeGeometry(
  a: [number, number],
  b: [number, number],
  lane: number,
  canonical: 1 | -1,
  selfIndex: number,
  selfCount: number,
): Geometry {
  if (a[0] === b[0] && a[1] === b[1] && selfIndex >= 0) {
    // Self-loop: a teardrop pointing towards the middle of the canvas, away from the nearest border.
    // Further loops on the same node grow outwards, within a fixed extra budget so they stay on the canvas.
    const grow = Math.min(LOOP_STEP, LOOP_BUDGET / Math.max(1, selfCount - 1));
    const reach = LOOP + selfIndex * grow;
    const [x, y] = a;
    let ux = W / 2 - x;
    let uy = H / 2 - y;
    const ul = Math.hypot(ux, uy);
    if (ul < 1e-6) {
      ux = 0;
      uy = -1;
    } else {
      ux /= ul;
      uy /= ul;
    }
    const px = -uy;
    const py = ux;
    const at = (along: number, across: number): string => `${x + ux * along + px * across} ${y + uy * along + py * across}`;
    return {
      d: `M ${at(R * 0.85, -R * 0.5)} C ${at(R + reach * 1.5, -reach)} ${at(R + reach * 1.5, reach)} ${at(R * 0.85, R * 0.5)}`,
      lx: x + ux * (R + reach * 1.1 + 3),
      ly: y + uy * (R + reach * 1.1 + 3),
    };
  }
  const mx = (a[0] + b[0]) / 2;
  const my = (a[1] + b[1]) / 2;
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  // Perpendicular of the canonical (low id -> high id) direction, so u->v and v->u land on opposite sides.
  const nx = (-dy / len) * canonical;
  const ny = (dx / len) * canonical;
  const cx = mx + nx * lane * 2;
  const cy = my + ny * lane * 2;
  const start = toward(a, [cx, cy], R);
  const end = toward(b, [cx, cy], R + 2);
  return {
    d: lane === 0 ? `M ${start[0]} ${start[1]} L ${end[0]} ${end[1]}` : `M ${start[0]} ${start[1]} Q ${cx} ${cy} ${end[0]} ${end[1]}`,
    lx: mx + nx * lane,
    ly: my + ny * lane,
  };
}

/** Layout box [LAYOUT_LO, LAYOUT_HI] -> the drawing inside its margins. */
const unit = (v: number): number => Math.min(1, Math.max(0, (v - LAYOUT_LO) / (LAYOUT_HI - LAYOUT_LO)));
const toX = (x: number): number => PAD_X + unit(x) * (W - 2 * PAD_X);
const toY = (y: number): number => PAD_TOP + unit(y) * (H - PAD_TOP - PAD_BOTTOM);

export default function GraphRenderer({ view }: { view: GraphView }) {
  const { nodes, edges, directed } = view;
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const markerId = (state: GraphEdgeState) => `${uid}-arrow-${state}`;
  const point = (id: number): [number, number] => {
    const nd = nodes.find((x) => x.id === id);
    return nd ? [toX(nd.x), toY(nd.y)] : [W / 2, H / 2];
  };

  // Group edges by unordered endpoint pair (self-loops by node) so parallel edges get their own lane.
  const groups = new Map<string, number[]>();
  edges.forEach((e, i) => {
    const key = e.u === e.v ? `loop-${e.u}` : `${Math.min(e.u, e.v)}-${Math.max(e.u, e.v)}`;
    groups.set(key, [...(groups.get(key) ?? []), i]);
  });

  return (
    <div className={styles.root}>
      <FitSvg
        className={styles.svg}
        viewWidth={W}
        viewHeight={H}
        fit={FIT}
        role="img"
        aria-label={`Graph of ${nodes.length} nodes and ${edges.length} edges`}
      >
        {directed && (
          <defs>
            {EDGE_STATES.map((state) => (
              <marker
                key={state}
                id={markerId(state)}
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="7"
                markerHeight="7"
                orient="auto"
              >
                <path d="M 0 0 L 10 5 L 0 10 z" className={styles[`arrow_${state}`]} />
              </marker>
            ))}
          </defs>
        )}

        {edges.map((e, i) => {
          const key = e.u === e.v ? `loop-${e.u}` : `${Math.min(e.u, e.v)}-${Math.max(e.u, e.v)}`;
          const group = groups.get(key) as number[];
          const k = group.indexOf(i);
          const spacing = Math.min(LANE, LANE_BUDGET / Math.max(1, group.length - 1));
          const lane = e.u === e.v ? 0 : (k - (group.length - 1) / 2) * spacing;
          const geo = edgeGeometry(point(e.u), point(e.v), lane, e.u <= e.v ? 1 : -1, e.u === e.v ? k : -1, group.length);
          return (
            <g key={i} className={`${styles.edge} ${styles[`edge_${e.state}`]}`} data-testid="graph-edge" data-state={e.state} data-u={e.u} data-v={e.v}>
              <path d={geo.d} fill="none" markerEnd={directed ? `url(#${markerId(e.state)})` : undefined} />
              <text x={geo.lx} y={geo.ly} className={styles.weight} data-viz-text="label" style={LABEL_STYLE} textAnchor="middle" dominantBaseline="central" data-testid="graph-weight">
                {e.w}
              </text>
            </g>
          );
        })}

        {nodes.map((nd) => (
          <g
            key={nd.id}
            className={`${styles.node} ${styles[`node_${nd.state}`]}`}
            data-testid="graph-node"
            data-state={nd.state}
            data-id={nd.id}
          >
            {/* Motion: the node pulses when its state changes, its dist label when the distance does. */}
            <g data-motion-key={`node-${nd.id}`} data-motion-value={nd.state}>
              <circle cx={toX(nd.x)} cy={toY(nd.y)} r={R} />
              <text x={toX(nd.x)} y={toY(nd.y)} className={styles.nodeId} data-viz-text="value" style={NODE_STYLE} textAnchor="middle" dominantBaseline="central">
                {nd.id}
              </text>
            </g>
            <text
              x={toX(nd.x)}
              y={toY(nd.y) + DIST_DY}
              className={styles.dist}
              data-viz-text="label"
              style={LABEL_STYLE}
              textAnchor="middle"
              data-motion-key={`dist-${nd.id}`}
              data-motion-value={nd.label}
            >
              {nd.label}
            </text>
          </g>
        ))}
      </FitSvg>
    </div>
  );
}
