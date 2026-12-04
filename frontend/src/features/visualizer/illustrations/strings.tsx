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

/** A text row, the pattern lined up under its match, and the prefix function numbers below. */
export function KmpIllustration() {
  const text = ['a', 'b', 'a', 'c', 'a', 'b', 'a', 'd'];
  const pattern = ['c', 'a', 'b', 'a', 'd'];
  const pi = [0, 0, 1, 0, 1, 2, 3, 0];
  const x = (i: number) => 8 + i * 23;
  return (
    <svg viewBox="0 0 200 96" width="100%" height="100%" aria-hidden="true" focusable="false">
      <g fontSize="12" textAnchor="middle" fontFamily="var(--font-family-mono)" style={{ fontVariantLigatures: 'none' }}>
        {text.map((c, i) => (
          <g key={i} style={{ color: i >= 3 ? 'var(--viz-visited)' : 'var(--viz-muted)' }}>
            <rect x={x(i)} y={14} width={20} height={20} rx={3} fill="none" stroke="currentColor" strokeWidth={i >= 3 ? 2.5 : 1.5} />
            <text x={x(i) + 10} y={29} style={{ fill: 'var(--text-primary)' }}>{c}</text>
          </g>
        ))}
        {pattern.map((c, i) => (
          <g key={i} style={{ color: 'var(--viz-visited)' }}>
            <rect x={x(i + 3)} y={40} width={20} height={20} rx={3} fill="none" stroke="currentColor" strokeWidth={2.5} />
            <text x={x(i + 3) + 10} y={55} style={{ fill: 'var(--text-primary)' }}>{c}</text>
          </g>
        ))}
        {pi.map((v, i) => (
          <text key={i} x={x(i) + 10} y={84} style={{ fill: v > 0 ? 'var(--viz-current)' : 'var(--text-secondary)' }} fontWeight={v > 0 ? 700 : 400}>{v}</text>
        ))}
      </g>
      <line x1={8} x2={190} y1={69} y2={69} stroke="var(--viz-muted)" strokeWidth={1} strokeDasharray="3 3" />
    </svg>
  );
}

/** The string aabxaab, the [l, r) box under the second "aab", and its z values. */
export function ZFunctionIllustration() {
  const s = ['a', 'a', 'b', 'x', 'a', 'a', 'b'];
  const z = [0, 1, 0, 0, 3, 1, 0];
  const x = (i: number) => 14 + i * 25;
  return (
    <svg viewBox="0 0 200 96" width="100%" height="100%" aria-hidden="true" focusable="false">
      <g fontSize="12" textAnchor="middle" fontFamily="var(--font-family-mono)" style={{ fontVariantLigatures: 'none' }}>
        {s.map((c, i) => {
          const inBox = i >= 4;
          const inPrefix = i < 3;
          return (
            <g key={i} style={{ color: inBox || inPrefix ? 'var(--viz-visited)' : 'var(--viz-muted)' }}>
              <rect x={x(i)} y={16} width={21} height={21} rx={3} fill="none" stroke="currentColor" strokeWidth={inBox || inPrefix ? 2.5 : 1.5} />
              <text x={x(i) + 10.5} y={31} style={{ fill: 'var(--text-primary)' }}>{c}</text>
            </g>
          );
        })}
        {z.map((v, i) => (
          <text key={i} x={x(i) + 10.5} y={64} style={{ fill: v > 0 ? 'var(--viz-current)' : 'var(--text-secondary)' }} fontWeight={v > 0 ? 700 : 400}>{v}</text>
        ))}
      </g>
      <path d={`M${x(4)} 44 v6 h${x(6) + 21 - x(4)} v-6`} fill="none" stroke="var(--viz-read)" strokeWidth={2} />
      <path d={`M${x(0)} 44 v6 h${x(2) + 21 - x(0)} v-6`} fill="none" stroke="var(--viz-read)" strokeWidth={2} strokeDasharray="4 3" />
      <text x={100} y={88} textAnchor="middle" fontSize="11" style={{ fill: 'var(--text-secondary)' }}>z</text>
    </svg>
  );
}

