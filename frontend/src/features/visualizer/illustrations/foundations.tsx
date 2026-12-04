/**
 * Catalog-card illustrations for wave W1 foundations-a (registry/foundations.ts). Static SVG, decorative
 * (aria-hidden), drawn with currentColor and --viz-* tokens; no emoji, no gradients. The tokens match the
 * renderers in ../renderers/foundations/: current = --viz-current, result = --viz-result, ruled out = dashed.
 * See ../ADDING_AN_ALGORITHM.md.
 */

const CELL = 22;
const GAP = 4;

/** x of cell i when `count` cells are centred in the 200-wide card. */
const cellX = (i: number, count: number) => (200 - (count * CELL + (count - 1) * GAP)) / 2 + i * (CELL + GAP);

type CellKind = 'idle' | 'out' | 'window' | 'result';

interface RowProps {
  values: number[];
  y: number;
  kind: (i: number) => CellKind;
}

/** A row of value cells; the kinds differ by dash style and stroke weight as well as colour. */
function Row({ values, y, kind }: RowProps) {
  return (
    <g fontSize="11" textAnchor="middle">
      {values.map((v, i) => {
        const k = kind(i);
        const color = k === 'result' ? 'var(--viz-result)' : k === 'window' ? 'var(--viz-current)' : 'var(--viz-muted)';
        return (
          <g key={i} opacity={k === 'out' ? 0.45 : 1} style={{ color }}>
            <rect
              x={cellX(i, values.length)}
              y={y}
              width={CELL}
              height={CELL}
              rx={4}
              fill={k === 'window' ? 'var(--viz-highlight-bg)' : 'none'}
              stroke="currentColor"
              strokeWidth={k === 'result' ? 3 : 1.5}
              strokeDasharray={k === 'out' ? '3 2' : undefined}
            />
            <text x={cellX(i, values.length) + CELL / 2} y={y + 15} style={{ fill: 'var(--text-primary)' }}>{v}</text>
          </g>
        );
      })}
    </g>
  );
}

/** A small marker under cell i: a triangle and a label. */
function Pointer({ i, count, y, label, color }: { i: number; count: number; y: number; label: string; color: string }) {
  const cx = cellX(i, count) + CELL / 2;
  return (
    <g style={{ color }}>
      <path d={`M${cx} ${y} l-4 6 h8 z`} fill="currentColor" />
      <text x={cx} y={y + 17} textAnchor="middle" fontSize="11" fill="currentColor">{label}</text>
    </g>
  );
}

const Frame = ({ children }: { children: React.ReactNode }) => (
  <svg viewBox="0 0 200 96" width="100%" height="100%" aria-hidden="true" focusable="false">
    {children}
  </svg>
);

/** Two pointers from both ends: the ruled-out cells are dashed and the pair that sums to X is thick. */
export function TwoPointersIllustration() {
  const values = [1, 3, 4, 6, 8, 11];
  const l = 2;
  const r = 3;
  return (
    <Frame>
      <Row values={values} y={26} kind={(i) => (i === l || i === r ? 'result' : 'out')} />
      <g fill="none" strokeWidth={1.5} style={{ color: 'var(--text-muted)' }} stroke="currentColor">
        <path d={`M${cellX(0, 6) + CELL / 2} 18 h${cellX(l, 6) - cellX(0, 6) - 6} m-4 -3 l4 3 l-4 3`} />
        <path d={`M${cellX(5, 6) + CELL / 2} 18 h-${cellX(5, 6) - cellX(r, 6) - 6} m4 -3 l-4 3 l4 3`} />
      </g>
      <Pointer i={l} count={6} y={56} label="l" color="var(--viz-visited)" />
      <Pointer i={r} count={6} y={56} label="r" color="var(--viz-frontier)" />
    </Frame>
  );
}

