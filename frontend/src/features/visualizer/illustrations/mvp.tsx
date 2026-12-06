/**
 * Static catalog-card motifs for the MVP entries (registry/mvp.ts). Decorative only (the card
 * carries the name), drawn with currentColor and --viz-* tokens so both themes work.
 */

const CELL = 22;
const GAP = 4;
const X0 = 12;
const cellX = (i: number) => X0 + i * (CELL + GAP);

/** A sorted array with lo / mid / hi pointers; cells left of lo are ruled out. */
export function BinarySearchIllustration() {
  const values = [1, 3, 5, 7, 9, 11, 13];
  const lo = 2;
  const mid = 4;
  const hi = 6;
  const pointer = (i: number, label: string, color: string) => (
    <g style={{ color }}>
      <path d={`M${cellX(i) + CELL / 2} 66 l-4 6 h8 z`} fill="currentColor" />
      <text x={cellX(i) + CELL / 2} y={86} textAnchor="middle" fontSize="10" fill="currentColor">{label}</text>
    </g>
  );
  return (
    <svg viewBox="0 0 200 96" width="100%" height="100%" aria-hidden="true" focusable="false">
      <g fontSize="11" textAnchor="middle">
        {values.map((v, i) => {
          const out = i < lo || i >= hi;
          return (
            <g key={v} opacity={out ? 0.4 : 1} style={{ color: i === mid ? 'var(--viz-current)' : 'var(--viz-muted)' }}>
              <rect x={cellX(i)} y={34} width={CELL} height={CELL} rx={4} fill="none" stroke="currentColor" strokeWidth={i === mid ? 2 : 1.5} />
              <text x={cellX(i) + CELL / 2} y={49} style={{ fill: 'var(--text-primary)' }}>{v}</text>
            </g>
          );
        })}
      </g>
      <path
        d={`M${cellX(lo)} 26 v-6 h${cellX(hi) - cellX(lo) - GAP} v6`}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        style={{ color: 'var(--text-muted)' }}
      />
      {/* Same token per pointer as ArrayRenderer.module.css (.p_lo, .p_mid, .p_hi). */}
      {pointer(lo, 'lo', 'var(--viz-visited)')}
      {pointer(mid, 'mid', 'var(--viz-current)')}
      {pointer(hi, 'hi', 'var(--viz-frontier)')}
    </svg>
  );
}

/** A small grid mid-BFS: a wall, visited cells, the current cell and the frontier. Same tokens as GridRenderer.module.css. */
export function BfsGridIllustration() {
  const SIZE = 20;
  const G = 3;
  const x0 = 54;
  const y0 = 2;
  const rows = ['vvf.', 'v#cf', 'vv#.', 'v...'];
  const color = (ch: string): string => {
    if (ch === 'v') return 'var(--viz-visited)';
    if (ch === 'c') return 'var(--viz-current)';
    if (ch === 'f') return 'var(--viz-frontier)';
    if (ch === '#') return 'var(--viz-wall)';
    return 'var(--viz-muted)';
  };
  return (
    <svg viewBox="0 0 200 96" width="100%" height="100%" aria-hidden="true" focusable="false">
      {rows.map((row, r) =>
        [...row].map((ch, c) => (
          <rect
            key={`${r}-${c}`}
            x={x0 + c * (SIZE + G)}
            y={y0 + r * (SIZE + G)}
            width={SIZE}
            height={SIZE}
            rx={3}
            fill={ch === '#' ? color(ch) : 'none'}
            stroke={color(ch)}
            strokeWidth={ch === 'c' ? 3 : 1.5}
            opacity={ch === '.' ? 0.6 : 1}
          />
        )),
      )}
    </svg>
  );
}