/** Two equal substrings (solid and dotted frames) and the prefix-hash rows they are read from. */
export function RollingHashIllustration() {
  const s = ['a', 'b', 'r', 'a', 'c', 'a', 'b', 'r', 'a'];
  const x = (i: number) => 8 + i * 20;
  const inA = (i: number) => i < 4;
  const inB = (i: number) => i >= 5;
  return (
    <svg viewBox="0 0 200 96" width="100%" height="100%" aria-hidden="true" focusable="false">
      <g fontSize="12" textAnchor="middle" fontFamily="var(--font-family-mono)" style={{ fontVariantLigatures: 'none' }}>
        {s.map((c, i) => (
          <g key={i} style={{ color: inA(i) ? 'var(--viz-frontier)' : inB(i) ? 'var(--viz-read)' : 'var(--viz-muted)' }}>
            <rect
              x={x(i)}
              y={14}
              width={18}
              height={20}
              rx={3}
              fill="none"
              stroke="currentColor"
              strokeWidth={inA(i) || inB(i) ? 2.5 : 1.5}
              strokeDasharray={inB(i) ? '1 3' : undefined}
              strokeLinecap="round"
            />
            <text x={x(i) + 9} y={29} style={{ fill: 'var(--text-primary)' }}>{c}</text>
          </g>
        ))}
      </g>
      <g fontSize="11" textAnchor="middle" fontFamily="var(--font-family-mono)" style={{ fontVariantLigatures: 'none', fill: 'var(--text-secondary)' }}>
        <text x={20} y={56}>h[0]</text>
        <text x={62} y={56}>h[4]</text>
        <text x={118} y={56}>h[5]</text>
        <text x={174} y={56}>h[9]</text>
      </g>
      <path d="M20 62 q21 14 42 0" fill="none" stroke="var(--viz-frontier)" strokeWidth={2} />
      <path d="M118 62 q28 14 56 0" fill="none" stroke="var(--viz-read)" strokeWidth={2} strokeDasharray="1 4" strokeLinecap="round" />
      <text x={100} y={90} textAnchor="middle" fontSize="11" style={{ fill: 'var(--text-secondary)' }}>h[l+k] - h[l] * B^k</text>
    </svg>
  );
}

/** Values with the wall on each side and the two nearest smaller neighbours of the middle value. */
export function NearestSmallerIllustration() {
  const values = [4, 2, 7, 5, 1];
  const x = (i: number) => 18 + i * 33;
  return (
    <svg viewBox="0 0 200 96" width="100%" height="100%" aria-hidden="true" focusable="false">
      <g fontSize="12" textAnchor="middle">
        {values.map((v, i) => {
          const mid = i === 3;
          const near = i === 1 || i === 4;
          return (
            <g key={i} style={{ color: mid ? 'var(--viz-current)' : near ? 'var(--viz-visited)' : 'var(--viz-muted)' }}>
              <rect x={x(i)} y={36} width={26} height={26} rx={4} fill="none" stroke="currentColor" strokeWidth={mid ? 3 : near ? 2.5 : 1.5} strokeDasharray={near ? '4 2' : undefined} />
              <text x={x(i) + 13} y={54} style={{ fill: 'var(--text-primary)' }}>{v}</text>
            </g>
          );
        })}
      </g>
      <path d={`M${x(3) + 13} 30 q-${(x(3) - x(1)) / 2} -22 -${x(3) - x(1)} 0 m0 0`} fill="none" stroke="var(--viz-visited)" strokeWidth={1.5} />
      <path d={`M${x(3) + 13} 30 q${(x(4) - x(3)) / 2} -22 ${x(4) - x(3)} 0`} fill="none" stroke="var(--viz-visited)" strokeWidth={1.5} />
      <text x={x(1) + 13} y={82} textAnchor="middle" fontSize="11" style={{ fill: 'var(--text-secondary)' }}>L</text>
      <text x={x(4) + 13} y={82} textAnchor="middle" fontSize="11" style={{ fill: 'var(--text-secondary)' }}>R</text>
    </svg>
  );
}