/** Slow and fast pointers: i trails j, and the cells between them (the partners of a[j]) are filled. */
export function TwoPointersDistanceIllustration() {
  const values = [1, 2, 4, 7, 8, 9];
  const i = 3;
  const j = 5;
  return (
    <Frame>
      <Row values={values} y={26} kind={(k) => (k === j ? 'result' : k >= i && k < j ? 'window' : 'out')} />
      <path
        d={`M${cellX(i, 6)} 58 h${cellX(j, 6) - cellX(i, 6) - GAP} v0`}
        fill="none"
        stroke="var(--viz-current)"
        strokeWidth={4}
        strokeLinecap="round"
      />
      <Pointer i={i} count={6} y={64} label="i" color="var(--viz-visited)" />
      <Pointer i={j} count={6} y={64} label="j" color="var(--viz-frontier)" />
    </Frame>
  );
}

/** A window of fixed length sliding right: one cell enters (+) and one leaves (-). */
export function SlidingWindowFixedIllustration() {
  const values = [2, 1, 5, 1, 3, 2];
  const from = 1;
  const to = 3;
  const barY = 56;
  return (
    <Frame>
      <Row values={values} y={26} kind={(k) => (k >= from && k <= to ? 'window' : 'idle')} />
      <path
        d={`M${cellX(from, 6)} ${barY} H${cellX(to, 6) + CELL}`}
        fill="none"
        stroke="var(--viz-current)"
        strokeWidth={5}
        strokeLinecap="round"
      />
      <g fontSize="12" fontWeight={700} textAnchor="middle" fill="currentColor">
        <text x={cellX(0, 6) + CELL / 2} y={19} style={{ color: 'var(--viz-muted)' }}>−</text>
        <text x={cellX(4, 6) + CELL / 2} y={19} style={{ color: 'var(--viz-current)' }}>+</text>
      </g>
      <path
        d={`M${cellX(0, 6) + CELL / 2} 66 h${cellX(1, 6) - cellX(0, 6)} m-4 -3 l4 3 l-4 3`}
        fill="none"
        stroke="var(--viz-muted)"
        strokeWidth={1.5}
        strokeDasharray="3 2"
      />
    </Frame>
  );
}

/** A window that stretches on the right and shrinks on the left, with the l and r pointers at its ends. */
export function SlidingWindowFlexibleIllustration() {
  const values = [3, 1, 2, 1, 4, 1];
  const l = 1;
  const r = 3;
  return (
    <Frame>
      <Row values={values} y={26} kind={(k) => (k >= l && k <= r ? 'window' : 'out')} />
      <path
        d={`M${cellX(l, 6)} 56 H${cellX(r, 6) + CELL}`}
        fill="none"
        stroke="var(--viz-current)"
        strokeWidth={5}
        strokeLinecap="round"
      />
      <g fill="none" stroke="var(--viz-muted)" strokeWidth={1.5}>
        <path d={`M${cellX(r, 6) + CELL + 6} 38 h14 m-4 -3 l4 3 l-4 3`} />
        <path d={`M${cellX(l, 6) - 6} 38 h-14 m4 -3 l-4 3 l4 3`} strokeDasharray="3 2" />
      </g>
      <Pointer i={l} count={6} y={64} label="l" color="var(--viz-visited)" />
      <Pointer i={r} count={6} y={64} label="r" color="var(--viz-frontier)" />
    </Frame>
  );
}

