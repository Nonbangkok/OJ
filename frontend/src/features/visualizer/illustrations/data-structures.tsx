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

/** A queue on a ring: the array's end joins its start, mFront walks round and the queue wraps over the seam. */
export function RingBufferIllustration() {
  const cap = 8;
  const cx = 100;
  const cy = 48;
  const R = 32;
  const r = 9;
  const at = (i: number, radius = R) => {
    const a = (2 * Math.PI * i) / cap - Math.PI / 2;
    return { x: cx + radius * Math.cos(a), y: cy + radius * Math.sin(a) };
  };
  // slots 6, 7, 0, 1 hold the queue (front = 6, back = 1); the rest are spare
  const kinds: Kind[] = ['used', 'write', 'spare', 'spare', 'spare', 'spare', 'read', 'used'];
  const values = [8, 9, undefined, undefined, undefined, undefined, 6, 7];
  return (
    <svg viewBox="0 0 200 96" width="100%" height="100%" aria-hidden="true" focusable="false">
      <circle cx={cx} cy={cy} r={R} fill="none" stroke="var(--viz-muted)" strokeWidth={1} strokeDasharray="1 4" />
      {kinds.map((k, i) => {
        const p = at(i);
        return (
          <g key={i}>
            <circle
              cx={p.x}
              cy={p.y}
              r={r}
              fill="var(--background-primary)"
              stroke={STROKE[k]}
              strokeWidth={k === 'read' || k === 'write' ? 3 : k === 'spare' ? 1.5 : 2}
              strokeDasharray={k === 'spare' ? '3 2' : k === 'read' ? '5 2' : undefined}
            />
            {values[i] !== undefined ? (
              <text x={p.x} y={p.y} fontSize="10" textAnchor="middle" dominantBaseline="central" style={{ fill: 'var(--text-primary)' }}>
                {values[i]}
              </text>
            ) : null}
          </g>
        );
      })}
      <g fontSize="10" style={{ fill: 'var(--viz-frontier)' }}>
        <text x={at(6, R + 2).x - 14} y={at(6, R + 2).y + 3} textAnchor="end">front</text>
        <text x={at(1, R + 2).x + 14} y={at(1, R + 2).y - 3}>back</text>
      </g>
      <text x={cx} y={cy} fontSize="9" textAnchor="middle" dominantBaseline="central" style={{ fill: 'var(--text-muted)' }}>% mCap</text>
    </svg>
  );
}

/** Build-heap: the parents are repaired one by one from the last one up to the root, leaves left alone. */
export function HeapOperationsIllustration() {
  const R = 10;
  const values = [9, 8, 7, 3, 5, 2, 6];
  const px = (i: number) => {
    const level = Math.floor(Math.log2(i + 1));
    return 116 + (((i + 1 - 2 ** level) + 0.5) / 2 ** level - 0.5) * 116;
  };
  const py = (i: number) => 14 + Math.floor(Math.log2(i + 1)) * 26;
  const parent = (i: number) => i <= 2;
  return (
    <svg viewBox="0 0 200 96" width="100%" height="100%" aria-hidden="true" focusable="false">
      {values.map((_, i) =>
        i > 0 ? (
          <line key={`e${i}`} x1={px((i - 1) >> 1)} y1={py((i - 1) >> 1)} x2={px(i)} y2={py(i)} stroke="var(--viz-muted)" strokeWidth="1.5" />
        ) : null,
      )}
      {values.map((v, i) => (
        <g key={`n${i}`}>
          <circle
            cx={px(i)}
            cy={py(i)}
            r={R}
            fill="var(--background-primary)"
            stroke={i === 2 ? 'var(--viz-current)' : parent(i) ? 'var(--viz-read)' : 'var(--viz-visited)'}
            strokeWidth={i === 2 ? 3.5 : 2}
            strokeDasharray={parent(i) && i !== 2 ? '4 2' : undefined}
          />
          <text x={px(i)} y={py(i)} textAnchor="middle" dominantBaseline="central" fontSize="10" fontWeight="700" style={{ fill: 'var(--text-primary)' }}>
            {v}
          </text>
        </g>
      ))}
      <g style={{ color: 'var(--viz-frontier)' }}>
        <path d="M22 62 v-34" stroke="currentColor" strokeWidth={1.8} fill="none" />
        <path d="M17 32 l5 -8 l5 8 z" fill="currentColor" />
      </g>
      <text x={8} y={78} fontSize="10" style={{ fill: 'var(--text-muted)' }}>i = mSize / 2 .. 0</text>
      <text x={8} y={90} fontSize="10" style={{ fill: 'var(--text-muted)' }}>fixDown(i)</text>
    </svg>
  );
}
