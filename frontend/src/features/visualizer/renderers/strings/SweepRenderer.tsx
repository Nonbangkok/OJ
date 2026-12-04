import styles from './SweepRenderer.module.css';

export interface SweepEvent {
  x: number;
  /** 0 = an interval starts, 1 = an interval ends (the lesson's pair<position, type>). */
  type: 0 | 1;
  /** Chip text; defaults to "(x,type)". */
  label?: string;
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
  /** Counters under the drawing; defaults to cur and best. */
  counters?: { label: string; value: number }[];
  /** The stretch between two events that was just added to `covered`. */
  gap?: [number, number] | null;
  /** A short text after each interval's bar (the room it was given). */
  labels?: (string | number | null)[];
  /** Sets the sweep keeps, drawn as chips (the free rooms). */
  sets?: { name: string; items: number[] }[];
  /** Query points on the axis; `answer` is null until the sweep reaches them. */
  queries?: { x: number; id: number; answer: number | null }[];
}

const W = 360;
const PAD_L = 24;
const PAD_R = 20;
const ROW = 20;
const TOP = 28;

/** Estimated width of a "q3=2" label in viewBox units. */
const QLABEL = 40;

/** Puts each query label on the first row where it clears the previous one, so close points never overlap. */
export function queryRows(centres: number[]): number[] {
  const order = centres.map((_, i) => i).sort((p, q) => centres[p] - centres[q] || p - q);
  const rowEnd: number[] = [];
  const rows: number[] = centres.map(() => 0);
  for (const i of order) {
    let r = rowEnd.findIndex((end) => centres[i] - QLABEL / 2 >= end);
    if (r === -1) r = rowEnd.length;
    rowEnd[r] = centres[i] + QLABEL / 2;
    rows[i] = r;
  }
  return rows;
}

/** Intervals as bars on a number line, event ticks on the axis, and the sweep line. */
export default function SweepRenderer({ view }: { view: SweepView }) {
  const { intervals, shown, events, sorted, processed, sweepX, cur, best, states, counters, gap, labels, sets, queries } = view;
  const maxX = Math.max(10, ...intervals.map((p) => p.r)) + 1;
  const sx = (x: number) => PAD_L + (x * (W - PAD_L - PAD_R)) / maxX;
  const clampX = (x: number, half: number) => Math.min(Math.max(x, half), W - half);
  const qRows = queryRows((queries ?? []).map((qr) => clampX(sx(qr.x), QLABEL / 2)));
  const axisY = TOP + intervals.length * ROW + 14 + 16 * Math.max(0, ...qRows);
  const unit = (W - PAD_L - PAD_R) / maxX;
  const labelEvery = unit >= 20 ? 1 : unit >= 10 ? 2 : 5;
  const H = axisY + 34;

  const stateOf = (idx: number): 'future' | 'active' | 'done' | 'unread' => (idx >= shown ? 'unread' : states[idx]);

  return (
    <div className={styles.root}>
      <svg className={styles.svg} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Sweep line over ${intervals.length} intervals`}>
        {Array.from({ length: maxX + 1 }, (_, x) => (
          <g key={x}>
            <line x1={sx(x)} x2={sx(x)} y1={axisY} y2={axisY + 4} className={styles.tick} />
            {x % labelEvery === 0 && (
              <text x={sx(x)} y={axisY + 18} textAnchor="middle" className={styles.label}>{x}</text>
            )}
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
              {labels && labels[idx] !== null && labels[idx] !== undefined && idx < shown && (
                <text x={sx(p.r) + 8} y={y + 4} className={styles.roomLabel} data-testid="sweep-label">{labels[idx]}</text>
              )}
            </g>
          );
        })}
        {gap && gap[1] > gap[0] && (
          <line x1={sx(gap[0])} x2={sx(gap[1])} y1={axisY} y2={axisY} className={styles.gap} data-testid="sweep-gap" data-x2={sx(gap[1])} data-y2={axisY} />
        )}
        {(queries ?? []).map((qr, qi) => (
          <g key={qr.id} data-testid="sweep-query" data-state={qr.answer === null ? 'pending' : 'answered'}>
            <path d={`M${sx(qr.x)} ${axisY - 7} l5 7 l-5 7 l-5 -7 z`} className={styles.query} />
            <text
              x={clampX(sx(qr.x), QLABEL / 2)}
              y={axisY - 11 - 16 * qRows[qi]}
              textAnchor="middle"
              className={styles.queryLabel}
              data-testid="sweep-query-label"
              data-row={qRows[qi]}
              data-x={clampX(sx(qr.x), QLABEL / 2)}
            >
              {`q${qr.id}`}{qr.answer === null ? '' : `=${qr.answer}`}
            </text>
          </g>
        ))}
        {sweepX !== null && (
          <g data-testid="sweep-position" data-x={sweepX}>
            <line x1={sx(sweepX)} x2={sx(sweepX)} y1={TOP - 14} y2={axisY} className={styles.sweep} data-x2={sx(sweepX)} data-y2={axisY} />
            <text x={clampX(sx(sweepX), 26)} y={TOP - 18} textAnchor="middle" className={styles.sweepLabel}>x = {sweepX}</text>
          </g>
        )}
      </svg>
      <div className={styles.counters} data-testid="sweep-counters">
        {(counters ?? [{ label: 'cur', value: cur }, { label: 'best', value: best }]).map((c) => (
          <span key={c.label}>{c.label} = {c.value}</span>
        ))}
      </div>
      {(sets ?? []).map((st) => (
        <div key={st.name} className={styles.set} data-testid="sweep-set">
          <span>{st.name}</span>
          {st.items.length === 0 && <i>empty</i>}
          {st.items.map((it) => <b key={it}>{it}</b>)}
        </div>
      ))}
      <ul className={styles.events} aria-label="Events (position, type)">
        {events.map((e, i) => {
          const state = !sorted ? 'next' : i < processed ? 'done' : i === processed ? 'current' : 'next';
          return (
            <li key={i} className={styles.event} data-testid="sweep-event" data-state={state} data-type={e.type}>
              {e.label ?? `(${e.x},${e.type})`}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
