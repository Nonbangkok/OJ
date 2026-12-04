/**
 * Catalog-card illustrations for wave W3 graphs (registry/graphs.ts). Static SVG, decorative
 * (aria-hidden), drawn with currentColor and --viz-* tokens; no emoji, no gradients.
 * Same tokens as GraphRenderer.module.css and RootedTreeRenderer.module.css:
 * current = blue, visited/settled = green, frontier = amber (dashed), read = purple, idle = muted.
 */

import type { ReactNode } from 'react';

interface Pt {
  x: number;
  y: number;
}

const R = 9;

/** A node ring: tone picks the token; frontier is dashed (a non-colour cue, as in the renderers). */
function Node({ at, label, tone, under }: { at: Pt; label: string; tone: 'current' | 'visited' | 'frontier' | 'muted'; under?: string }) {
  const color = { current: 'var(--viz-current)', visited: 'var(--viz-visited)', frontier: 'var(--viz-frontier)', muted: 'var(--viz-muted)' }[tone];
  return (
    <g style={{ color }}>
      <circle
        cx={at.x}
        cy={at.y}
        r={R}
        fill="none"
        stroke="currentColor"
        strokeWidth={tone === 'current' ? 3 : tone === 'muted' ? 1.5 : 2.5}
        strokeDasharray={tone === 'frontier' ? '3 2' : undefined}
      />
      <text x={at.x} y={at.y + 4} textAnchor="middle" fontSize="11" fontWeight="700" style={{ fill: 'var(--text-primary)' }}>{label}</text>
      {under !== undefined && (
        <text x={at.x} y={at.y + R + 11} textAnchor="middle" fontSize="10" fontWeight="600" fill="currentColor">{under}</text>
      )}
    </g>
  );
}

const Line = ({ a, b, tone = 'muted' }: { a: Pt; b: Pt; tone?: 'muted' | 'visited' | 'read' }) => (
  <line
    x1={a.x}
    y1={a.y}
    x2={b.x}
    y2={b.y}
    stroke={tone === 'muted' ? 'var(--viz-muted)' : tone === 'visited' ? 'var(--viz-visited)' : 'var(--viz-read)'}
    strokeWidth={tone === 'muted' ? 1.5 : 3}
  />
);

const Svg = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 200 96" width="100%" height="100%" aria-hidden="true" focusable="false">
    {children}
  </svg>
);

/** BFS: waves of distance 0, 1, 2 spreading from the start node. */
export function GraphBfsIllustration() {
  const p: Record<string, Pt> = {
    s: { x: 22, y: 38 },
    a: { x: 66, y: 20 },
    b: { x: 66, y: 56 },
    c: { x: 112, y: 14 },
    d: { x: 112, y: 46 },
    e: { x: 112, y: 76 },
    f: { x: 160, y: 40 },
  };
  return (
    <Svg>
      {(
        [['s', 'a'], ['s', 'b'], ['a', 'c'], ['a', 'd'], ['b', 'd'], ['b', 'e']] as const
      ).map(([x, y]) => <Line key={x + y} a={p[x]} b={p[y]} tone="visited" />)}
      <Line a={p.d} b={p.f} />
      <Line a={p.e} b={p.f} />
      <Node at={p.s} label="1" tone="visited" under="0" />
      <Node at={p.a} label="2" tone="visited" under="1" />
      <Node at={p.b} label="3" tone="current" under="1" />
      <Node at={p.c} label="4" tone="frontier" under="2" />
      <Node at={p.d} label="5" tone="frontier" under="2" />
      <Node at={p.e} label="6" tone="frontier" under="2" />
      <Node at={p.f} label="7" tone="muted" under="-1" />
    </Svg>
  );
}

/** A stack of boxes drawn bottom up; the top one is the current frame (blue), the rest wait (amber, dashed). */
function StackBoxes({ x, labels }: { x: number; labels: string[] }) {
  const H = 15;
  const bottom = 86;
  return (
    <g>
      {labels.map((label, i) => {
        const top = i === labels.length - 1;
        const y = bottom - (i + 1) * (H + 2);
        return (
          <g key={label} style={{ color: top ? 'var(--viz-current)' : 'var(--viz-frontier)' }}>
            <rect x={x} y={y} width={30} height={H} rx={3} fill="none" stroke="currentColor" strokeWidth={top ? 2.5 : 1.5} strokeDasharray={top ? undefined : '3 2'} />
            <text x={x + 15} y={y + 11} textAnchor="middle" fontSize="10" style={{ fill: 'var(--text-primary)' }}>{label}</text>
          </g>
        );
      })}
      <line x1={x - 3} y1={bottom} x2={x + 33} y2={bottom} stroke="var(--viz-muted)" strokeWidth={1.5} />
    </g>
  );
}

