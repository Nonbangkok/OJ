/**
 * Catalog-card illustrations for wave W7 advanced-b (registry/advanced-trees.ts). Static SVG, decorative
 * (aria-hidden), drawn with currentColor and --viz-* tokens; no emoji, no gradients.
 * See ../ADDING_AN_ALGORITHM.md.
 */

const CELL = 22;
const X0 = 12;

/** A Fenwick tree over 8 cells: each bar t[i] covers (i - lowbit(i), i]; the bars of one prefix query are drawn solid. */
export function FenwickTreeIllustration() {
  const bars = [
    { i: 1, level: 0 }, { i: 2, level: 1 }, { i: 3, level: 0 }, { i: 4, level: 2 },
    { i: 5, level: 0 }, { i: 6, level: 1 }, { i: 7, level: 0 }, { i: 8, level: 3 },
  ];
  // prefix(7) walks 7 -> 6 -> 4: the tokens match FenwickRenderer.module.css (.bar_visited, .bar rect).
  const walked = new Set([7, 6, 4]);
  const lowbit = (i: number) => i & -i;
  return (
    <svg viewBox="0 0 200 96" width="100%" height="100%" aria-hidden="true" focusable="false">
      <g fontSize="10" textAnchor="middle">
        {bars.map(({ i, level }) => {
          const lb = lowbit(i);
          const x = X0 + (i - lb) * CELL + 1;
          const w = lb * CELL - 2;
          const y = 62 - level * 14 - 12;
          const on = walked.has(i);
          return (
            <g key={i} style={{ color: on ? 'var(--viz-visited)' : 'var(--viz-muted)' }}>
              <rect x={x} y={y} width={w} height={11} rx={3} fill="none" stroke="currentColor" strokeWidth={on ? 2 : 1} />
              {lb >= 2 && <text x={x + w / 2} y={y + 8.5} style={{ fill: 'var(--text-muted)' }} fontSize="8">{`t${i}`}</text>}
            </g>
          );
        })}
        {Array.from({ length: 8 }, (_, k) => (
          <g key={k} style={{ color: 'var(--viz-muted)' }}>
            <rect x={X0 + k * CELL + 1} y={66} width={CELL - 2} height={16} rx={3} fill="none" stroke="currentColor" strokeWidth={1.5} />
            <text x={X0 + k * CELL + CELL / 2} y={78} style={{ fill: 'var(--text-primary)' }}>{k + 1}</text>
          </g>
        ))}
      </g>
    </svg>
  );
}

type NodeLook = 'idle' | 'partial' | 'cover' | 'prune';

/** Tokens and strokes as in SegmentTreeRenderer.module.css: partial = blue, cover = thick green, prune = dashed, faint. */
const LOOK: Record<NodeLook, { color: string; width: number; dash?: string; opacity?: number }> = {
  idle: { color: 'var(--viz-muted)', width: 1.5 },
  partial: { color: 'var(--viz-current)', width: 2 },
  cover: { color: 'var(--viz-visited)', width: 3.5 },
  prune: { color: 'var(--viz-muted)', width: 1.5, dash: '4 3', opacity: 0.6 },
};

interface TreeNode {
  x: number;
  y: number;
  w: number;
  look: NodeLook;
  text: string;
  parent?: number;
}

/** Draws a small tree of boxes: edges first, then nodes. `tag` adds a lazy-tag line under a node's text. */
function MiniTree({ nodes, tag }: { nodes: TreeNode[]; tag?: Record<number, string> }) {
  const H = tag ? 22 : 16;
  return (
    <svg viewBox="0 0 200 96" width="100%" height="100%" aria-hidden="true" focusable="false">
      <g stroke="var(--viz-muted)" strokeWidth={1}>
        {nodes.map((nd, k) =>
          nd.parent === undefined ? null : (
            <line
              key={k}
              x1={nodes[nd.parent].x}
              y1={nodes[nd.parent].y + H}
              x2={nd.x}
              y2={nd.y}
              style={nd.look === 'idle' || nd.look === 'prune' ? undefined : { stroke: 'var(--viz-current)', strokeWidth: 2 }}
            />
          ),
        )}
      </g>
      <g fontSize="9" textAnchor="middle">
        {nodes.map((nd, k) => {
          const look = LOOK[nd.look];
          return (
            <g key={k} style={{ color: look.color }} opacity={look.opacity}>
              <rect x={nd.x - nd.w / 2} y={nd.y} width={nd.w} height={H} rx={4} fill="none" stroke="currentColor" strokeWidth={look.width} strokeDasharray={look.dash} />
              <text x={nd.x} y={nd.y + 11} style={{ fill: 'var(--text-primary)' }} fontWeight={600}>{nd.text}</text>
              {tag?.[k] && <text x={nd.x} y={nd.y + 20} style={{ fill: 'var(--viz-frontier)' }} fontSize="8" fontWeight={700}>{tag[k]}</text>}
            </g>
          );
        })}
      </g>
    </svg>
  );
}

