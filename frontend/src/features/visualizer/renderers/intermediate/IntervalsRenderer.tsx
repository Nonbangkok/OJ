import { FitSvg, textScaleBounds } from '../../motion';
import styles from './IntervalsRenderer.module.css';

export type IntervalState = 'pending' | 'current' | 'taken' | 'skipped';

export interface IntervalsView {
  /** One row per activity, in the order the code holds them (input order, then sorted by end). */
  items: { label: string; s: number; e: number; state: IntervalState }[];
  /** The end of the last chosen activity; null while it is still LLONG_MIN. */
  lastEnd: number | null;
  /** The number line runs 0 .. axisMax. */
  axisMax: number;
}

/** Drawing units; the svg scales to the canvas width, so a 12-row input is the tallest it gets. */
const W = 440;
const LABEL_W = 92;
const PLOT_X = LABEL_W + 4;
const PLOT_W = W - PLOT_X - 12;
const TOP = 30;
const ROW_H = 28;
const BAR_H = 16;
const AXIS_H = 28;
// The fit keeps 15 between 11 and 28px; the root's padding (16 x 24 px) does not scale.
const FONT = 15;
const FIT = { ...textScaleBounds(FONT, FONT), insetX: 16, insetY: 24 };

export const intervalsHeight = (rows: number): number => TOP + rows * ROW_H + AXIS_H;

const tickStep = (axisMax: number): number => [1, 2, 5, 10, 20].find((s) => axisMax / s <= 12) ?? 20;

export default function IntervalsRenderer({ view }: { view: IntervalsView }) {
  const { items, lastEnd, axisMax } = view;
  const H = intervalsHeight(items.length);
  const x = (t: number): number => PLOT_X + (t / axisMax) * PLOT_W;
  const step = tickStep(axisMax);
  const ticks: number[] = [];
  for (let t = 0; t <= axisMax; t += step) ticks.push(t);
  const axisY = TOP + items.length * ROW_H + 4;
  const lastX = lastEnd === null ? null : x(lastEnd);

  return (
    <div className={styles.root}>
      <FitSvg
        className={styles.svg}
        viewWidth={W}
        viewHeight={H}
        fit={FIT}
        role="img"
        aria-label={`${items.length} activities on a number line from 0 to ${axisMax}`}
        fontSize={FONT}
      >
        {ticks.map((t) => (
          <g key={t} className={styles.tick}>
            <line x1={x(t)} x2={x(t)} y1={TOP - 4} y2={axisY} />
            <text x={x(t)} y={axisY + 16} textAnchor="middle">{t}</text>
          </g>
        ))}
        {items.map((it, row) => {
          const y = TOP + row * ROW_H + (ROW_H - BAR_H) / 2;
          return (
            <g key={it.label} className={`${styles.item} ${styles[`state_${it.state}`]}`} data-testid="interval" data-state={it.state} data-label={it.label}>
              <text className={styles.label} data-motion-key={`label-${it.label}`} x={LABEL_W} y={y + BAR_H / 2 + 4.5} textAnchor="end">
                {it.label} [{it.s},{it.e})
              </text>
              <rect className={styles.bar} data-motion-key={`bar-${it.label}`} data-motion-value={it.state} x={x(it.s)} y={y} width={Math.max(2, x(it.e) - x(it.s))} height={BAR_H} rx={3} />
              {it.state === 'skipped' && (
                <line className={styles.strike} data-motion-key={`strike-${it.label}`} x1={x(it.s)} x2={x(it.e)} y1={y + BAR_H / 2} y2={y + BAR_H / 2} />
              )}
            </g>
          );
        })}
        {lastX !== null && (
          <g className={styles.lastEnd} data-testid="last-end">
            <line data-motion-key="last-end-line" x1={lastX} x2={lastX} y1={TOP - 6} y2={axisY} />
            <text data-motion-key="last-end-text" x={lastX} y={TOP - 12} textAnchor={lastX > W - 70 ? 'end' : 'middle'}>lastEnd = {lastEnd}</text>
          </g>
        )}
        {lastX === null && (
          <text className={styles.lastEndNone} data-motion-key="last-end-text" data-testid="last-end-none" x={PLOT_X} y={TOP - 12}>lastEnd = -∞</text>
        )}
      </FitSvg>
    </div>
  );
}