/** DFS (recursive): one deep path down the graph, with the call stack of waiting dfs(u) frames beside it. */
export function GraphDfsIllustration() {
  const p: Pt[] = [
    { x: 22, y: 22 },
    { x: 62, y: 38 },
    { x: 104, y: 24 },
    { x: 140, y: 52 },
  ];
  const side: Pt = { x: 62, y: 74 };
  return (
    <Svg>
      <Line a={p[0]} b={p[1]} tone="visited" />
      <Line a={p[1]} b={p[2]} tone="visited" />
      <Line a={p[2]} b={p[3]} tone="visited" />
      <Line a={p[1]} b={side} />
      <Node at={p[0]} label="1" tone="frontier" />
      <Node at={p[1]} label="2" tone="frontier" />
      <Node at={p[2]} label="4" tone="frontier" />
      <Node at={p[3]} label="5" tone="current" />
      <Node at={side} label="3" tone="muted" />
      <StackBoxes x={162} labels={['dfs(1)', 'dfs(2)', 'dfs(4)', 'dfs(5)']} />
    </Svg>
  );
}

/** DFS with a stack of our own: neighbours wait in the stack (amber, dashed), the top one is popped next. */
export function GraphDfsStackIllustration() {
  const p: Record<string, Pt> = {
    a: { x: 24, y: 40 },
    b: { x: 66, y: 20 },
    c: { x: 66, y: 62 },
    d: { x: 110, y: 40 },
  };
  return (
    <Svg>
      <Line a={p.a} b={p.b} tone="visited" />
      <Line a={p.a} b={p.c} tone="visited" />
      <Line a={p.b} b={p.d} />
      <Line a={p.c} b={p.d} />
      <Node at={p.a} label="1" tone="visited" under="1" />
      <Node at={p.b} label="2" tone="frontier" />
      <Node at={p.c} label="3" tone="current" under="2" />
      <Node at={p.d} label="4" tone="muted" />
      <StackBoxes x={150} labels={['2', '3']} />
      <text x={165} y={92} textAnchor="middle" fontSize="10" style={{ fill: 'var(--text-muted)' }}>st</text>
    </Svg>
  );
}

/** Bellman-Ford: one edge is being relaxed (purple), and the dist cell it improves is tinted below. */
export function BellmanFordIllustration() {
  const p: Pt[] = [
    { x: 30, y: 24 },
    { x: 90, y: 14 },
    { x: 150, y: 24 },
  ];
  const dist = ['0', '2', '-2'];
  const CELL = 30;
  const x0 = 50;
  return (
    <Svg>
      <defs>
        <marker id="bf-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
          <path d="M 0 0 L 10 5 L 0 10 z" style={{ fill: 'var(--viz-read)' }} />
        </marker>
        <marker id="bf-arrow-idle" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
          <path d="M 0 0 L 10 5 L 0 10 z" style={{ fill: 'var(--viz-muted)' }} />
        </marker>
      </defs>
      <line x1={p[0].x + R} y1={p[0].y - 3} x2={p[1].x - R - 2} y2={p[1].y + 1} stroke="var(--viz-muted)" strokeWidth={1.5} markerEnd="url(#bf-arrow-idle)" />
      <line x1={p[1].x + R} y1={p[1].y + 1} x2={p[2].x - R - 2} y2={p[2].y - 3} stroke="var(--viz-read)" strokeWidth={3} markerEnd="url(#bf-arrow)" />
      <path d={`M${p[0].x + 4} ${p[0].y + R} Q 90 52 ${p[2].x - 4} ${p[2].y + R + 2}`} fill="none" stroke="var(--viz-muted)" strokeWidth={1.5} markerEnd="url(#bf-arrow-idle)" />
      <text x={60} y={14} textAnchor="middle" fontSize="10" style={{ fill: 'var(--text-muted)' }}>2</text>
      <text x={120} y={14} textAnchor="middle" fontSize="10" fontWeight="700" style={{ fill: 'var(--viz-read)' }}>-4</text>
      <text x={90} y={50} textAnchor="middle" fontSize="10" style={{ fill: 'var(--text-muted)' }}>5</text>
      <Node at={p[0]} label="1" tone="frontier" />
      <Node at={p[1]} label="2" tone="current" />
      <Node at={p[2]} label="3" tone="frontier" />
      {dist.map((d, i) => {
        const changed = i === 2;
        return (
          <g key={i} style={{ color: changed ? 'var(--viz-changed)' : 'var(--viz-muted)' }}>
            <rect x={x0 + i * (CELL + 4)} y={66} width={CELL} height={20} rx={3} fill="none" stroke="currentColor" strokeWidth={changed ? 3 : 1.5} />
            <text x={x0 + i * (CELL + 4) + CELL / 2} y={80} textAnchor="middle" fontSize="11" fontWeight="600" style={{ fill: 'var(--text-primary)' }}>{d}</text>
          </g>
        );
      })}
    </Svg>
  );
}

