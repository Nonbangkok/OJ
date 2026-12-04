/**
 * Catalog-card illustrations for wave W6 advanced-a (registry/advanced.ts). Static SVG, decorative
 * (aria-hidden), drawn with currentColor and --viz-* tokens; no emoji, no gradients.
 * See ../ADDING_AN_ALGORITHM.md.
 */

const NODE_R = 9;

const GRAPH_NODES: [number, number, string][] = [
  [40, 28, '1'],
  [100, 18, '2'],
  [160, 34, '4'],
  [62, 72, '3'],
  [126, 76, '5'],
];

/** The lesson graph: accepted edges thick green, a skipped edge dashed grey (same tokens as GraphRenderer / KruskalRenderer). */
export function KruskalIllustration() {
  const pos = (i: number) => GRAPH_NODES[i];
  const line = (a: number, b: number, kind: 'tree' | 'skip' | 'idle', w: string) => {
    const [x1, y1] = pos(a);
    const [x2, y2] = pos(b);
    const color = kind === 'tree' ? 'var(--viz-visited)' : 'var(--viz-muted)';
    return (
      <g key={`${a}-${b}`} style={{ color }}>
        <line
          x1={x1}
          y1={y1}
          x2={x2}
          y2={y2}
          stroke="currentColor"
          strokeWidth={kind === 'tree' ? 3.5 : 1.5}
          strokeDasharray={kind === 'skip' ? '4 3' : undefined}
        />
        <text x={(x1 + x2) / 2} y={(y1 + y2) / 2 - 4} fontSize="11" fontWeight="600" textAnchor="middle" fill="currentColor">{w}</text>
      </g>
    );
  };
  return (
    <svg viewBox="0 0 200 96" width="100%" height="100%" aria-hidden="true" focusable="false">
      {line(0, 1, 'skip', '4')}
      {line(0, 3, 'tree', '1')}
      {line(1, 3, 'tree', '2')}
      {line(1, 2, 'tree', '5')}
      {line(3, 4, 'idle', '6')}
      {line(2, 4, 'tree', '3')}
      <g fontSize="11" fontWeight="700" textAnchor="middle">
        {GRAPH_NODES.map(([x, y, id]) => (
          <g key={id}>
            <circle cx={x} cy={y} r={NODE_R} fill="var(--background-primary)" stroke="var(--viz-muted)" strokeWidth={1.5} />
            <text x={x} y={y + 4} style={{ fill: 'var(--text-primary)' }}>{id}</text>
          </g>
        ))}
      </g>
    </svg>
  );
}