/** A partly filled knapsack table: filled cells, the current cell and the two it reads. Same tokens as TableRenderer.module.css. */
export function KnapsackIllustration() {
  const SIZE = 22;
  const G = 3;
  const x0 = 30;
  const y0 = 2;
  // Items (w=3, v=4) then (w=2, v=5), W = 6. Row 2 is mid-fill: dp[2][5] = max(dp[1][5], dp[1][3] + 5) = 9.
  type Kind = 'f' | 'r' | 'c' | 'e';
  const table: (number | null)[][] = [
    [0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 4, 4, 4, 4],
    [0, 0, 5, 5, 5, 9, null],
    [null, null, null, null, null, null, null],
  ];
  const kindOf = (r: number, c: number): Kind => {
    if (r === 2 && c === 5) return 'c';
    if (r === 1 && (c === 5 || c === 3)) return 'r';
    return table[r][c] === null ? 'e' : 'f';
  };
  const rows: [Kind, string][][] = table.map((row, r) => row.map((val, c) => [kindOf(r, c), val === null ? '' : String(val)]));
  const color = (kind: Kind): string => {
    if (kind === 'c') return 'var(--viz-current)';
    if (kind === 'r') return 'var(--viz-read)';
    return 'var(--viz-muted)';
  };
  return (
    <svg viewBox="0 0 200 96" width="100%" height="100%" aria-hidden="true" focusable="false">
      {rows.map((row, r) =>
        row.map(([kind, text], c) => (
          <g key={`${r}-${c}`} style={{ color: color(kind) }} opacity={kind === 'e' ? 0.5 : 1}>
            <rect
              x={x0 + c * (SIZE + G)}
              y={y0 + r * (SIZE + G)}
              width={SIZE}
              height={SIZE}
              rx={3}
              fill="none"
              stroke="currentColor"
              strokeWidth={kind === 'c' ? 3 : 1.5}
            />
            <text
              x={x0 + c * (SIZE + G) + SIZE / 2}
              y={y0 + r * (SIZE + G) + SIZE / 2 + 4}
              textAnchor="middle"
              fontSize={11}
              style={{ fill: kind === 'f' || kind === 'e' ? 'var(--text-primary)' : 'currentColor' }}
            >
              {text}
            </text>
          </g>
        )),
      )}
    </svg>
  );
}

/** A weighted graph mid-Dijkstra: a settled node, the current one, the queue frontier and an untouched node. Same tokens as GraphRenderer.module.css. */
export function DijkstraIllustration() {
  const R = 11;
  type Kind = 'settled' | 'current' | 'frontier' | 'idle';
  const nodes: { id: number; x: number; y: number; dist: string; kind: Kind }[] = [
    { id: 1, x: 30, y: 48, dist: '0', kind: 'settled' },
    { id: 2, x: 85, y: 20, dist: '3', kind: 'current' },
    { id: 3, x: 85, y: 76, dist: '5', kind: 'frontier' },
    { id: 4, x: 145, y: 48, dist: '6', kind: 'frontier' },
    { id: 5, x: 180, y: 84, dist: '\u221e', kind: 'idle' },
  ];
  const edges: [number, number, number, 'tree' | 'active' | 'idle'][] = [
    [1, 2, 3, 'tree'],
    [1, 3, 5, 'idle'],
    [2, 4, 3, 'active'],
    [2, 3, 4, 'idle'],
    [3, 4, 2, 'idle'],
    [4, 5, 6, 'idle'],
  ];
  const at = (id: number) => nodes.find((nd) => nd.id === id) as (typeof nodes)[number];
  // The graph is directed: a small solid triangle touching the target node's circle.
  const arrowHead = (p: { x: number; y: number }, q: { x: number; y: number }, r: number): string => {
    const len = Math.hypot(q.x - p.x, q.y - p.y);
    const ux = (q.x - p.x) / len;
    const uy = (q.y - p.y) / len;
    const tipX = q.x - ux * (r + 1);
    const tipY = q.y - uy * (r + 1);
    const baseX = tipX - ux * 7;
    const baseY = tipY - uy * 7;
    return `${tipX},${tipY} ${baseX - uy * 3.5},${baseY + ux * 3.5} ${baseX + uy * 3.5},${baseY - ux * 3.5}`;
  };
  const edgeColor = { tree: 'var(--viz-visited)', active: 'var(--viz-read)', idle: 'var(--viz-muted)' };
  const nodeColor: Record<Kind, string> = {
    settled: 'var(--viz-visited)',
    current: 'var(--viz-current)',
    frontier: 'var(--viz-frontier)',
    idle: 'var(--viz-muted)',
  };
  return (
    <svg viewBox="0 0 200 96" width="100%" height="100%" aria-hidden="true" focusable="false">
      {edges.map(([a, b, w, kind]) => {
        const p = at(a);
        const q = at(b);
        return (
          <g key={`${a}-${b}`} style={{ color: edgeColor[kind] }}>
            <line x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke="currentColor" strokeWidth={kind === 'idle' ? 1.5 : 3} />
            <polygon points={arrowHead(p, q, R)} fill="currentColor" />
            <text
              x={(p.x + q.x) / 2}
              y={(p.y + q.y) / 2}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize="9"
              fontWeight="600"
              stroke="var(--background-primary)"
              strokeWidth="3"
              paintOrder="stroke"
              fill="currentColor"
            >
              {w}
            </text>
          </g>
        );
      })}
      {nodes.map((nd) => (
        <g key={nd.id} style={{ color: nodeColor[nd.kind] }}>
          <circle
            cx={nd.x}
            cy={nd.y}
            r={R}
            fill="var(--background-primary)"
            stroke="currentColor"
            strokeWidth={nd.kind === 'current' ? 3.5 : nd.kind === 'idle' ? 1.5 : 2.5}
            strokeDasharray={nd.kind === 'frontier' ? '3 2' : undefined}
          />
          <text x={nd.x} y={nd.y} textAnchor="middle" dominantBaseline="central" fontSize="10" fontWeight="700" style={{ fill: 'var(--text-primary)' }}>
            {nd.id}
          </text>
          <text x={nd.x} y={nd.y + R + 9} textAnchor="middle" fontSize="9" fontWeight="600" fill="currentColor">
            {nd.dist}
          </text>
        </g>
      ))}
    </svg>
  );
}

