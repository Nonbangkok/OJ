import { FitSvg, textScaleBounds, useFitScale, vizFont } from '../../motion';
import { READOUT_ROW_PX, barHeight, labelUnits, monoWidth, readoutRow } from './textUnits';
import styles from './GreedyViews.module.css';

export interface JobsView {
  /** In the order the code holds them (input order, then sorted by (deadline, duration)). */
  jobs: { label: string; t: number; d: number; start: number | null; finish: number | null; state: 'pending' | 'current' | 'done' }[];
  /** `worst` of the code; null while it is still LLONG_MIN. */
  worst: number | null;
  axisMax: number;
}

const W = 440;
/** The band above the rows for the "time - d" column header. */
const TOP = 22;
const ROW_H = 32;
/** A bar is 18 to 24 units thick, by the size of its label at the fit (textUnits.barHeight). */
const BAR_MIN = 18;
const BAR_MAX = 24;
const AXIS_H = 26;
/** Every text is a label (job names, ticks, lateness, the readout); 15 units keep the phone's 0.77 fit at 11px. */
const LABEL = 15;
const LABEL_STYLE = vizFont(LABEL);
/**
 * No text sits inside a shape, so only the labels' 11px floor bounds the fit; the labels cap themselves at 16px and
 * the bars grow on. The root's padding (16 x 24 px) and the readout row do not scale.
 */
const FIT = { min: textScaleBounds(LABEL, LABEL).min, insetX: 16, insetY: 24 + READOUT_ROW_PX };

export const jobsHeight = (rows: number): number => TOP + rows * ROW_H + 4 + AXIS_H;

const jobLabel = (job: { label: string; d: number }): string => `${job.label} d=${job.d}`;

export default function JobsRenderer({ view }: { view: JobsView }) {
  const { jobs, worst, axisMax } = view;
  const H = jobsHeight(jobs.length);
  const fit = useFitScale(W, H, FIT);
  // The label column and the lateness column are as wide as their text at this fit: what a capped label frees goes to the plot.
  const lu = labelUnits(LABEL, fit);
  const barH = barHeight(lu, BAR_MIN, BAR_MAX);
  const labelW = monoWidth(Math.max(...jobs.map((job) => jobLabel(job).length)), lu) + 2;
  // Lateness is finish - d, within -axisMax .. +axisMax: a sign and the axis's digits.
  const rightW = monoWidth(String(axisMax).length + 1, lu) + 8;
  const plotX = labelW + 6;
  const plotW = W - plotX - rightW - 6;
  const x = (v: number): number => plotX + (v / axisMax) * plotW;
  const step = [1, 2, 5, 10, 20].find((s) => axisMax / s <= 12) ?? 20;
  const ticks: number[] = [];
  for (let v = 0; v <= axisMax; v += step) ticks.push(v);
  const axisY = TOP + jobs.length * ROW_H + 4;
  return (
    <div className={styles.root}>
      <div className={styles.readouts} style={readoutRow(W, fit)}>
        <span className={styles.readoutStat} data-viz-text="label" style={LABEL_STYLE} data-testid="worst">worst = {worst === null ? '-∞' : worst}</span>
      </div>
      <FitSvg
        className={styles.svg}
        viewWidth={W}
        viewHeight={H}
        fit={{ min: fit, max: fit }}
        role="img"
        aria-label={`${jobs.length} jobs run back to back from time 0, with their deadlines`}
      >
        <text className={styles.hdr} data-viz-text="label" style={LABEL_STYLE} x={W - 6} y={TOP / 2} textAnchor="end" dominantBaseline="central">time - d</text>
        {ticks.map((v) => (
          <g key={v}>
            <line className={styles.tick} x1={x(v)} x2={x(v)} y1={TOP} y2={axisY} />
            <text className={styles.muted} data-viz-text="label" style={LABEL_STYLE} x={x(v)} y={axisY + AXIS_H / 2} textAnchor="middle" dominantBaseline="central">{v}</text>
          </g>
        ))}
        {jobs.map((job, row) => {
          const y = TOP + row * ROW_H + (ROW_H - barH) / 2;
          const late = job.finish === null ? null : job.finish - job.d;
          return (
            <g key={job.label} className={styles[`s_${job.state}`]} data-testid="job" data-state={job.state} data-label={job.label}>
              <text className={styles.label} data-viz-text="label" style={LABEL_STYLE} data-motion-key={`label-${job.label}`} x={labelW} y={y + barH / 2} textAnchor="end" dominantBaseline="central">{jobLabel(job)}</text>
              {job.start !== null && job.finish !== null && (
                <rect className={styles.shape} data-motion-key={`bar-${job.label}`} data-motion-value={job.state} x={x(job.start)} y={y} width={Math.max(2, x(job.finish) - x(job.start))} height={barH} rx={3} />
              )}
              <line className={styles.deadline} data-motion-key={`deadline-${job.label}`} x1={x(job.d)} x2={x(job.d)} y1={y - 4} y2={y + barH + 4} />
              {late !== null && (
                <text className={late > 0 ? styles.late : styles.num} data-viz-text="label" style={LABEL_STYLE} data-motion-key={`lateness-${job.label}`} data-motion-value={late} x={W - 6} y={y + barH / 2} textAnchor="end" dominantBaseline="central" data-testid="lateness">
                  {late > 0 ? `+${late}` : late}
                </text>
              )}
            </g>
          );
        })}
      </FitSvg>
    </div>
  );
}
