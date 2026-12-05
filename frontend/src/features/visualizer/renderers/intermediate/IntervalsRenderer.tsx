import { FitSvg, textScaleBounds, useFitScale, vizFont } from '../../motion';
import { barHeight, labelUnits, monoWidth } from './textUnits';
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
/** The band above the rows for "lastEnd = ...", which follows its line. */
const TOP = 24;
const ROW_H = 32;
/** A bar is 18 to 24 units thick, by the size of its label at the fit (textUnits.barHeight). */
const BAR_MIN = 18;
const BAR_MAX = 24;
const AXIS_H = 26;
/** Every text is a label (names, ticks, lastEnd); 15 units keep the phone's 0.77 fit at 11px. */
const FONT = 15;
const LABEL_STYLE = vizFont(FONT);
/**
 * No text sits inside a bar, so only the labels' 11px floor bounds the fit; the labels cap themselves at 16px and the
 * bars grow on. The root's padding (16 x 24 px) does not scale.
 */
const FIT = { min: textScaleBounds(FONT, FONT).min, insetX: 16, insetY: 24 };

export const intervalsHeight = (rows: number): number => TOP + rows * ROW_H + 4 + AXIS_H;

const itemLabel = (it: { label: string; s: number; e: number }): string => `${it.label} [${it.s},${it.e})`;

const tickStep = (axisMax: number): number => [1, 2, 5, 10, 20].find((s) => axisMax / s <= 12) ?? 20;

export default function IntervalsRenderer({ view }: { view: IntervalsView }) {
  const { items, lastEnd, axisMax } = view;
  const H = intervalsHeight(items.length);
  const fit = useFitScale(W, H, FIT);
  // The label column is as wide as its text at this fit: what a capped label frees goes to the bars.
  const lu = labelUnits(FONT, fit);
  const labelW = monoWidth(Math.max(...items.map((it) => itemLabel(it).length)), lu) + 2;
  const barH = barHeight(lu, BAR_MIN, BAR_MAX);
  const plotX = labelW + 6;
  const plotW = W - plotX - 12;
  const x = (t: number): number => plotX + (t / axisMax) * plotW;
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
        fit={{ min: fit, max: fit }}
        role="img"
        aria-label={`${items.length} activities on a number line from 0 to ${axisMax}`}
      >
        {ticks.map((t) => (
          <g key={t} className={styles.tick}>
            <line x1={x(t)} x2={x(t)} y1={TOP} y2={axisY} />
            <text data-viz-text="label" style={LABEL_STYLE} x={x(t)} y={axisY + AXIS_H / 2} textAnchor="middle" dominantBaseline="central">{t}</text>
          </g>
        ))}
        {items.map((it, row) => {
          const y = TOP + row * ROW_H + (ROW_H - barH) / 2;
          return (
            <g key={it.label} className={`${styles.item} ${styles[`state_${it.state}`]}`} data-testid="interval" data-state={it.state} data-label={it.label}>
              <text className={styles.label} data-viz-text="label" style={LABEL_STYLE} data-motion-key={`label-${it.label}`} x={labelW} y={y + barH / 2} textAnchor="end" dominantBaseline="central">
                {itemLabel(it)}
              </text>
              <rect className={styles.bar} data-motion-key={`bar-${it.label}`} data-motion-value={it.state} x={x(it.s)} y={y} width={Math.max(2, x(it.e) - x(it.s))} height={barH} rx={3} />
              {it.state === 'skipped' && (
                <line className={styles.strike} data-motion-key={`strike-${it.label}`} x1={x(it.s)} x2={x(it.e)} y1={y + barH / 2} y2={y + barH / 2} />
              )}
            </g>
          );
        })}
        {lastX !== null && (
          <g className={styles.lastEnd} data-testid="last-end">
            <line data-motion-key="last-end-line" x1={lastX} x2={lastX} y1={TOP - 2} y2={axisY} />
            <text data-viz-text="label" style={LABEL_STYLE} data-motion-key="last-end-text" x={lastX} y={TOP / 2} textAnchor={lastX > W - 70 ? 'end' : 'middle'} dominantBaseline="central">lastEnd = {lastEnd}</text>
          </g>
        )}
        {lastX === null && (
          <text className={styles.lastEndNone} data-viz-text="label" style={LABEL_STYLE} data-motion-key="last-end-text" data-testid="last-end-none" x={plotX} y={TOP / 2} dominantBaseline="central">lastEnd = -∞</text>
        )}
      </FitSvg>
    </div>
  );
}
