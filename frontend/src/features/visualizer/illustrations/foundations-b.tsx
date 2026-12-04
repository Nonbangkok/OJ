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