/** A query over [2, 5] on 4 leaves: the root is partial, one child is covered whole, the other is skipped. */
export function SegmentTreeIllustration() {
  const nodes: TreeNode[] = [
    { x: 100, y: 6, w: 34, look: 'partial', text: '1-4' },
    { x: 56, y: 38, w: 34, look: 'partial', text: '1-2' },
    { x: 144, y: 38, w: 34, look: 'cover', text: '3-4' },
    { x: 34, y: 72, w: 26, look: 'prune', text: '1', parent: 1 },
    { x: 78, y: 72, w: 26, look: 'cover', text: '2', parent: 1 },
    { x: 122, y: 72, w: 26, look: 'idle', text: '3', parent: 2 },
    { x: 166, y: 72, w: 26, look: 'idle', text: '4', parent: 2 },
  ];
  nodes[1].parent = 0;
  nodes[2].parent = 0;
  return <MiniTree nodes={nodes} />;
}

/** The same shape with lazy tags: a covered node holds "lz" and its children still show old values. */
export function LazyPropagationIllustration() {
  const nodes: TreeNode[] = [
    { x: 100, y: 3, w: 34, look: 'partial', text: '1-4' },
    { x: 56, y: 34, w: 34, look: 'cover', text: '1-2' },
    { x: 144, y: 34, w: 34, look: 'partial', text: '3-4' },
    { x: 122, y: 68, w: 26, look: 'cover', text: '3', parent: 2 },
    { x: 166, y: 68, w: 26, look: 'prune', text: '4', parent: 2 },
  ];
  nodes[1].parent = 0;
  nodes[2].parent = 0;
  return <MiniTree nodes={nodes} tag={{ 1: 'lz +5', 3: 'lz +5' }} />;
}

/** Range add: a +x at d[l] and a -x at d[r + 1] on the difference array; the sum of d up to i is a[i]. */
export function FenwickRangeAddIllustration() {
  const d = ['', '+3', '', '', '', '-3', ''];
  return (
    <svg viewBox="0 0 200 96" width="100%" height="100%" aria-hidden="true" focusable="false">
      <g fontSize="11" textAnchor="middle">
        {d.map((text, k) => (
          <g key={k} style={{ color: text === '' ? 'var(--viz-muted)' : text.startsWith('+') ? 'var(--viz-visited)' : 'var(--viz-result)' }}>
            <rect x={X0 + k * 24 + 1} y={30} width={22} height={22} rx={4} fill="none" stroke="currentColor" strokeWidth={text === '' ? 1.5 : 2.5} strokeDasharray={text.startsWith('-') ? '4 3' : undefined} />
            <text x={X0 + k * 24 + 12} y={45} style={{ fill: 'var(--text-primary)' }}>{text === '' ? '0' : text}</text>
          </g>
        ))}
        {[0, 3, 3, 3, 3, 0, 0].map((v, k) => (
          <text key={k} x={X0 + k * 24 + 12} y={78} style={{ fill: 'var(--viz-read)' }}>{v}</text>
        ))}
      </g>
      <path d="M 40 62 h 100" fill="none" stroke="currentColor" strokeWidth={1.5} style={{ color: 'var(--text-muted)' }} />
    </svg>
  );
}

/** The count tree: bars over compressed values with the kth descent hopping right over the cells that are too small. */
export function FenwickMedianIllustration() {
  const counts = [2, 1, 1, 1];
  const w = 36;
  const x0 = 28;
  return (
    <svg viewBox="0 0 200 96" width="100%" height="100%" aria-hidden="true" focusable="false">
      <g fontSize="11" textAnchor="middle">
        <g style={{ color: 'var(--viz-muted)' }}>
          <rect x={x0 + 1} y={14} width={4 * w - 2} height={18} rx={4} fill="none" stroke="currentColor" strokeWidth={1.5} />
          <text x={x0 + 2 * w} y={27} style={{ fill: 'var(--text-primary)' }}>5</text>
        </g>
        <g style={{ color: 'var(--viz-current)' }}>
          <rect x={x0 + 1} y={36} width={2 * w - 2} height={18} rx={4} fill="none" stroke="currentColor" strokeWidth={3} />
          <text x={x0 + w} y={49} style={{ fill: 'var(--text-primary)' }}>3</text>
        </g>
        <g style={{ color: 'var(--viz-visited)' }}>
          <rect x={x0 + 1} y={58} width={w - 2} height={18} rx={4} fill="none" stroke="currentColor" strokeWidth={2.5} />
          <text x={x0 + w / 2} y={71} style={{ fill: 'var(--text-primary)' }}>2</text>
        </g>
        {counts.map((c, k) => (
          <text key={k} x={x0 + k * w + w / 2} y={90} style={{ fill: 'var(--text-muted)' }} fontSize="9">{`${[1, 5, 7, 9][k]}`}</text>
        ))}
      </g>
    </svg>
  );
}

/** Bottom-up: the leaves at the bottom, l and r climbing; the right-child leaf l takes itself, the others wait for their parent. */
export function SegmentTreeBottomUpIllustration() {
  const nodes: TreeNode[] = [
    { x: 100, y: 6, w: 34, look: 'idle', text: '1' },
    { x: 56, y: 38, w: 34, look: 'idle', text: '2', parent: 0 },
    { x: 144, y: 38, w: 34, look: 'cover', text: '3', parent: 0 },
    { x: 34, y: 72, w: 26, look: 'idle', text: '4', parent: 1 },
    { x: 78, y: 72, w: 26, look: 'cover', text: '5', parent: 1 },
    { x: 122, y: 72, w: 26, look: 'idle', text: '6', parent: 2 },
    { x: 166, y: 72, w: 26, look: 'idle', text: '7', parent: 2 },
  ];
  return <MiniTree nodes={nodes} />;
}
