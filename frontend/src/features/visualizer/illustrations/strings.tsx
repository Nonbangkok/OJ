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
