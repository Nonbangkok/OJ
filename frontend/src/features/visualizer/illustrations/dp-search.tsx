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
      <text x={162} y={48} fontSize="10" style={{ fill: 'var(--viz-read)' }}>memo</text>
    </Svg>
  );
}
