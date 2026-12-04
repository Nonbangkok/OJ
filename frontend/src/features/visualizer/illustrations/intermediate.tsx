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

/** Merge sort: the array splits into halves, then the halves merge into a sorted run (MergeSortRenderer.module.css). */
export function MergeSortIllustration() {
  const CELL = 20;
  const cell = (x: number, y: number, v: number, color: string, w = 1.5) => (
    <g key={`${x}-${y}`} style={{ color }}>
      <rect x={x} y={y} width={CELL} height={CELL} rx={4} fill="none" stroke="currentColor" strokeWidth={w} />
      <text x={x + CELL / 2} y={y + 14} textAnchor="middle" fontSize="11" style={{ fill: 'var(--text-primary)' }}>{v}</text>
    </g>
  );
  const top = [5, 2, 4, 6, 1, 3];
  const rowX = (i: number, gap = 0) => 36 + i * (CELL + 3) + (i >= 3 ? gap : 0);
  return (
    <svg viewBox="0 0 200 96" width="100%" height="100%" aria-hidden="true" focusable="false">
      {top.map((v, i) => cell(rowX(i), 8, v, 'var(--viz-muted)'))}
      <line x1={rowX(3) - 2} x2={rowX(3) - 2} y1={4} y2={32} stroke="var(--viz-read)" strokeWidth={2} strokeDasharray="4 3" />
      {[2, 4, 5].map((v, i) => cell(rowX(i), 38, v, 'var(--viz-visited)'))}
      {[1, 3, 6].map((v, i) => cell(rowX(i + 3, 8), 38, v, 'var(--viz-visited)'))}
      <path d={`M${rowX(0) + 4} 62 v4 h${rowX(5) + CELL - rowX(0) - 8} v-4`} fill="none" stroke="var(--text-muted)" strokeWidth={1.5} />
      {[1, 2, 3, 4, 5, 6].map((v, i) => cell(rowX(i), 70, v, 'var(--viz-visited)', 2.5))}
    </svg>
  );
}