/** Floyd-Warshall: a distance matrix with the k row and column tinted and the (i, j) cell being updated. */
export function FloydWarshallIllustration() {
  const N = 4;
  const S = 20;
  const G = 3;
  const x0 = 54;
  const y0 = 8;
  const k = 1;
  const cur: [number, number] = [0, 2];
  const values = [
    ['0', '3', '7', '9'],
    ['3', '0', '4', '6'],
    ['7', '4', '0', '2'],
    ['9', '6', '2', '0'],
  ];
  const tone = (r: number, c: number): string => {
    if (r === cur[0] && c === cur[1]) return 'var(--viz-changed)';
    if ((r === cur[0] && c === k) || (r === k && c === cur[1])) return 'var(--viz-read)';
    if (r === k || c === k) return 'var(--viz-current)';
    return 'var(--viz-muted)';
  };
  return (
    <Svg>
      {values.map((row, r) =>
        row.map((v, c) => {
          const isCur = r === cur[0] && c === cur[1];
          const isK = r === k || c === k;
          return (
            <g key={`${r}-${c}`} style={{ color: tone(r, c) }}>
              <rect
                x={x0 + c * (S + G)}
                y={y0 + r * (S + G)}
                width={S}
                height={S}
                rx={3}
                fill="none"
                stroke="currentColor"
                strokeWidth={isCur ? 3.5 : isK ? 2 : 1.5}
                strokeDasharray={isK && !isCur && !((r === cur[0] && c === k) || (r === k && c === cur[1])) ? '3 2' : undefined}
              />
              <text x={x0 + c * (S + G) + S / 2} y={y0 + r * (S + G) + 14} textAnchor="middle" fontSize="11" fontWeight={isCur ? 700 : 500} style={{ fill: 'var(--text-primary)' }}>{v}</text>
            </g>
          );
        }),
      )}
      <text x={x0 + k * (S + G) + S / 2} y={y0 + N * (S + G) + 6} textAnchor="middle" fontSize="11" fontWeight="700" style={{ fill: 'var(--viz-current)' }}>k</text>
      <text x={x0 - 8} y={y0 + k * (S + G) + 14} textAnchor="middle" fontSize="11" fontWeight="700" style={{ fill: 'var(--viz-current)' }}>k</text>
    </Svg>
  );
}

/** The lesson's 7-node tree drawn in levels (same shape as RootedTreeRenderer), with the subtree size under each node. */
export function TreeDfsIllustration() {
  const p: Record<number, Pt> = {
    1: { x: 100, y: 14 },
    2: { x: 52, y: 42 },
    3: { x: 140, y: 42 },
    7: { x: 52, y: 70 },
    4: { x: 112, y: 70 },
    5: { x: 168, y: 70 },
  };
  const edges: [number, number][] = [[1, 2], [1, 3], [2, 7], [3, 4], [3, 5]];
  const sz: Record<number, string> = { 1: '7', 2: '2', 3: '4', 7: '1', 4: '1', 5: '2' };
  const tone: Record<number, 'current' | 'visited' | 'muted'> = { 1: 'muted', 2: 'visited', 3: 'current', 7: 'visited', 4: 'visited', 5: 'visited' };
  return (
    <Svg>
      {edges.map(([a, b]) => <Line key={`${a}-${b}`} a={p[a]} b={p[b]} tone={b === 3 || a === 3 ? 'visited' : 'muted'} />)}
      {([1, 2, 3, 7, 4, 5] as const).map((v) => (
        <g key={v}>
          <Node at={{ x: p[v].x, y: p[v].y }} label={String(v)} tone={tone[v]} />
          <text x={p[v].x + R + 5} y={p[v].y + 4} fontSize="10" fontWeight="600" style={{ fill: 'var(--text-muted)' }}>{sz[v]}</text>
        </g>
      ))}
    </Svg>
  );
}

