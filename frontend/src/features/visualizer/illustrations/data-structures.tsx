/**
 * Catalog-card illustrations for wave W8 data-structures (registry/data-structures.ts). Static SVG, decorative
 * (aria-hidden), drawn with currentColor and --viz-* tokens; no emoji, no gradients.
 * See ../ADDING_AN_ALGORITHM.md.
 */

type Kind = 'used' | 'spare' | 'read' | 'write';
const STROKE: Record<Kind, string> = {
  used: 'var(--viz-visited)',
  spare: 'var(--viz-muted)',
  read: 'var(--viz-read)',
  write: 'var(--viz-current)',
};

/** A row of array slots: solid = live, dashed = spare, thick dashed = read, thick solid = write. */
function Row({ x, y, size = 20, gap = 3, cells }: { x: number; y: number; size?: number; gap?: number; cells: { v?: number; k: Kind }[] }) {
  return (
    <g fontSize="11" textAnchor="middle">
      {cells.map((c, i) => (
        <g key={i}>
          <rect
            x={x + i * (size + gap)}
            y={y}
            width={size}
            height={size}
            rx={3}
            fill="none"
            stroke={STROKE[c.k]}
            strokeWidth={c.k === 'read' || c.k === 'write' ? 3 : c.k === 'spare' ? 1.5 : 2}
            strokeDasharray={c.k === 'spare' ? '3 2' : c.k === 'read' ? '5 2' : undefined}
          />
          {c.v !== undefined ? (
            <text x={x + i * (size + gap) + size / 2} y={y + size / 2 + 4} style={{ fill: 'var(--text-primary)' }}>
              {c.v}
            </text>
          ) : null}
        </g>
      ))}
    </g>
  );
}

/** mSize live slots out of mCap, doubling into a new array. */
export function DynamicArrayIllustration() {
  const old: { v?: number; k: Kind }[] = [{ v: 4, k: 'used' }, { v: 8, k: 'read' }, { v: 1, k: 'used' }, { v: 6, k: 'used' }];
  const next: { v?: number; k: Kind }[] = [
    { v: 4, k: 'used' }, { v: 8, k: 'write' }, { k: 'spare' }, { k: 'spare' }, { k: 'spare' }, { k: 'spare' }, { k: 'spare' }, { k: 'spare' },
  ];
  return (
    <svg viewBox="0 0 200 96" width="100%" height="100%" aria-hidden="true" focusable="false">
      <Row x={12} y={12} cells={old} />
      <text x={124} y={27} fontSize="10" style={{ fill: 'var(--text-muted)' }}>mCap = 4</text>
      <path d="M62 38 v10" stroke="currentColor" strokeWidth={1.5} fill="none" />
      <path d="M58 46 l4 6 l4 -6 z" fill="currentColor" />
      <Row x={12} y={58} cells={next} />
      <text x={12} y={92} fontSize="10" style={{ fill: 'var(--text-muted)' }}>new T[2 * mCap]</text>
    </svg>
  );
}
