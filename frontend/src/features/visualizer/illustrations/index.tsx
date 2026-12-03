/**
 * Static catalog-card motifs, one per registry entry. Decorative only (the card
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