/** A max-heap mid-fixUp: the gap (dashed) climbing, tmp held beside the tree, and the array row. Same tokens as TreeRenderer.module.css. */
export function BinaryHeapIllustration() {
  const R = 10;
  const values: (number | null)[] = [9, 7, 8, null, 5, 2, 6];
  const gap = 3;
  const px = (i: number) => {
    const level = Math.floor(Math.log2(i + 1));
    return 118 + (((i + 1 - 2 ** level) + 0.5) / 2 ** level - 0.5) * 120;
  };
  const py = (i: number) => 14 + Math.floor(Math.log2(i + 1)) * 24;
  const cell = 16;
  const rowX = (i: number) => 118 - (values.length * cell) / 2 + i * cell;
  return (
    <svg viewBox="0 0 200 96" width="100%" height="100%" aria-hidden="true" focusable="false">
      {values.map((_, i) =>
        i > 0 ? (
          <line
            key={`e${i}`}
            x1={px((i - 1) >> 1)}
            y1={py((i - 1) >> 1)}
            x2={px(i)}
            y2={py(i)}
            stroke="var(--viz-muted)"
            strokeWidth="1.5"
            strokeDasharray={i === gap ? '3 2' : undefined}
          />
        ) : null,
      )}
      {values.map((v, i) => (
        <g key={`n${i}`}>
          <circle
            cx={px(i)}
            cy={py(i)}
            r={R}
            fill="var(--background-primary)"
            stroke={i === gap ? 'var(--viz-frontier)' : i === 1 ? 'var(--viz-read)' : 'var(--viz-visited)'}
            strokeWidth={i === 1 ? 3.5 : i === gap ? 2.5 : 2}
            strokeDasharray={i === gap ? '3 2' : undefined}
          />
          <text x={px(i)} y={py(i)} textAnchor="middle" dominantBaseline="central" fontSize="10" fontWeight="700" style={{ fill: 'var(--text-primary)' }}>
            {v ?? ''}
          </text>
        </g>
      ))}
      <rect x="4" y="6" width="34" height="26" rx="4" fill="var(--background-primary)" stroke="var(--viz-current)" strokeWidth="2.5" />
      <text x="21" y="14" textAnchor="middle" dominantBaseline="central" fontSize="8" fontWeight="600" style={{ fill: 'var(--text-muted)' }}>tmp</text>
      <text x="21" y="25" textAnchor="middle" dominantBaseline="central" fontSize="10" fontWeight="700" style={{ fill: 'var(--viz-current)' }}>4</text>
      {values.map((v, i) => (
        <g key={`c${i}`}>
          <rect
            x={rowX(i) + 1}
            y={77}
            width={cell - 2}
            height={16}
            rx="2"
            fill="var(--background-primary)"
            stroke={i === gap ? 'var(--viz-frontier)' : 'var(--viz-visited)'}
            strokeWidth={i === gap ? 2 : 1.5}
            strokeDasharray={i === gap ? '3 2' : undefined}
          />
          <text x={rowX(i) + cell / 2} y={85} textAnchor="middle" dominantBaseline="central" fontSize="9" fontWeight="700" style={{ fill: 'var(--text-primary)' }}>
            {v ?? ''}
          </text>
        </g>
      ))}
    </svg>
  );
}