/** LCA by binary lifting: u jumps up 2^k levels in one arc (purple); the lca is ringed in the result colour. */
export function LcaIllustration() {
  const p: Record<number, Pt> = {
    1: { x: 100, y: 12 },
    2: { x: 66, y: 34 },
    3: { x: 134, y: 34 },
    4: { x: 40, y: 58 },
    5: { x: 92, y: 58 },
    6: { x: 134, y: 58 },
    7: { x: 92, y: 82 },
  };
  const edges: [number, number][] = [[1, 2], [1, 3], [2, 4], [2, 5], [3, 6], [5, 7]];
  return (
    <Svg>
      {edges.map(([a, b]) => <Line key={`${a}-${b}`} a={p[a]} b={p[b]} />)}
      <path
        d={`M${p[7].x + 8} ${p[7].y - 6} C ${p[7].x + 34} ${p[7].y - 26} ${p[2].x + 26} ${p[2].y + 22} ${p[2].x + 9} ${p[2].y + 4}`}
        fill="none"
        stroke="var(--viz-read)"
        strokeWidth={2.5}
        strokeDasharray="5 3"
      />
      <text x={150} y={78} fontSize="11" fontWeight="700" style={{ fill: 'var(--viz-read)' }}>2^1</text>
      <Node at={p[1]} label="1" tone="muted" />
      <g style={{ color: 'var(--viz-result)' }}>
        <circle cx={p[2].x} cy={p[2].y} r={R} fill="none" stroke="currentColor" strokeWidth={4} />
        <text x={p[2].x} y={p[2].y + 4} textAnchor="middle" fontSize="11" fontWeight="700" style={{ fill: 'var(--text-primary)' }}>2</text>
        <text x={p[2].x - R - 4} y={p[2].y + 4} textAnchor="end" fontSize="10" fontWeight="700" fill="currentColor">lca</text>
      </g>
      <Node at={p[3]} label="3" tone="muted" />
      <Node at={p[4]} label="4" tone="current" />
      <Node at={p[5]} label="5" tone="muted" />
      <Node at={p[6]} label="6" tone="muted" />
      <Node at={p[7]} label="7" tone="current" />
      <text x={p[4].x - R - 2} y={p[4].y + 4} textAnchor="end" fontSize="10" fontWeight="700" style={{ fill: 'var(--viz-current)' }}>v</text>
      <text x={p[7].x - R - 2} y={p[7].y + 4} textAnchor="end" fontSize="10" fontWeight="700" style={{ fill: 'var(--viz-current)' }}>u</text>
    </Svg>
  );
}

/** Bipartite check: a 4-cycle coloured 0 / 1 in alternation (solid ring = 0, dashed ring = 1, the colour number is under each node). */
export function GraphBipartiteIllustration() {
  const p: Pt[] = [
    { x: 60, y: 24 },
    { x: 140, y: 24 },
    { x: 140, y: 66 },
    { x: 60, y: 66 },
  ];
  const color = [0, 1, 0, 1];
  return (
    <Svg>
      {p.map((a, i) => <Line key={i} a={a} b={p[(i + 1) % 4]} tone="visited" />)}
      {p.map((a, i) => (
        <Node key={i} at={a} label={String(i + 1)} tone={color[i] === 0 ? 'visited' : 'frontier'} under={String(color[i])} />
      ))}
    </Svg>
  );
}

/** 0-1 BFS: a small grid; dashed cells are breakable walls (cost 1), the numbers are the best cost so far. */
export function ZeroOneBfsIllustration() {
  const S = 24;
  const G = 3;
  const x0 = 34;
  const y0 = 10;
  const rows = ['0 0 # 1 1', '# # # 1 #', '0 0 # 1 1'];
  return (
    <Svg>
      {rows.map((row, r) =>
        row.split(' ').map((ch, c) => {
          const wall = ch === '#';
          const reached = !wall;
          return (
            <g key={`${r}-${c}`} style={{ color: reached ? 'var(--viz-visited)' : 'var(--viz-muted)' }}>
              <rect x={x0 + c * (S + G)} y={y0 + r * (S + G)} width={S} height={S} rx={4} fill="none" stroke="currentColor" strokeWidth={reached ? 2.5 : 1.5} strokeDasharray={wall ? '3 2' : undefined} />
              <text x={x0 + c * (S + G) + S / 2} y={y0 + r * (S + G) + 16} textAnchor="middle" fontSize="12" fontWeight="600" style={{ fill: 'var(--text-primary)' }}>{ch}</text>
            </g>
          );
        }),
      )}
    </Svg>
  );
}