/** The answer range as a number line: false on the left (dashed), true on the right (solid), lo / mid / hi in between. */
export function BinarySearchAnswerIllustration() {
  const x0 = 16;
  const x1 = 184;
  const at = (f: number) => x0 + f * (x1 - x0);
  const lo = at(0.3);
  const mid = at(0.5);
  const hi = at(0.7);
  const probe = (f: number, ok: boolean) => (
    <circle cx={at(f)} cy={70} r={4.5} fill={ok ? 'var(--viz-visited)' : 'var(--background-primary)'} stroke={ok ? 'var(--viz-visited)' : 'var(--viz-muted)'} strokeWidth={2} />
  );
  return (
    <Frame>
      <line x1={x0} x2={lo} y1={44} y2={44} stroke="var(--viz-muted)" strokeWidth={3} strokeDasharray="5 4" />
      <line x1={lo} x2={hi} y1={44} y2={44} stroke="var(--viz-current)" strokeWidth={9} />
      <line x1={hi} x2={x1} y1={44} y2={44} stroke="var(--viz-visited)" strokeWidth={4} />
      <g stroke="var(--text-primary)" strokeWidth={2}>
        <line x1={lo} x2={lo} y1={36} y2={52} />
        <line x1={hi} x2={hi} y1={36} y2={52} />
      </g>
      <path d={`M${mid} 34 l-5 -10 h10 z`} fill="var(--viz-current)" />
      <g fontSize="11" fontWeight={600} style={{ fill: 'var(--text-primary)' }}>
        <text x={mid} y={18} textAnchor="middle">mid</text>
        <text x={lo} y={64} textAnchor="end">lo</text>
        <text x={hi} y={64} textAnchor="start">hi</text>
      </g>
      {probe(0.15, false)}
      {probe(0.85, true)}
      {probe(0.4, false)}
    </Frame>
  );
}

/** Meetings after sort(): bars stacked in start order, with the dashed overlap band of one clashing neighbour pair. */
export function SortClashIllustration() {
  const x0 = 20;
  const x1 = 180;
  const at = (f: number) => x0 + f * (x1 - x0);
  const bars = [
    [0.0, 0.25],
    [0.15, 0.5],
    [0.45, 0.7],
    [0.75, 0.95],
  ];
  const rowY = (k: number) => 12 + k * 20;
  return (
    <Frame>
      {bars.map(([s, e], k) => (
        <rect
          key={k}
          x={at(s)}
          y={rowY(k)}
          width={at(e) - at(s)}
          height={14}
          rx={3}
          fill="var(--viz-highlight-bg)"
          stroke={k === 0 || k === 1 ? 'var(--viz-result)' : 'var(--viz-muted)'}
          strokeWidth={k === 0 || k === 1 ? 2.5 : 1.5}
          strokeDasharray={k === 0 || k === 1 ? '5 3' : undefined}
        />
      ))}
      <rect
        x={at(0.15)}
        y={rowY(0) - 2}
        width={at(0.25) - at(0.15)}
        height={rowY(1) + 16 - (rowY(0) - 2)}
        rx={3}
        fill="none"
        stroke="var(--viz-result)"
        strokeWidth={2.5}
        strokeDasharray="5 3"
      />
      <g fontSize="11" fontWeight={700} style={{ fill: 'var(--viz-current)', fontFamily: 'var(--font-family-mono)', fontVariantLigatures: 'none' }}>
        <text x={2} y={rowY(2) + 11}>i</text>
        <text x={2} y={rowY(3) + 11}>i+1</text>
      </g>
      <line x1={x0} x2={x1} y1={92} y2={92} stroke="var(--text-muted)" strokeWidth={1.5} />
    </Frame>
  );
}

