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

/** Backtracking on the prime ring: the ring being built on the left, the candidates per position on the right (BacktrackRenderer.module.css). */
export function StateSpaceSearchIllustration() {
  const ring = [1, 4, 3, 2, 5, 6];
  const cx = 52;
  const cy = 48;
  const R = 30;
  const pt = (i: number) => {
    const a = -Math.PI / 2 + (2 * Math.PI * i) / ring.length;
    return { x: cx + R * Math.cos(a), y: cy + R * Math.sin(a) };
  };
  // Candidate columns: green solid = placed, red cross = pruned, grey dash = already in the ring, hollow dot = undone.
  const grid: ('chosen' | 'pruned' | 'used' | 'done' | 'idle')[][] = [
    ['chosen', 'pruned', 'used'],
    ['pruned', 'chosen', 'done'],
    ['idle', 'pruned', 'chosen'],
  ];
  const gx = 112;
  const gy = 22;
  const S = 24;
  return (
    <svg viewBox="0 0 200 96" width="100%" height="100%" aria-hidden="true" focusable="false">
      {ring.map((_, i) => {
        const a = pt(i);
        const b = pt((i + 1) % ring.length);
        const last = i === ring.length - 1;
        return (
          <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={last ? 'var(--viz-current)' : 'var(--viz-visited)'} strokeWidth={last ? 2 : 3} strokeDasharray={last ? '4 3' : undefined} />
        );
      })}
      {ring.map((v, i) => {
        const p = pt(i);
        return (
          <g key={i} style={{ color: 'var(--viz-visited)' }}>
            <circle cx={p.x} cy={p.y} r={10} fill="none" stroke="currentColor" strokeWidth={2.5} style={{ fill: 'var(--background-primary)' }} />
            <text x={p.x} y={p.y + 4} textAnchor="middle" fontSize="11" style={{ fill: 'var(--text-primary)' }}>{v}</text>
          </g>
        );
      })}
      {grid.map((col, c) =>
        col.map((state, r) => {
          const x = gx + c * S + S / 2;
          const y = gy + r * S + S / 2;
          return (
            <g key={`${c}-${r}`}>
              <rect x={x - S / 2 + 1} y={y - S / 2 + 1} width={S - 2} height={S - 2} rx={3} fill="none" stroke="var(--viz-muted)" strokeOpacity={state === 'chosen' ? 1 : 0.4} strokeWidth={state === 'chosen' ? 2.5 : 1} />
              {state === 'chosen' && <circle cx={x} cy={y} r={5} fill="var(--viz-visited)" />}
              {state === 'done' && <circle cx={x} cy={y} r={5} fill="var(--viz-visited)" fillOpacity={0.3} />}
              {state === 'used' && <line x1={x - 5} y1={y} x2={x + 5} y2={y} stroke="var(--viz-muted)" strokeWidth={2.5} />}
              {state === 'pruned' && (
                <g stroke="var(--viz-result)" strokeWidth={2.5}>
                  <line x1={x - 5} y1={y - 5} x2={x + 5} y2={y + 5} />
                  <line x1={x - 5} y1={y + 5} x2={x + 5} y2={y - 5} />
                </g>
              )}
            </g>
          );
        }),
      )}
    </svg>
  );
}