/** State graph: every city exists twice, before the shop (top row) and after it (bottom row); entering the shop city crosses over. */
export function StateDijkstraIllustration() {
  const top: Pt[] = [{ x: 30, y: 20 }, { x: 80, y: 20 }, { x: 130, y: 20 }, { x: 175, y: 20 }];
  const bottom: Pt[] = [{ x: 30, y: 74 }, { x: 80, y: 74 }, { x: 130, y: 74 }, { x: 175, y: 74 }];
  return (
    <Svg>
      {[0, 1].map((i) => <Line key={`t${i}`} a={top[i]} b={top[i + 1]} />)}
      {[1, 2].map((i) => <Line key={`b${i}`} a={bottom[i]} b={bottom[i + 1]} tone="visited" />)}
      <Line a={top[1]} b={bottom[2]} tone="read" />
      <Line a={top[2]} b={top[3]} />
      {top.map((a, i) => <Node key={`n${i}`} at={a} label={String(i + 1)} tone={i === 0 ? 'current' : 'muted'} />)}
      {bottom.map((a, i) => <Node key={`m${i}`} at={a} label={String(i + 1)} tone={i === 0 ? 'muted' : 'visited'} />)}
      <text x={6} y={14} fontSize="10" style={{ fill: 'var(--text-muted)' }}>b=0</text>
      <text x={6} y={90} fontSize="10" style={{ fill: 'var(--text-muted)' }}>b=1</text>
    </Svg>
  );
}

/** Tree diameter: the longest path (green) between its two ends a and b. */
export function TreeDiameterIllustration() {
  const p: Record<number, Pt> = {
    1: { x: 100, y: 14 },
    2: { x: 56, y: 40 },
    3: { x: 144, y: 40 },
    7: { x: 28, y: 66 },
    4: { x: 118, y: 66 },
    5: { x: 170, y: 66 },
  };
  const edges: [number, number][] = [[1, 2], [1, 3], [2, 7], [3, 4], [3, 5]];
  const onPath = (a: number, b: number): boolean => [[7, 2], [2, 7], [2, 1], [1, 2], [1, 3], [3, 1], [3, 5], [5, 3]].some(([x, y]) => x === a && y === b);
  return (
    <Svg>
      {edges.map(([a, b]) => <Line key={`${a}-${b}`} a={p[a]} b={p[b]} tone={onPath(a, b) ? 'visited' : 'muted'} />)}
      {([1, 2, 3, 4, 5, 7] as const).map((v) => (
        <Node key={v} at={p[v]} label={String(v)} tone={v === 7 || v === 5 ? 'current' : [1, 2, 3].includes(v) ? 'visited' : 'muted'} />
      ))}
      <text x={p[7].x} y={p[7].y + 24} textAnchor="middle" fontSize="11" fontWeight="700" style={{ fill: 'var(--viz-current)' }}>a</text>
      <text x={p[5].x} y={p[5].y + 24} textAnchor="middle" fontSize="11" fontWeight="700" style={{ fill: 'var(--viz-current)' }}>b</text>
    </Svg>
  );
}

/** Tree DP: each node carries in / out, the fewest guards with and without a guard on it. */
export function TreeDpIllustration() {
  const p: Record<number, Pt> = { 1: { x: 100, y: 16 }, 2: { x: 52, y: 52 }, 3: { x: 148, y: 52 } };
  const label: Record<number, string> = { 1: '2/1', 2: '1/0', 3: '1/0' };
  return (
    <Svg>
      <Line a={p[1]} b={p[2]} tone="visited" />
      <Line a={p[1]} b={p[3]} tone="visited" />
      {([1, 2, 3] as const).map((v) => (
        <g key={v}>
          <Node at={p[v]} label={String(v)} tone={v === 1 ? 'current' : 'visited'} />
          <text x={p[v].x + R + 4} y={p[v].y + 4} fontSize="11" fontWeight="600" style={{ fill: 'var(--text-muted)' }}>{label[v]}</text>
        </g>
      ))}
      <text x={100} y={88} textAnchor="middle" fontSize="10" style={{ fill: 'var(--text-muted)' }}>in / out</text>
    </Svg>
  );
}
