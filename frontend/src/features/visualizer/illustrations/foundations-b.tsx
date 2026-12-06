/**
 * Catalog-card illustrations for wave W2 foundations-b (registry/foundations-b.ts). Static SVG, decorative
 * (aria-hidden), drawn with currentColor and --viz-* tokens; no emoji, no gradients.
 * See ../ADDING_AN_ALGORITHM.md.
 */

/** A recursion tree: the call on top of the stack (thick), calls waiting (dashed) and calls that returned. Same tokens as RecursionTreeRenderer.module.css. */
export function RecursionIllustration() {
  const W = 34;
  const H = 20;
  const box = (cx: number, cy: number, state: 'active' | 'waiting' | 'returned', label: string) => {
    const color = state === 'active' ? 'var(--viz-current)' : state === 'waiting' ? 'var(--viz-frontier)' : 'var(--viz-visited)';
    return (
      <g key={`${cx}-${cy}`}>
        <rect
          x={cx - W / 2}
          y={cy - H / 2}
          width={W}
          height={H}
          rx={5}
          fill="none"
          stroke={color}
          strokeWidth={state === 'active' ? 3 : 1.75}
          strokeDasharray={state === 'waiting' ? '4 3' : undefined}
        />
        <text x={cx} y={cy + 4} textAnchor="middle" fontSize="11" fontWeight="700" style={{ fill: 'var(--text-primary)' }}>{label}</text>
      </g>
    );
  };
  const edge = (x1: number, y1: number, x2: number, y2: number) => (
    <line key={`${x1}-${y1}-${x2}-${y2}`} x1={x1} y1={y1 + H / 2} x2={x2} y2={y2 - H / 2} stroke="var(--viz-muted)" strokeWidth={1.5} />
  );
  return (
    <svg viewBox="0 0 200 96" width="100%" height="100%" aria-hidden="true" focusable="false">
      {edge(100, 16, 52, 48)}
      {edge(100, 16, 148, 48)}
      {edge(52, 48, 28, 80)}
      {edge(52, 48, 76, 80)}
      {box(100, 16, 'waiting', 'f(3)')}
      {box(52, 48, 'waiting', 'f(2)')}
      {box(148, 48, 'returned', '2')}
      {box(28, 80, 'returned', '1')}
      {box(76, 80, 'active', 'f(1)')}
    </svg>
  );
}

/** The bits of an exponent (1101) with a, a^2, a^4, a^8 under them; the bits that are 1 pick which powers get multiplied in. Same tokens as BitsRenderer.module.css. */
export function BinaryExponentiationIllustration() {
  const bits = [1, 1, 0, 1];
  const powers = ['a⁸', 'a⁴', 'a²', 'a'];
  const CELL = 30;
  const X0 = 40;
  const x = (i: number) => X0 + i * (CELL + 8);
  return (
    <svg viewBox="0 0 200 96" width="100%" height="100%" aria-hidden="true" focusable="false">
      <g fontSize="13" textAnchor="middle">
        {bits.map((bit, i) => (
          <g key={i} style={{ color: bit === 1 ? 'var(--viz-current)' : 'var(--viz-muted)' }}>
            <rect x={x(i)} y={14} width={CELL} height={CELL} rx={5} fill={bit === 1 ? 'var(--viz-highlight-bg)' : 'none'} stroke="currentColor" strokeWidth={bit === 1 ? 2 : 1.5} />
            <text x={x(i) + CELL / 2} y={34} fontWeight="700" fill="currentColor">{bit}</text>
            <path d={`M${x(i) + CELL / 2} 50 v12`} stroke="currentColor" strokeWidth={1.5} fill="none" strokeDasharray={bit === 1 ? undefined : '3 3'} />
            <text x={x(i) + CELL / 2} y={78} fontWeight="700" style={{ fill: bit === 1 ? 'var(--viz-visited)' : 'var(--viz-muted)' }}>{powers[i]}</text>
          </g>
        ))}
      </g>
      <text x={100} y={92} textAnchor="middle" fontSize="11" style={{ fill: 'var(--text-muted)' }}>13 = 1101</text>
    </svg>
  );
}