/** A number line with two overlapping bars and the covered stretch drawn thick underneath. */
export function CoveredLengthIllustration() {
  return (
    <svg viewBox="0 0 200 96" width="100%" height="100%" aria-hidden="true" focusable="false">
      <g style={{ color: 'var(--viz-muted)' }}>
        <line x1={30} x2={110} y1={26} y2={26} stroke="currentColor" strokeWidth={3} />
        <line x1={70} x2={140} y1={42} y2={42} stroke="currentColor" strokeWidth={3} />
        <line x1={160} x2={184} y1={58} y2={58} stroke="currentColor" strokeWidth={3} />
        {[30, 110, 70, 140, 160, 184].map((cx, i) => (
          <circle key={i} cx={cx} cy={[26, 26, 42, 42, 58, 58][i]} r={3.5} fill="var(--background-primary)" stroke="currentColor" strokeWidth={2} />
        ))}
      </g>
      <line x1={12} x2={188} y1={78} y2={78} stroke="var(--viz-muted)" strokeWidth={1.5} />
      <line x1={30} x2={140} y1={78} y2={78} stroke="var(--viz-visited)" strokeWidth={6} />
      <line x1={160} x2={184} y1={78} y2={78} stroke="var(--viz-visited)" strokeWidth={6} />
    </svg>
  );
}

/** Meetings as bars, each tagged with the room it was given. */
export function MeetingRoomsIllustration() {
  const bars = [
    { x1: 16, x2: 120, y: 22, room: '1' },
    { x1: 40, x2: 76, y: 40, room: '2' },
    { x1: 76, x2: 130, y: 58, room: '2' },
    { x1: 120, x2: 176, y: 22, room: '1' },
  ];
  return (
    <svg viewBox="0 0 200 96" width="100%" height="100%" aria-hidden="true" focusable="false">
      {bars.map((b, i) => (
        <g key={i} style={{ color: b.room === '1' ? 'var(--viz-current)' : 'var(--viz-frontier)' }}>
          <line x1={b.x1} x2={b.x2 - 2} y1={b.y} y2={b.y} stroke="currentColor" strokeWidth={5} strokeDasharray={b.room === '2' ? '8 3' : undefined} />
          <text x={(b.x1 + b.x2) / 2} y={b.y - 6} textAnchor="middle" fontSize="11" fontWeight={700} fill="currentColor">{b.room}</text>
        </g>
      ))}
      <g style={{ color: 'var(--viz-visited)' }} fontSize="11" textAnchor="middle">
        <rect x={72} y={74} width={22} height={16} rx={3} fill="none" stroke="currentColor" strokeWidth={2} />
        <rect x={98} y={74} width={22} height={16} rx={3} fill="none" stroke="currentColor" strokeWidth={2} />
        <text x={83} y={86} style={{ fill: 'var(--text-primary)' }}>1</text>
        <text x={109} y={86} style={{ fill: 'var(--text-primary)' }}>2</text>
      </g>
    </svg>
  );
}

/** Intervals with query diamonds on the axis, each showing how many bars it sits under. */
export function OfflineQueriesIllustration() {
  return (
    <svg viewBox="0 0 200 96" width="100%" height="100%" aria-hidden="true" focusable="false">
      <g style={{ color: 'var(--viz-muted)' }}>
        <line x1={20} x2={100} y1={22} y2={22} stroke="currentColor" strokeWidth={3} />
        <line x1={100} x2={170} y1={38} y2={38} stroke="currentColor" strokeWidth={3} />
      </g>
      <line x1={12} x2={188} y1={68} y2={68} stroke="var(--viz-muted)" strokeWidth={1.5} />
      {[{ x: 100, t: 'q0=2' }, { x: 40, t: 'q1=1' }, { x: 182, t: 'q2=0' }].map((q) => (
        <g key={q.t} style={{ color: 'var(--viz-read)' }}>
          <path d={`M${q.x} 61 l5 7 l-5 7 l-5 -7 z`} fill="currentColor" />
          <text x={q.x} y={57} textAnchor="middle" fontSize="11" fontWeight={700} fill="currentColor">{q.t}</text>
        </g>
      ))}
      <line x1={100} x2={100} y1={12} y2={68} stroke="var(--viz-result)" strokeWidth={1.5} strokeDasharray="5 3" />
    </svg>
  );
}
