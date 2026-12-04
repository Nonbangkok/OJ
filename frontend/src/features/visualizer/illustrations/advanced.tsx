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

/** Prim growing from node 1: tree nodes and edges green, nodes waiting in the heap dashed amber (GraphRenderer's settled / frontier). */
export function PrimIllustration() {
  const nodes: [number, number, string, 'tree' | 'frontier' | 'idle'][] = [
    [36, 48, '1', 'tree'],
    [84, 22, '3', 'tree'],
    [92, 74, '2', 'tree'],
    [146, 30, '4', 'frontier'],
    [160, 72, '5', 'frontier'],
  ];
  const edges: [number, number, 'tree' | 'cut' | 'idle', string][] = [
    [0, 1, 'tree', '1'],
    [1, 2, 'tree', '2'],
    [0, 2, 'idle', '4'],
    [2, 3, 'cut', '5'],
    [1, 3, 'idle', '8'],
    [1, 4, 'idle', '6'],
  ];
  return (
    <svg viewBox="0 0 200 96" width="100%" height="100%" aria-hidden="true" focusable="false">
      {edges.map(([a, b, kind, w]) => {
        const [x1, y1] = nodes[a];
        const [x2, y2] = nodes[b];
        const color = kind === 'tree' ? 'var(--viz-visited)' : kind === 'cut' ? 'var(--viz-read)' : 'var(--viz-muted)';
        return (
          <g key={`${a}-${b}`} style={{ color }}>
            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="currentColor" strokeWidth={kind === 'idle' ? 1.5 : 3.5} />
            <text x={(x1 + x2) / 2 + 4} y={(y1 + y2) / 2 - 4} fontSize="11" fontWeight="600" textAnchor="middle" fill="currentColor">{w}</text>
          </g>
        );
      })}
      <g fontSize="11" fontWeight="700" textAnchor="middle">
        {nodes.map(([x, y, id, state]) => (
          <g key={id}>
            <circle
              cx={x}
              cy={y}
              r={NODE_R}
              fill="var(--background-primary)"
              stroke={state === 'tree' ? 'var(--viz-visited)' : state === 'frontier' ? 'var(--viz-frontier)' : 'var(--viz-muted)'}
              strokeWidth={state === 'idle' ? 1.5 : 3}
              strokeDasharray={state === 'frontier' ? '4 3' : undefined}
            />
            <text x={x} y={y + 4} style={{ fill: 'var(--text-primary)' }}>{id}</text>
          </g>
        ))}
      </g>
    </svg>
  );
}

/** The exponent's bits above two 2x2 matrices: result written (thick), a read (dashed). Same tokens as MatrixPowerRenderer. */
export function MatrixPowerIllustration() {
  const bits = ['1', '0', '1', '0'];
  const matrix = (x: number, rows: string[][], style: 'written' | 'read') => (
    <g style={{ color: style === 'written' ? 'var(--viz-current)' : 'var(--viz-read)' }}>
      <rect
        x={x}
        y={44}
        width={72}
        height={44}
        rx={6}
        fill="none"
        stroke="currentColor"
        strokeWidth={style === 'written' ? 3.5 : 1.5}
        strokeDasharray={style === 'read' ? '5 3' : undefined}
      />
      <g fontSize="12" fontWeight="600" textAnchor="middle" style={{ fill: 'var(--text-primary)' }}>
        {rows.map((row, r) =>
          row.map((cell, c) => (
            <text key={`${r}-${c}`} x={x + 20 + c * 32} y={62 + r * 18}>{cell}</text>
          )),
        )}
      </g>
    </g>
  );
  return (
    <svg viewBox="0 0 200 96" width="100%" height="100%" aria-hidden="true" focusable="false">
      <g fontSize="11" fontWeight="600" textAnchor="middle">
        {bits.map((b, i) => {
          const done = i === bits.length - 1;
          const current = i === bits.length - 2;
          return (
            <g key={i} style={{ color: current ? 'var(--viz-current)' : 'var(--viz-muted)' }}>
              <rect
                x={50 + i * 24}
                y={8}
                width={20}
                height={24}
                rx={4}
                fill="none"
                stroke="currentColor"
                strokeWidth={current ? 3 : 1.5}
                strokeDasharray={done ? '3 2' : undefined}
              />
              <text x={60 + i * 24} y={25} style={{ fill: done ? 'var(--text-muted)' : 'var(--text-primary)' }}>{b}</text>
            </g>
          );
        })}
      </g>
      {matrix(16, [['2', '1'], ['1', '1']], 'written')}
      {matrix(112, [['5', '3'], ['3', '2']], 'read')}
    </svg>
  );
}

/** Dense Prim: four points on the plane, the tree grown so far green, the key[] row of costs underneath. Same tokens as GraphRenderer. */
export function PrimDenseIllustration() {
  const pts: [number, number, string][] = [
    [30, 30, '0'],
    [80, 54, '1'],
    [150, 22, '2'],
    [124, 66, '3'],
  ];
  const tree: [number, number, string][] = [
    [0, 1, '4'],
    [1, 3, '3'],
  ];
  const keys = ['0', '4', '9', '3'];
  return (
    <svg viewBox="0 0 200 96" width="100%" height="100%" aria-hidden="true" focusable="false">
      {tree.map(([a, b, w]) => (
        <g key={`${a}-${b}`} style={{ color: 'var(--viz-visited)' }}>
          <line x1={pts[a][0]} y1={pts[a][1]} x2={pts[b][0]} y2={pts[b][1]} stroke="currentColor" strokeWidth={3.5} />
          <text x={(pts[a][0] + pts[b][0]) / 2} y={(pts[a][1] + pts[b][1]) / 2 - 5} fontSize="11" fontWeight="600" textAnchor="middle" fill="currentColor">{w}</text>
        </g>
      ))}
      <line x1={pts[1][0]} y1={pts[1][1]} x2={pts[2][0]} y2={pts[2][1]} stroke="var(--viz-read)" strokeWidth={1.5} strokeDasharray="4 3" />
      <g fontSize="11" fontWeight="700" textAnchor="middle">
        {pts.map(([x, y, id], i) => (
          <g key={id}>
            <circle
              cx={x}
              cy={y}
              r={NODE_R}
              fill="var(--background-primary)"
              stroke={i === 2 ? 'var(--viz-frontier)' : 'var(--viz-visited)'}
              strokeWidth={3}
              strokeDasharray={i === 2 ? '4 3' : undefined}
            />
            <text x={x} y={y + 4} style={{ fill: 'var(--text-primary)' }}>{id}</text>
          </g>
        ))}
      </g>
      <g fontSize="11" fontWeight="600" textAnchor="middle">
        {keys.map((k, i) => (
          <g key={i} style={{ color: 'var(--viz-muted)' }}>
            <rect x={56 + i * 26} y={78} width={22} height={16} rx={3} fill="none" stroke="currentColor" strokeWidth={1.5} />
            <text x={67 + i * 26} y={90} style={{ fill: 'var(--text-primary)' }}>{k}</text>
          </g>
        ))}
      </g>
    </svg>
  );
}
