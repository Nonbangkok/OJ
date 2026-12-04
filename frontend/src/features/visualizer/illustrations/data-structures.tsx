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

/** An insert opening a gap: each element moves one slot to the right, last one first. */
export function ShiftingElementsIllustration() {
  const size = 22;
  const pitch = size + 4;
  const x0 = 14;
  const cx = (i: number) => x0 + i * pitch + size / 2;
  const row: { v?: number; k: Kind }[] = [{ v: 10, k: 'used' }, { v: 20, k: 'used' }, { v: 30, k: 'read' }, { v: 30, k: 'write' }, { v: 40, k: 'spare' }, { k: 'spare' }, { k: 'spare' }];
  return (
    <svg viewBox="0 0 200 96" width="100%" height="100%" aria-hidden="true" focusable="false">
      <Row x={x0} y={38} size={size} gap={4} cells={row} />
      <g style={{ color: 'var(--viz-current)' }}>
        <path d={`M${cx(2)} 30 q${pitch / 2} -16 ${pitch} 0`} fill="none" stroke="currentColor" strokeWidth={1.8} />
        <path d={`M${cx(3) - 4} 25 l4 6 l3 -7 z`} fill="currentColor" />
      </g>
      <g fontSize="10" textAnchor="middle" style={{ fill: 'var(--viz-frontier)' }}>
        <text x={cx(2)} y={78}>pos</text>
        <text x={cx(3)} y={90}>i</text>
      </g>
      <text x={x0} y={16} fontSize="10" style={{ fill: 'var(--text-muted)' }}>mData[i] = mData[i - 1]</text>
    </svg>
  );
}

/** A stack lying in an array: the bottom at index 0, top at mData[mSize - 1], push and pop both at the right end. */
export function ArrayStackIllustration() {
  const size = 22;
  const pitch = size + 4;
  const x0 = 14;
  const cx = (i: number) => x0 + i * pitch + size / 2;
  const row: { v?: number; k: Kind }[] = [{ v: 7, k: 'used' }, { v: 2, k: 'used' }, { v: 9, k: 'used' }, { v: 4, k: 'write' }, { k: 'spare' }, { k: 'spare' }, { k: 'spare' }];
  return (
    <svg viewBox="0 0 200 96" width="100%" height="100%" aria-hidden="true" focusable="false">
      <Row x={x0} y={34} size={size} gap={4} cells={row} />
      <g fontSize="10" textAnchor="middle">
        <text x={cx(0)} y={78} style={{ fill: 'var(--text-muted)' }}>bottom</text>
        <text x={cx(3)} y={78} style={{ fill: 'var(--viz-frontier)' }}>top</text>
        <text x={cx(4)} y={90} style={{ fill: 'var(--viz-frontier)' }}>mSize</text>
      </g>
      <g style={{ color: 'var(--viz-current)' }}>
        <path d={`M${cx(3)} 10 v14`} stroke="currentColor" strokeWidth={2} fill="none" />
        <path d={`M${cx(3) - 4} 22 l4 7 l4 -7 z`} fill="currentColor" />
      </g>
      <text x={cx(3) + 8} y={20} fontSize="10" style={{ fill: 'var(--text-muted)' }}>push / pop</text>
    </svg>
  );
}