/** A mask (101) as a row of bits with the items it picks under it: the set bits are the items in the subset. Same tokens as BitsRenderer.module.css. */
export function BitmaskIllustration() {
  const bits = [1, 0, 1];
  const items = ['C', 'B', 'A'];
  const CELL = 30;
  const x = (i: number) => 52 + i * (CELL + 10);
  return (
    <svg viewBox="0 0 200 96" width="100%" height="100%" aria-hidden="true" focusable="false">
      <text x={44} y={36} textAnchor="end" fontSize="12" fontWeight="700" style={{ fill: 'var(--text-primary)' }}>mask</text>
      <g fontSize="13" textAnchor="middle">
        {bits.map((bit, i) => (
          <g key={i} style={{ color: bit === 1 ? 'var(--viz-current)' : 'var(--viz-muted)' }}>
            <rect x={x(i)} y={16} width={CELL} height={CELL} rx={5} fill={bit === 1 ? 'var(--viz-highlight-bg)' : 'none'} stroke="currentColor" strokeWidth={bit === 1 ? 2 : 1.5} />
            <text x={x(i) + CELL / 2} y={36} fontWeight="700" fill="currentColor">{bit}</text>
            <rect x={x(i) + 3} y={58} width={CELL - 6} height={24} rx={12} fill="none" stroke={bit === 1 ? 'var(--viz-visited)' : 'var(--viz-muted)'} strokeWidth={bit === 1 ? 2 : 1.5} strokeDasharray={bit === 1 ? undefined : '3 3'} />
            <text x={x(i) + CELL / 2} y={75} fontWeight="700" style={{ fill: bit === 1 ? 'var(--viz-visited)' : 'var(--viz-muted)' }}>{items[i]}</text>
          </g>
        ))}
      </g>
    </svg>
  );
}

/** A sorted container (a set) with a new value dropped into its place: begin() on the first cell, the new cell thick. Same tokens as ContainerRenderer.module.css. */
export function SetMapPqIllustration() {
  const values = [1, 3, 4, 5, 7];
  const NEW = 2;
  const CELL = 28;
  const x = (i: number) => 24 + i * (CELL + 6);
  return (
    <svg viewBox="0 0 200 96" width="100%" height="100%" aria-hidden="true" focusable="false">
      <text x={x(0) + CELL / 2} y={22} textAnchor="middle" fontSize="11" fontWeight="700" style={{ fill: 'var(--viz-frontier)' }}>begin()</text>
      <g fontSize="13" textAnchor="middle">
        {values.map((v, i) => (
          <g key={v} style={{ color: i === NEW ? 'var(--viz-current)' : 'var(--viz-visited)' }}>
            <rect x={x(i)} y={32} width={CELL} height={CELL} rx={5} fill="none" stroke="currentColor" strokeWidth={i === NEW ? 4 : 2} />
            <text x={x(i) + CELL / 2} y={51} fontWeight="700" style={{ fill: 'var(--text-primary)' }}>{v}</text>
          </g>
        ))}
      </g>
      <path d={`M${x(NEW) + CELL / 2} 84 v-8 l-4 5 m4 -5 l4 5`} fill="none" stroke="var(--viz-current)" strokeWidth={2} />
      <text x={100} y={92} textAnchor="middle" fontSize="11" style={{ fill: 'var(--text-muted)' }}>insert(4): O(log N)</text>
    </svg>
  );
}

/** A mask (1011) and the submasks (s - 1) & mask visits: the bits outside the mask stay 0, so each row is a smaller subset of it. Same tokens as BitsRenderer.module.css. */
export function SubmaskIllustration() {
  const rows: { bits: number[]; label: string }[] = [
    { bits: [1, 0, 1, 1], label: 'mask' },
    { bits: [1, 0, 1, 0], label: 's' },
    { bits: [1, 0, 0, 1], label: 's' },
    { bits: [1, 0, 0, 0], label: 's' },
  ];
  const CELL = 18;
  const x = (i: number) => 66 + i * (CELL + 4);
  const y = (r: number) => 8 + r * (CELL + 5);
  return (
    <svg viewBox="0 0 200 96" width="100%" height="100%" aria-hidden="true" focusable="false">
      {rows.map((row, r) => (
        <g key={r} fontSize="11" textAnchor="middle">
          <text x={58} y={y(r) + 13} textAnchor="end" fontWeight="700" style={{ fill: 'var(--text-primary)' }}>{row.label}</text>
          {row.bits.map((bit, i) => (
            <g key={i} style={{ color: bit === 1 ? 'var(--viz-current)' : 'var(--viz-muted)' }}>
              <rect x={x(i)} y={y(r)} width={CELL} height={CELL} rx={3} fill={bit === 1 ? 'var(--viz-highlight-bg)' : 'none'} stroke="currentColor" strokeWidth={bit === 1 ? 2 : 1.25} opacity={r === 0 ? 1 : 0.9} />
              <text x={x(i) + CELL / 2} y={y(r) + 13} fontWeight="700" fill="currentColor">{bit}</text>
            </g>
          ))}
        </g>
      ))}
    </svg>
  );
}

