/**
 * Catalog-card illustrations for wave W4 intermediate-a (registry/intermediate.ts). Static SVG, decorative
 * (aria-hidden), drawn with currentColor and --viz-* tokens; no emoji, no gradients.
 * See ../ADDING_AN_ALGORITHM.md.
 */

/** Activity selection: bars on a number line, chosen ones solid green, overlapping ones dashed and struck (IntervalsRenderer.module.css). */
export function GreedyIllustration() {
  const x = (t: number) => 14 + t * 15;
  const rows: { s: number; e: number; kind: 'taken' | 'skipped' }[] = [
    { s: 1, e: 4, kind: 'taken' },
    { s: 3, e: 5, kind: 'skipped' },
    { s: 0, e: 6, kind: 'skipped' },
    { s: 5, e: 7, kind: 'taken' },
    { s: 8, e: 11, kind: 'taken' },
  ];
  return (
    <svg viewBox="0 0 200 96" width="100%" height="100%" aria-hidden="true" focusable="false">
      <line x1={x(4)} x2={x(4)} y1={10} y2={74} stroke="var(--viz-frontier)" strokeWidth={2} strokeDasharray="4 3" />
      <line x1={x(0)} x2={x(12)} y1={80} y2={80} stroke="var(--viz-muted)" strokeWidth={1.5} />
      {rows.map(({ s, e, kind }, i) => {
        const y = 14 + i * 12;
        const taken = kind === 'taken';
        return (
          <g key={i}>
            <rect
              x={x(s)}
              y={y}
              width={x(e) - x(s)}
              height={8}
              rx={2}
              fill={taken ? 'var(--viz-visited)' : 'none'}
              fillOpacity={taken ? 0.3 : undefined}
              stroke={taken ? 'var(--viz-visited)' : 'var(--viz-muted)'}
              strokeWidth={taken ? 2.5 : 1.5}
              strokeDasharray={taken ? undefined : '3 2'}
            />
            {!taken && <line x1={x(s)} x2={x(e)} y1={y + 4} y2={y + 4} stroke="var(--viz-muted)" strokeWidth={1.5} />}
          </g>
        );
      })}
    </svg>
  );
}
