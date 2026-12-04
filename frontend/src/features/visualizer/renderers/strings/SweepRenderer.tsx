import styles from './SweepRenderer.module.css';

export interface SweepEvent {
  x: number;
  /** 0 = an interval starts, 1 = an interval ends (the lesson's pair<position, type>). */
  type: 0 | 1;
}

export interface SweepView {
  intervals: { l: number; r: number }[];
  /** How many intervals have been read so far (they appear one by one). */
  shown: number;
  /** The event list as it stands: unsorted while reading, sorted after the sort. */
  events: SweepEvent[];
  sorted: boolean;
  /** Index of the event just handled, -1 before the sweep starts. */
  processed: number;
  /** Where the sweep line stands; null before the sweep. */
  sweepX: number | null;
  cur: number;
  best: number;
  /** Per interval: not started, open at the sweep line, or already ended. */
  states: ('future' | 'active' | 'done')[];
}

const W = 440;
const PAD_L = 24;
const PAD_R = 20;
const ROW = 20;
const TOP = 28;

/** Intervals as bars on a number line, event ticks on the axis, and the sweep line. */
export default function SweepRenderer({ view }: { view: SweepView }) {
  const { intervals, shown, events, sorted, processed, sweepX, cur, best, states } = view;
  const maxX = Math.max(10, ...intervals.map((p) => p.r)) + 1;
  const sx = (x: number) => PAD_L + (x * (W - PAD_L - PAD_R)) / maxX;
  const axisY = TOP + intervals.length * ROW + 14;
  const H = axisY + 34;

  const stateOf = (idx: number): 'future' | 'active' | 'done' | 'unread' => (idx >= shown ? 'unread' : states[idx]);

  return (
    <div className={styles.root}>
      <svg className={styles.svg} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Sweep line over ${intervals.length} intervals`}>
        {Array.from({ length: maxX + 1 }, (_, x) => (
          <g key={x}>
            <line x1={sx(x)} x2={sx(x)} y1={axisY} y2={axisY + 4} className={styles.tick} />
            <text x={sx(x)} y={axisY + 18} textAnchor="middle" className={styles.label}>{x}</text>
          </g>
        ))}
        <line x1={sx(0)} x2={sx(maxX)} y1={axisY} y2={axisY} className={styles.axis} />
        {intervals.map((p, idx) => {
          const y = TOP + idx * ROW;
          const state = stateOf(idx);
          return (
            <g key={idx} data-testid="sweep-interval" data-state={state === 'unread' ? 'future' : state} opacity={state === 'unread' ? 0.15 : 1}>
              <line x1={sx(p.l)} x2={sx(p.r)} y1={y} y2={y} className={styles.bar} data-x2={sx(p.r)} data-y2={y} />
              <circle cx={sx(p.l)} cy={y} r={4} className={styles.end} />
              <circle cx={sx(p.r)} cy={y} r={4} className={styles.end} />
              <text x={sx(p.l) - 8} y={y + 4} textAnchor="end" className={styles.label}>{idx + 1}</text>
            </g>
          );
        })}
        {sweepX !== null && (
          <g data-testid="sweep-position" data-x={sweepX}>
            <line x1={sx(sweepX)} x2={sx(sweepX)} y1={TOP - 14} y2={axisY} className={styles.sweep} data-x2={sx(sweepX)} data-y2={axisY} />
            <text x={sx(sweepX)} y={TOP - 18} textAnchor="middle" className={styles.sweepLabel}>x = {sweepX}</text>
          </g>
        )}
      </svg>
      <div className={styles.counters} data-testid="sweep-counters">
        <span>cur = {cur}</span>
        <span>best = {best}</span>
      </div>
      <ul className={styles.events} aria-label="Events (position, type)">
        {events.map((e, i) => {
          const state = !sorted ? 'next' : i < processed ? 'done' : i === processed ? 'current' : 'next';
          return (
            <li key={i} className={styles.event} data-testid="sweep-event" data-state={state} data-type={e.type}>
              ({e.x},{e.type})
            </li>
          );
        })}
      </ul>
    </div>
  );
}