/** A permutation tree: the root picks 1, 2 or 3, the picked branch picks again; edges carry the chosen number. Same tokens as RecursionTreeRenderer.module.css. */
export function PermutationsIllustration() {
  const W = 30;
  const H = 18;
  const box = (cx: number, cy: number, color: string, label: string, thick = false, dashed = false) => (
    <g key={`${cx}-${cy}`}>
      <rect x={cx - W / 2} y={cy - H / 2} width={W} height={H} rx={4} fill="none" stroke={color} strokeWidth={thick ? 3 : 1.75} strokeDasharray={dashed ? '4 3' : undefined} />
      <text x={cx} y={cy + 4} textAnchor="middle" fontSize="11" fontWeight="700" style={{ fill: 'var(--text-primary)' }}>{label}</text>
    </g>
  );
  const edge = (x1: number, y1: number, x2: number, y2: number, label: string) => (
    <g key={`${x1}-${x2}-${y2}`}>
      <line x1={x1} y1={y1 + H / 2} x2={x2} y2={y2 - H / 2} stroke="var(--viz-muted)" strokeWidth={1.5} />
      <text x={(x1 + x2) / 2 + (x2 < x1 ? -4 : 4)} y={(y1 + y2) / 2 + 4} textAnchor={x2 < x1 ? 'end' : 'start'} fontSize="11" style={{ fill: 'var(--text-muted)' }}>{label}</text>
    </g>
  );
  return (
    <svg viewBox="0 0 200 96" width="100%" height="100%" aria-hidden="true" focusable="false">
      {edge(100, 14, 40, 48, '1')}
      {edge(100, 14, 100, 48, '2')}
      {edge(100, 14, 160, 48, '3')}
      {edge(40, 48, 20, 82, '2')}
      {edge(40, 48, 60, 82, '3')}
      {box(100, 14, 'var(--viz-frontier)', 'k=0', false, true)}
      {box(40, 48, 'var(--viz-frontier)', '1', false, true)}
      {box(100, 48, 'var(--viz-muted)', '2')}
      {box(160, 48, 'var(--viz-muted)', '3')}
      {box(20, 82, 'var(--viz-visited)', '1 2')}
      {box(60, 82, 'var(--viz-current)', '1 3', true)}
    </svg>
  );
}

/** Pairs of equal values cancel under XOR: two rows of bits and the result with only the odd one out left. Same tokens as BitsRenderer.module.css. */
export function XorIllustration() {
  const rows: { label: string; bits: number[] }[] = [
    { label: '5', bits: [0, 1, 0, 1] },
    { label: '5', bits: [0, 1, 0, 1] },
    { label: '^', bits: [0, 0, 0, 0] },
  ];
  const CELL = 20;
  const x = (i: number) => 66 + i * (CELL + 5);
  const y = (r: number) => 10 + r * (CELL + 8) + (r === 2 ? 6 : 0);
  return (
    <svg viewBox="0 0 200 96" width="100%" height="100%" aria-hidden="true" focusable="false">
      {rows.map((row, r) => (
        <g key={r} fontSize="12" textAnchor="middle">
          <text x={56} y={y(r) + 14} textAnchor="end" fontWeight="700" style={{ fill: 'var(--text-primary)' }}>{row.label}</text>
          {row.bits.map((bit, i) => (
            <g key={i} style={{ color: bit === 1 ? 'var(--viz-current)' : 'var(--viz-muted)' }}>
              <rect x={x(i)} y={y(r)} width={CELL} height={CELL} rx={4} fill={bit === 1 ? 'var(--viz-highlight-bg)' : 'none'} stroke="currentColor" strokeWidth={r === 2 ? 2.5 : bit === 1 ? 2 : 1.5} strokeDasharray={r === 2 ? '3 2' : undefined} />
              <text x={x(i) + CELL / 2} y={y(r) + 14} fontWeight="700" fill="currentColor">{bit}</text>
            </g>
          ))}
        </g>
      ))}
      <line x1={60} y1={65} x2={160} y2={65} stroke="var(--viz-muted)" strokeWidth={1.5} />
    </svg>
  );
}