/** Merge: i walks A, j walks B, and the smaller front value drops into the output row below. */
export function TwoPointersMergeIllustration() {
  const a = [1, 4, 8];
  const b = [2, 5, 9];
  const out = [1, 2, 4, 5, 8, 9];
  const xa = (k: number) => 24 + k * (CELL + GAP);
  const xb = (k: number) => 112 + k * (CELL + GAP);
  const cell = (x: number, y: number, v: number, state: 'idle' | 'out' | 'result', key: string) => (
    <g key={key} opacity={state === 'out' ? 0.45 : 1} style={{ color: state === 'result' ? 'var(--viz-result)' : 'var(--viz-muted)' }}>
      <rect x={x} y={y} width={CELL} height={CELL} rx={4} fill="none" stroke="currentColor" strokeWidth={state === 'result' ? 3 : 1.5} strokeDasharray={state === 'out' ? '3 2' : undefined} />
      <text x={x + CELL / 2} y={y + 15} textAnchor="middle" fontSize="11" style={{ fill: 'var(--text-primary)' }}>{v}</text>
    </g>
  );
  return (
    <Frame>
      {a.map((v, k) => cell(xa(k), 6, v, k === 0 ? 'out' : k === 1 ? 'result' : 'idle', `a${k}`))}
      {b.map((v, k) => cell(xb(k), 6, v, k === 0 ? 'out' : 'idle', `b${k}`))}
      <g style={{ color: 'var(--viz-visited)' }}><path d={`M${xa(1) + CELL / 2} 36 l-4 6 h8 z`} fill="currentColor" /><text x={xa(1) + CELL / 2} y={52} textAnchor="middle" fontSize="11" fill="currentColor">i</text></g>
      <g style={{ color: 'var(--viz-frontier)' }}><path d={`M${xb(1) + CELL / 2} 36 l-4 6 h8 z`} fill="currentColor" /><text x={xb(1) + CELL / 2} y={52} textAnchor="middle" fontSize="11" fill="currentColor">j</text></g>
      {out.map((v, k) => cell(cellX(k, 6), 64, v, k < 3 ? 'idle' : 'out', `o${k}`))}
    </Frame>
  );
}

/** A window over the array and, under it, the cnt strip: cells with a count are solid, zero counts are dashed. */
export function SlidingWindowDistinctIllustration() {
  const values = [1, 2, 1, 3, 4, 2];
  const counts = [2, 1, 1, 1];
  const cx = (k: number) => cellX(k, 6);
  return (
    <Frame>
      <Row values={values} y={8} kind={(k) => (k >= 0 && k <= 3 ? 'window' : 'out')} />
      <path d={`M${cx(0)} 40 H${cx(3) + CELL}`} fill="none" stroke="var(--viz-current)" strokeWidth={5} strokeLinecap="round" />
      <g fontSize="11" textAnchor="middle" style={{ fill: 'var(--text-primary)' }}>
        {counts.map((c, k) => (
          <g key={k}>
            <rect
              x={cx(k + 1)}
              y={56}
              width={CELL}
              height={CELL}
              rx={3}
              fill={k === 0 ? 'var(--viz-highlight-bg)' : 'none'}
              stroke={k === 0 ? 'var(--viz-current)' : 'var(--viz-muted)'}
              strokeWidth={k === 0 ? 3 : 1.5}
            />
            <text x={cx(k + 1) + CELL / 2} y={71}>{c}</text>
          </g>
        ))}
        <rect x={cx(5)} y={56} width={CELL} height={CELL} rx={3} fill="none" stroke="var(--viz-muted)" strokeWidth={1.5} strokeDasharray="3 2" />
        <text x={cx(5) + CELL / 2} y={71}>0</text>
      </g>
      <text x={cx(0)} y={71} fontSize="11" style={{ fill: 'var(--text-muted)', fontFamily: 'var(--font-family-mono)', fontVariantLigatures: 'none' }}>cnt</text>
    </Frame>
  );
}

/** A sorted row of distinct values with the `it` pointer on the first value >= x; the smaller ones are dashed. */
export function SortUniqueLowerBoundIllustration() {
  const values = [1, 3, 5, 7, 9];
  const it = 2;
  return (
    <Frame>
      <Row values={values} y={26} kind={(k) => (k < it ? 'out' : k === it ? 'result' : 'idle')} />
      <Pointer i={it} count={5} y={56} label="it" color="var(--viz-visited)" />
      <text x={100} y={16} textAnchor="middle" fontSize="11" style={{ fill: 'var(--text-muted)', fontFamily: 'var(--font-family-mono)', fontVariantLigatures: 'none' }}>
        first value &gt;= x
      </text>
    </Frame>
  );
}
