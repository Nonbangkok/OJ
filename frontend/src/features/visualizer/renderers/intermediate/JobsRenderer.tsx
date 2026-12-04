import styles from './GreedyViews.module.css';

export interface JobsView {
  /** In the order the code holds them (input order, then sorted by (deadline, duration)). */
  jobs: { label: string; t: number; d: number; start: number | null; finish: number | null; state: 'pending' | 'current' | 'done' }[];
  /** `worst` of the code; null while it is still LLONG_MIN. */
  worst: number | null;
  axisMax: number;
}

const W = 440;
const LABEL_W = 70;
const PLOT_X = LABEL_W + 4;
const RIGHT_W = 46;
const PLOT_W = W - PLOT_X - RIGHT_W - 8;
const TOP = 34;
const ROW_H = 28;
const BAR_H = 16;
const AXIS_H = 28;

export const jobsHeight = (rows: number): number => TOP + rows * ROW_H + AXIS_H;

export default function JobsRenderer({ view }: { view: JobsView }) {
  const { jobs, worst, axisMax } = view;
  const H = jobsHeight(jobs.length);
  const x = (v: number): number => PLOT_X + (v / axisMax) * PLOT_W;
  const step = [1, 2, 5, 10, 20].find((s) => axisMax / s <= 12) ?? 20;
  const ticks: number[] = [];
  for (let v = 0; v <= axisMax; v += step) ticks.push(v);
  const axisY = TOP + jobs.length * ROW_H + 4;
  return (
    <div className={styles.root}>
      <svg
        className={styles.svg}
        viewBox={`0 0 ${W} ${H}`}
        style={{ maxWidth: `${W * 1.5}px` }}
        role="img"
        aria-label={`${jobs.length} jobs run back to back from time 0, with their deadlines`}
        fontSize={13}
      >
        <text className={styles.stat} x={PLOT_X} y={16} data-testid="worst">worst = {worst === null ? '-∞' : worst}</text>
        <text className={styles.hdr} x={W - 6} y={TOP - 8} textAnchor="end">time - d</text>
        {ticks.map((v) => (
          <g key={v}>
            <line className={styles.tick} x1={x(v)} x2={x(v)} y1={TOP - 4} y2={axisY} />
            <text className={styles.muted} x={x(v)} y={axisY + 16} textAnchor="middle">{v}</text>
          </g>
        ))}
        {jobs.map((job, row) => {
          const y = TOP + row * ROW_H + (ROW_H - BAR_H) / 2;
          const late = job.finish === null ? null : job.finish - job.d;
          return (
            <g key={job.label} className={styles[`s_${job.state}`]} data-testid="job" data-state={job.state} data-label={job.label}>
              <text className={styles.label} x={LABEL_W} y={y + BAR_H / 2 + 4.5} textAnchor="end">{job.label} d={job.d}</text>
              {job.start !== null && job.finish !== null && (
                <rect className={styles.shape} x={x(job.start)} y={y} width={Math.max(2, x(job.finish) - x(job.start))} height={BAR_H} rx={3} />
              )}
              <line className={styles.deadline} x1={x(job.d)} x2={x(job.d)} y1={y - 4} y2={y + BAR_H + 4} />
              {late !== null && (
                <text className={late > 0 ? styles.late : styles.num} x={W - 6} y={y + BAR_H / 2 + 4.5} textAnchor="end" data-testid="lateness">
                  {late > 0 ? `+${late}` : late}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