/** 1D DP: ways[] filling in, the three cells ways[5] reads dashed, the cell being built thick (DpStripRenderer.module.css). */
export function DpBasicsIllustration() {
  const values = [1, 1, 2, 4, 7, 13];
  const CELL = 24;
  const x = (i: number) => 22 + i * (CELL + 4);
  const style = (i: number): { color: string; w: number; dash?: string } =>
    i === 5 ? { color: 'var(--viz-current)', w: 4 } : i >= 2 && i <= 4 ? { color: 'var(--viz-read)', w: 2, dash: '4 3' } : { color: 'var(--viz-visited)', w: 2 };
  return (
    <svg viewBox="0 0 200 96" width="100%" height="100%" aria-hidden="true" focusable="false">
      {[2, 3, 4].map((i) => (
        <path
          key={i}
          d={`M${x(i) + CELL / 2} 30 v-${8 + (5 - i) * 4} H${x(5) + CELL / 2} v${8 + (5 - i) * 4}`}
          fill="none"
          stroke="var(--viz-read)"
          strokeWidth={1.5}
          strokeDasharray="4 3"
        />
      ))}
      <g fontSize="11" textAnchor="middle">
        {values.map((v, i) => {
          const s = style(i);
          return (
            <g key={i} style={{ color: s.color }}>
              <rect x={x(i)} y={34} width={CELL} height={CELL} rx={4} fill="none" stroke="currentColor" strokeWidth={s.w} strokeDasharray={s.dash} />
              <text x={x(i) + CELL / 2} y={50} style={{ fill: 'var(--text-primary)' }}>{v}</text>
              <text x={x(i) + CELL / 2} y={74} style={{ fill: 'var(--text-muted)' }}>{i}</text>
            </g>
          );
        })}
      </g>
    </svg>
  );
}

/** Deadline jobs: jobs back to back, each with its deadline mark; the one running late reads "+1" (JobsRenderer). */
export function DeadlineJobsIllustration() {
  const x = (t: number) => 20 + t * 12;
  const rows: { s: number; e: number; d: number; late: boolean }[] = [
    { s: 0, e: 3, d: 6, late: false },
    { s: 3, e: 5, d: 8, late: false },
    { s: 5, e: 6, d: 9, late: false },
    { s: 6, e: 10, d: 9, late: true },
  ];
  return (
    <svg viewBox="0 0 200 96" width="100%" height="100%" aria-hidden="true" focusable="false">
      <line x1={x(0)} x2={x(13)} y1={76} y2={76} stroke="var(--viz-muted)" strokeWidth={1.5} />
      {rows.map(({ s, e, d, late }, i) => {
        const y = 12 + i * 16;
        return (
          <g key={i}>
            <rect x={x(s)} y={y} width={x(e) - x(s)} height={10} rx={2} fill="var(--viz-visited)" fillOpacity={0.3} stroke={late ? 'var(--viz-result)' : 'var(--viz-visited)'} strokeWidth={late ? 3 : 2} strokeDasharray={late ? '4 2' : undefined} />
            <line x1={x(d)} x2={x(d)} y1={y - 3} y2={y + 13} stroke="var(--viz-frontier)" strokeWidth={3} />
          </g>
        );
      })}
      <text x={x(10) + 6} y={12 + 3 * 16 + 9} fontSize="11" style={{ fill: 'var(--viz-result)' }}>+1</text>
    </svg>
  );
}

/** Refuel: the road with stations, reach as a thick bar, the target as a dashed flag (RoadRenderer). */
export function RefuelIllustration() {
  const x = (v: number) => 16 + v * 1.5;
  return (
    <svg viewBox="0 0 200 96" width="100%" height="100%" aria-hidden="true" focusable="false">
      <line x1={x(0)} x2={x(120)} y1={58} y2={58} stroke="var(--viz-muted)" strokeWidth={1.5} />
      <line x1={x(0)} x2={x(70)} y1={58} y2={58} stroke="var(--viz-current)" strokeWidth={6} />
      <line x1={x(100)} x2={x(100)} y1={14} y2={66} stroke="var(--viz-frontier)" strokeWidth={2.5} strokeDasharray="5 3" />
      {[{ p: 10, s: 'used' }, { p: 20, s: 'passed' }, { p: 30, s: 'passed' }, { p: 60, s: 'passed' }, { p: 90, s: 'ahead' }].map(({ p, s }) => (
        <g key={p}>
          <circle cx={x(p)} cy={58} r={6} fill={s === 'passed' ? 'var(--viz-visited)' : 'var(--background-primary)'} fillOpacity={s === 'passed' ? 0.4 : undefined} stroke={s === 'ahead' ? 'var(--viz-muted)' : s === 'used' ? 'var(--viz-result)' : 'var(--viz-visited)'} strokeWidth={2.5} strokeDasharray={s === 'passed' ? undefined : '3 2'} />
        </g>
      ))}
    </svg>
  );
}

