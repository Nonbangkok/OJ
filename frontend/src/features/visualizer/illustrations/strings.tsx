/**
 * Catalog-card illustrations for wave W5 intermediate-b (registry/strings.ts). Static SVG, decorative
 * (aria-hidden), drawn with currentColor and --viz-* tokens; no emoji, no gradients.
 * See ../ADDING_AN_ALGORITHM.md.
 */

/** A row of values and a stack of indices on the right: the small values were popped by the 5. */
export function MonotonicStackIllustration() {
  const values = [4, 2, 1, 5];
  const popped = [1, 2];
  return (
    <svg viewBox="0 0 200 96" width="100%" height="100%" aria-hidden="true" focusable="false">
      <g fontSize="12" textAnchor="middle">
        {values.map((v, i) => {
          const x = 10 + i * 30;
          const isPopped = popped.includes(i);
          const isCur = i === 3;
          return (
            <g key={i} style={{ color: isCur ? 'var(--viz-current)' : isPopped ? 'var(--viz-result)' : 'var(--viz-muted)' }}>
              <rect x={x} y={34} width={26} height={26} rx={4} fill="none" stroke="currentColor" strokeWidth={isCur ? 2.5 : 1.5} strokeDasharray={isPopped ? '3 2' : undefined} />
              <text x={x + 13} y={52} style={{ fill: 'var(--text-primary)' }}>{v}</text>
            </g>
          );
        })}
      </g>
      <g style={{ color: 'var(--viz-frontier)' }} fontSize="11" textAnchor="middle">
        <rect x={150} y={20} width={34} height={20} rx={3} fill="none" stroke="currentColor" strokeWidth={2.5} />
        <rect x={150} y={44} width={34} height={20} rx={3} fill="none" stroke="currentColor" strokeWidth={1.5} strokeDasharray="3 2" opacity={0.5} />
        <rect x={150} y={68} width={34} height={20} rx={3} fill="none" stroke="currentColor" strokeWidth={1.5} />
        <text x={167} y={34} style={{ fill: 'var(--text-primary)' }}>5</text>
        <text x={167} y={82} style={{ fill: 'var(--text-primary)' }}>4</text>
      </g>
      <path d="M118 47 h26 m-5 -4 l5 4 l-5 4" fill="none" stroke="var(--viz-visited)" strokeWidth={1.5} />
    </svg>
  );
}

/** Values with a sliding window bracket and a deque of strictly falling values below. */
export function MonotonicQueueIllustration() {
  const values = [5, 3, 4, 1, 2, 6];
  return (
    <svg viewBox="0 0 200 96" width="100%" height="100%" aria-hidden="true" focusable="false">
      <g fontSize="11" textAnchor="middle">
        {values.map((v, i) => {
          const x = 10 + i * 30;
          const inWin = i >= 2 && i <= 4;
          return (
            <g key={i} style={{ color: inWin ? 'var(--viz-current)' : 'var(--viz-muted)' }} opacity={inWin ? 1 : 0.5}>
              <rect x={x} y={20} width={24} height={24} rx={4} fill="none" stroke="currentColor" strokeWidth={inWin ? 2 : 1.5} />
              <text x={x + 12} y={36} style={{ fill: 'var(--text-primary)' }}>{v}</text>
            </g>
          );
        })}
      </g>
      <path d="M68 52 v6 h84 v-6" fill="none" stroke="var(--viz-current)" strokeWidth={1.5} />
      <g style={{ color: 'var(--viz-frontier)' }} fontSize="11" textAnchor="middle">
        <rect x={52} y={68} width={26} height={20} rx={3} fill="none" stroke="currentColor" strokeWidth={2.5} />
        <rect x={82} y={68} width={26} height={20} rx={3} fill="none" stroke="currentColor" strokeWidth={1.5} />
        <rect x={112} y={68} width={26} height={20} rx={3} fill="none" stroke="currentColor" strokeWidth={1.5} strokeDasharray="3 2" />
        <text x={65} y={82} style={{ fill: 'var(--text-primary)' }}>4</text>
        <text x={95} y={82} style={{ fill: 'var(--text-primary)' }}>2</text>
      </g>
    </svg>
  );
}

/** Three overlapping bars on a number line and a dashed sweep line through the middle. */
export function SweepLineIllustration() {
  const bars = [
    { x1: 20, x2: 90, y: 22 },
    { x1: 50, x2: 120, y: 38 },
    { x1: 90, x2: 160, y: 54 },
    { x1: 150, x2: 184, y: 70 },
  ];
  return (
    <svg viewBox="0 0 200 96" width="100%" height="100%" aria-hidden="true" focusable="false">
      {bars.map((b, i) => {
        const active = b.x1 <= 90 && b.x2 >= 90;
        return (
          <g key={i} style={{ color: active ? 'var(--viz-current)' : 'var(--viz-muted)' }}>
            <line x1={b.x1} x2={b.x2} y1={b.y} y2={b.y} stroke="currentColor" strokeWidth={active ? 5 : 3} />
            <circle cx={b.x1} cy={b.y} r={3.5} fill="var(--background-primary)" stroke="currentColor" strokeWidth={2} />
            <circle cx={b.x2} cy={b.y} r={3.5} fill="var(--background-primary)" stroke="currentColor" strokeWidth={2} />
          </g>
        );
      })}
      <line x1={90} x2={90} y1={8} y2={82} stroke="var(--viz-result)" strokeWidth={2} strokeDasharray="5 3" />
      <line x1={12} x2={188} y1={82} y2={82} stroke="var(--viz-muted)" strokeWidth={1.5} />
    </svg>
  );
}
