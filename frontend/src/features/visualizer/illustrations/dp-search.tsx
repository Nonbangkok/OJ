/**
 * Catalog-card illustrations for wave W9 dp-search (registry/dp-search.ts). Static SVG, decorative
 * (aria-hidden), drawn with currentColor and --viz-* tokens; no emoji, no gradients.
 * See ../ADDING_AN_ALGORITHM.md.
 */

const Svg = ({ children }: { children: React.ReactNode }) => (
  <svg viewBox="0 0 200 96" width="100%" height="100%" aria-hidden="true" focusable="false">
    {children}
  </svg>
);

/** A small call box: label inside, drawn with currentColor. */
function Box({ x, y, label, color, dashed = false, w = 30 }: { x: number; y: number; label: string; color: string; dashed?: boolean; w?: number }) {
  return (
    <g style={{ color }}>
      <rect x={x - w / 2} y={y - 10} width={w} height={20} rx={5} fill="none" stroke="currentColor" strokeWidth={2} strokeDasharray={dashed ? '4 3' : undefined} />
      <text x={x} y={y + 4} textAnchor="middle" fontSize="11" style={{ fill: 'var(--text-primary)' }}>{label}</text>
    </g>
  );
}

const edge = (x1: number, y1: number, x2: number, y2: number, dashed = false) => (
  <line key={`${x1}${y1}${x2}${y2}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--viz-muted)" strokeWidth={1.5} strokeDasharray={dashed ? '3 3' : undefined} />
);

/** fib(4)'s call tree: the second fib(2) is a dashed memo hit, cut off. */
export function FibMemoIllustration() {
  return (
    <Svg>
      {edge(100, 24, 62, 38)}
      {edge(100, 24, 138, 38)}
      {edge(62, 52, 38, 66)}
      {edge(62, 52, 86, 66, true)}
      <Box x={100} y={14} label="f4" color="var(--viz-frontier)" />
      <Box x={62} y={44} label="f3" color="var(--viz-frontier)" />
      <Box x={138} y={44} label="f2" color="var(--viz-read)" dashed />
      <Box x={38} y={76} label="f2" color="var(--viz-visited)" />
      <Box x={86} y={76} label="f1" color="var(--viz-visited)" />
      <text x={162} y={48} fontSize="11" style={{ fill: 'var(--viz-read)' }}>memo</text>
    </Svg>
  );
}

/** A row of stones: the new cell (blue) reads the two before it (violet), then adds its own cost. */
export function MinCostStonesIllustration() {
  const costs = [1, 9, 2, 3, 8];
  const x = (i: number) => 22 + i * 38;
  return (
    <Svg>
      {costs.map((c, i) => {
        const color = i === 4 ? 'var(--viz-current)' : i === 2 || i === 3 ? 'var(--viz-read)' : 'var(--viz-muted)';
        return (
          <g key={i} style={{ color }}>
            <rect x={x(i) - 15} y={54} width={30} height={26} rx={5} fill="none" stroke="currentColor" strokeWidth={i === 4 ? 3.5 : 2} />
            <text x={x(i)} y={71} textAnchor="middle" fontSize="12" style={{ fill: 'var(--text-primary)' }}>{c}</text>
          </g>
        );
      })}
      <path d={`M${x(3)} 50 C ${x(3)} 28, ${x(4) - 4} 28, ${x(4) - 4} 48`} fill="none" stroke="var(--viz-read)" strokeWidth={2} />
      <path d={`M${x(2)} 50 C ${x(2)} 12, ${x(4) + 4} 12, ${x(4) + 4} 48`} fill="none" stroke="var(--viz-read)" strokeWidth={2} />
      <path d={`M${x(4) - 4} 48 l-3 -6 h6 z`} fill="var(--viz-read)" />
      <path d={`M${x(4) + 4} 48 l-3 -6 h6 z`} fill="var(--viz-read)" />
      <text x={100} y={92} textAnchor="middle" fontSize="11" style={{ fill: 'var(--text-muted)' }}>dp[i] = c[i] + min(dp[i-1], dp[i-2])</text>
    </Svg>
  );
}

/** Two rows, a and dp: the j-loop compares an earlier cell (violet) with the current one (blue). */
export function LisIllustration() {
  const a = [3, 1, 4, 1, 5];
  const dp = [1, 1, 2, 1, 3];
  const x = (i: number) => 26 + i * 37;
  const cell = (i: number, y: number, v: number, color: string, w: number) => (
    <g key={`${y}${i}`} style={{ color }}>
      <rect x={x(i) - 14} y={y} width={28} height={24} rx={5} fill="none" stroke="currentColor" strokeWidth={w} />
      <text x={x(i)} y={y + 16} textAnchor="middle" fontSize="12" style={{ fill: 'var(--text-primary)' }}>{v}</text>
    </g>
  );
  return (
    <Svg>
      <text x={4} y={26} fontSize="11" style={{ fill: 'var(--text-muted)' }}>a</text>
      <text x={4} y={78} fontSize="11" style={{ fill: 'var(--text-muted)' }}>dp</text>
      {a.map((v, i) => cell(i, 12, v, i === 2 || i === 4 ? 'var(--viz-read)' : 'var(--viz-muted)', i === 2 || i === 4 ? 3 : 1.5))}
      {dp.map((v, i) => cell(i, 62, v, i === 4 ? 'var(--viz-current)' : i === 2 ? 'var(--viz-read)' : 'var(--viz-muted)', i === 4 ? 3.5 : i === 2 ? 3 : 1.5))}
      <path d={`M${x(2)} 38 L${x(2)} 56`} stroke="var(--viz-read)" strokeWidth={2} />
      <path d={`M${x(2) + 4} 62 C ${x(2) + 24} 50, ${x(4) - 24} 50, ${x(4) - 4} 60`} fill="none" stroke="var(--viz-read)" strokeWidth={2} />
      <path d={`M${x(4) - 4} 61 l-6 -1 l3 -5 z`} fill="var(--viz-read)" />
    </Svg>
  );
}

/** Coins 1, 3, 4 above a dp row: cell 6 reads the cells one coin back (violet). */
export function CoinChangeIllustration() {
  const x = (s: number) => 20 + s * 26;
  const values = ['1', '1', '1', '2', '3', '4', '4'];
  return (
    <Svg>
      {[1, 3, 4].map((c, i) => (
        <g key={c} style={{ color: 'var(--viz-frontier)' }}>
          <circle cx={30 + i * 34} cy={20} r={12} fill="none" stroke="currentColor" strokeWidth={2} />
          <text x={30 + i * 34} y={24} textAnchor="middle" fontSize="12" style={{ fill: 'var(--text-primary)' }}>{c}</text>
        </g>
      ))}
      {values.map((v, s) => {
        const color = s === 6 ? 'var(--viz-current)' : s === 5 || s === 3 || s === 2 ? 'var(--viz-read)' : 'var(--viz-muted)';
        return (
          <g key={s} style={{ color }}>
            <rect x={x(s) - 11} y={64} width={22} height={22} rx={4} fill="none" stroke="currentColor" strokeWidth={s === 6 ? 3.5 : 2} />
            <text x={x(s)} y={79} textAnchor="middle" fontSize="11" style={{ fill: 'var(--text-primary)' }}>{v}</text>
          </g>
        );
      })}
      {[5, 3, 2].map((s, k) => (
        <path key={s} d={`M${x(s)} 62 C ${x(s)} ${48 - k * 4}, ${x(6)} ${48 - k * 4}, ${x(6)} 62`} fill="none" stroke="var(--viz-read)" strokeWidth={1.5} />
      ))}
      <text x={190} y={24} textAnchor="end" fontSize="11" style={{ fill: 'var(--text-muted)' }}>X = 6</text>
    </Svg>
  );
}

/** The 3-state table: rows k = 0, 1, 2 over the days; the newest column (blue) reads the one before it (violet). */
export function WorkdaysIllustration() {
  const cols = [
    ['0', '-', '-'],
    ['0', '5', '-'],
    ['5', '5', '10'],
    ['10', '10', '10'],
    ['10', '11', '11'],
  ];
  const x = (c: number) => 38 + c * 31;
  const y = (k: number) => 16 + k * 24;
  return (
    <Svg>
      {['0', '1', '2'].map((label, k) => (
        <text key={label} x={14} y={y(k) + 15} textAnchor="middle" fontSize="11" style={{ fill: 'var(--text-muted)' }}>{`k${label}`}</text>
      ))}
      {cols.map((col, c) =>
        col.map((v, k) => {
          const color = c === 4 ? 'var(--viz-current)' : c === 3 ? 'var(--viz-read)' : 'var(--viz-muted)';
          return (
            <g key={`${c}${k}`} style={{ color }}>
              <rect x={x(c) - 13} y={y(k)} width={26} height={20} rx={4} fill="none" stroke="currentColor" strokeWidth={c >= 3 ? 3 : 1.5} strokeDasharray={v === '-' ? '3 2' : undefined} />
              <text x={x(c)} y={y(k) + 14} textAnchor="middle" fontSize="11" style={{ fill: 'var(--text-primary)' }}>{v}</text>
            </g>
          );
        }),
      )}
      <text x={196} y={y(1) + 14} textAnchor="end" fontSize="11" style={{ fill: 'var(--text-muted)' }}>nd</text>
    </Svg>
  );
}

/** The (a, b) grid with BFS distances spreading out from (0, 0): done cells solid, queued cells dashed. */
export function WaterJugIllustration() {
  const dist = [
    [0, 2, 3, 4],
    [1, 3, 4, 5],
    [2, 4, 5, 6],
  ];
  const queued = (r: number, c: number) => dist[r][c] >= 5;
  const x = (c: number) => 38 + c * 32;
  const y = (r: number) => 12 + r * 26;
  return (
    <Svg>
      {dist.map((row, r) =>
        row.map((d, c) => {
          const color = r === 0 && c === 0 ? 'var(--viz-current)' : queued(r, c) ? 'var(--viz-frontier)' : 'var(--viz-visited)';
          return (
            <g key={`${r}${c}`} style={{ color }}>
              <rect x={x(c)} y={y(r)} width={28} height={22} rx={4} fill="none" stroke="currentColor" strokeWidth={r === 0 && c === 0 ? 3.5 : 2} strokeDasharray={queued(r, c) ? '4 3' : undefined} />
              <text x={x(c) + 14} y={y(r) + 15} textAnchor="middle" fontSize="12" style={{ fill: 'var(--text-primary)' }}>{d}</text>
            </g>
          );
        }),
      )}
      <path d={`M${x(3) + 28} ${y(2)} v8 h-8 z`} fill="var(--viz-result)" transform="translate(-9 -8)" />
      <text x={12} y={y(1) + 15} textAnchor="middle" fontSize="11" style={{ fill: 'var(--text-muted)' }}>a</text>
      <text x={x(1) + 14} y={92} textAnchor="middle" fontSize="11" style={{ fill: 'var(--text-muted)' }}>b</text>
    </Svg>
  );
}

/** Two bags of subset sums meeting: s on the left (blue), the best fit on the right (red), the rest faded. */
export function MeetMiddleIllustration() {
  const chip = (x: number, y: number, v: string, color: string, w: number, dashed = false, faded = false) => (
    <g key={`${x}${y}`} style={{ color }} opacity={faded ? 0.5 : 1}>
      <rect x={x} y={y} width={26} height={20} rx={4} fill="none" stroke="currentColor" strokeWidth={w} strokeDasharray={dashed ? '3 2' : undefined} />
      <text x={x + 13} y={y + 14} textAnchor="middle" fontSize="11" style={{ fill: 'var(--text-primary)' }}>{v}</text>
    </g>
  );
  return (
    <Svg>
      <text x={10} y={14} fontSize="11" style={{ fill: 'var(--text-muted)' }}>L</text>
      <text x={110} y={14} fontSize="11" style={{ fill: 'var(--text-muted)' }}>R (sorted)</text>
      {[['0', 'var(--viz-visited)'], ['1', 'var(--viz-visited)'], ['9', 'var(--viz-current)'], ['10', 'var(--viz-muted)']].map(([v, c], i) => chip(10 + (i % 2) * 32, 22 + Math.floor(i / 2) * 28, v, c, v === '9' ? 3.5 : 2))}
      {[['0', 'var(--viz-result)', 4], ['4', 'var(--viz-muted)', 2], ['15', 'var(--viz-muted)', 2], ['19', 'var(--viz-muted)', 2], ['23', 'var(--viz-muted)', 2], ['27', 'var(--viz-muted)', 2]].map(([v, c, w], i) =>
        chip(110 + (i % 3) * 30, 22 + Math.floor(i / 3) * 28, v as string, c as string, w as number, false, i > 0),
      )}
      <path d="M72 42 C 88 42, 94 34, 108 34" fill="none" stroke="var(--viz-current)" strokeWidth={2} />
      <path d="M108 34 l-6 -4 v8 z" fill="var(--viz-current)" />
      <text x={100} y={86} textAnchor="middle" fontSize="11" style={{ fill: 'var(--text-muted)' }}>best s + R[it - 1] ≤ cap</text>
    </Svg>
  );
}

/** Range tree over an array: the crossing segment around the middle is marked (suffix violet, prefix amber). */
export function MaxSubarrayIllustration() {
  const a = [-2, 1, -3, 4, -1, 2, 1, -5];
  const x = (i: number) => 14 + i * 22;
  return (
    <Svg>
      <Box x={100} y={12} label="[0,8)" color="var(--viz-frontier)" w={40} />
      <Box x={52} y={38} label="[0,4)" color="var(--viz-visited)" w={40} />
      <Box x={148} y={38} label="[4,8)" color="var(--viz-visited)" w={40} />
      {edge(100, 22, 56, 28)}
      {edge(100, 22, 144, 28)}
      {a.map((v, i) => {
        const color = i === 3 ? 'var(--viz-read)' : i >= 4 && i <= 6 ? 'var(--viz-frontier)' : 'var(--viz-muted)';
        return (
          <g key={i} style={{ color }}>
            <rect x={x(i) - 10} y={62} width={20} height={22} rx={4} fill="none" stroke="currentColor" strokeWidth={i >= 3 && i <= 6 ? 3 : 1.5} />
            <text x={x(i)} y={77} textAnchor="middle" fontSize="11" style={{ fill: 'var(--text-primary)' }}>{v}</text>
          </g>
        );
      })}
      <line x1={x(3) + 11} y1={56} x2={x(3) + 11} y2={90} stroke="var(--viz-current)" strokeWidth={2} strokeDasharray="3 3" />
    </Svg>
  );
}