/** Potions: bottles in a row (one thrown back), the min-heap of the drunk ones under them (PotionsRenderer). */
export function PotionsIllustration() {
  const vals = [4, -4, 1, -3, 1, -3];
  const state = ['drunk', 'thrown', 'drunk', 'drunk', 'current', 'pending'];
  const x = (i: number) => 14 + i * 29;
  return (
    <svg viewBox="0 0 200 96" width="100%" height="100%" aria-hidden="true" focusable="false">
      <g fontSize="11" textAnchor="middle">
        {vals.map((v, i) => {
          const s = state[i];
          return (
            <g key={i} style={{ color: s === 'current' ? 'var(--viz-current)' : s === 'drunk' ? 'var(--viz-visited)' : s === 'thrown' ? 'var(--viz-result)' : 'var(--viz-muted)' }}>
              <rect x={x(i)} y={16} width={24} height={26} rx={4} fill="none" stroke="currentColor" strokeWidth={s === 'current' ? 4 : 2} strokeDasharray={s === 'thrown' || s === 'pending' ? '4 2' : undefined} />
              <text x={x(i) + 12} y={33} style={{ fill: 'var(--text-primary)' }}>{v}</text>
              {s === 'thrown' && <line x1={x(i) + 3} x2={x(i) + 21} y1={29} y2={29} stroke="currentColor" strokeWidth={2} />}
            </g>
          );
        })}
        {[-3, 1, 1, 4].map((v, i) => (
          <g key={i} style={{ color: i === 0 ? 'var(--viz-current)' : 'var(--viz-visited)' }}>
            <rect x={x(i)} y={62} width={24} height={26} rx={4} fill="none" stroke="currentColor" strokeWidth={i === 0 ? 4 : 2} />
            <text x={x(i) + 12} y={79} style={{ fill: 'var(--text-primary)' }}>{v}</text>
          </g>
        ))}
      </g>
    </svg>
  );
}

/** Fractional knapsack: the bag filled with whole items and a cut piece, items under it (FractionalRenderer). */
export function FractionalKnapsackIllustration() {
  const x = (u: number) => 20 + u * 16;
  return (
    <svg viewBox="0 0 200 96" width="100%" height="100%" aria-hidden="true" focusable="false">
      <rect x={x(0)} y={14} width={x(10) - x(0)} height={20} rx={3} fill="none" stroke="var(--viz-muted)" strokeWidth={2} />
      <rect x={x(0)} y={15} width={x(6) - x(0)} height={18} fill="var(--viz-visited)" fillOpacity={0.35} />
      <rect x={x(6)} y={15} width={x(10) - x(6)} height={18} fill="var(--viz-visited)" fillOpacity={0.35} />
      <line x1={x(6)} x2={x(6)} y1={12} y2={36} stroke="var(--viz-visited)" strokeWidth={2.5} />
      {[{ w: 6, t: 6 }, { w: 5, t: 4 }, { w: 5, t: 0 }].map(({ w, t }, i) => (
        <g key={i}>
          <rect x={x(0)} y={48 + i * 16} width={x(w) - x(0)} height={11} rx={2} fill="none" stroke={t === w ? 'var(--viz-visited)' : 'var(--viz-muted)'} strokeWidth={t === w ? 2.5 : 1.5} strokeDasharray={t === 0 ? '4 3' : undefined} />
          {t > 0 && <rect x={x(0)} y={48 + i * 16} width={x(t) - x(0)} height={11} rx={2} fill="var(--viz-visited)" fillOpacity={0.35} />}
        </g>
      ))}
    </svg>
  );
}
