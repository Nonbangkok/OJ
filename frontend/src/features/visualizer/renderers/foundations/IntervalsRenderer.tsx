import type { CSSProperties } from 'react';
import { VISUALIZER } from '../../../../config/constants';
import { FitSvg, textScaleBounds, useFitScale, vizFont } from '../../motion';
import styles from './IntervalsRenderer.module.css';

export interface IntervalRow {
  /** Which meeting this is, counted from 1 in the input. */
  id: number;
  /** Half-open [s, e). */
  s: number;
  e: number;
}

export interface IntervalsView {
  /** Top to bottom, in the order of the array m at this step. */
  rows: IntervalRow[];
  /** The right end of the time axis. */
  axisMax: number;
  sorted: boolean;
  /** The pair (active, active + 1) being compared, or null. */
  active: number | null;
  /** Each i whose rows i and i + 1 overlap. */
  clashAt: number[];
  readout: string;
}

const ROW_H = 24;
const TOP = 10;
/** A bar is 16 of its row's 24 units, its label 13: the label stays shorter than the bar it names. */
const BAR_Y = 4;
const BAR_H = 16;
/** Every text in the drawing is a label (motion/text.ts): 13 drawing units at fit 1, never more than 16px. */
export const FONT_SIZE = 13;
const LABEL_FONT = vizFont(FONT_SIZE);
/** The readout under the drawing: a 14px label at fit 1. */
const READOUT_FONT = vizFont(14);
const GLYPH = 0.62;
const X1 = 424;
/** The tick labels' band under the axis: what grows with the drawing, and 1.2 units per unit of label size. */
const AXIS_GROW = 10;
const AXIS_PER_UNIT = 1.2;

/** The labels' size in drawing units at this fit: FONT_SIZE, less once that would pass the 16px label cap. */
export function labelUnits(fit: number): number {
  return Math.min(FONT_SIZE, VISUALIZER.TEXT_LABEL_MAX_PX / Math.max(fit, 1e-6));
}

/** The viewBox is 440 wide and as tall as its rows and the tick labels (`units` drawing units) need. */
export const VIEW_BOX = { width: 440, height: (rows: number, units: number = FONT_SIZE) => TOP + rows * ROW_H + AXIS_GROW + AXIS_PER_UNIT * units } as const;

/**
 * Size at scale 1 (CSS px) of the caption above (a 13px note) and the readout under the drawing (a label, at most
 * 16px on a 1.5 line), matching IntervalsRenderer.module.css; neither grows with the drawing, nor does the root's
 * own padding.
 */
export const INTERVALS_LAYOUT = { CAPTION_PX: 21, READOUT_PX: 8 + 24, PAD_X_PX: 16, PAD_Y_PX: 24 } as const;

/**
 * Where the left column's labels sit for labels of `units` drawing units: the pointers (`i + 1`) at the left edge,
 * the meeting numbers (`#12`) after them, the time axis after those. As the labels stop growing, the axis takes
 * back the room.
 */
function columns(rows: IntervalRow[], units: number) {
  const charW = units * GLYPH;
  const labelX = 4 + 'i + 1'.length * charW + 10;
  const idChars = Math.max(2, ...rows.map((r) => `#${r.id}`.length));
  return { charW, labelX, x0: labelX + idChars * charW + 8 };
}

const scaleFrom = (x0: number) => (v: number, max: number) => x0 + (Math.max(0, Math.min(v, max)) / Math.max(1, max)) * (X1 - x0);
const rowTop = (k: number) => TOP + k * ROW_H;

export interface Box {
  id: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Every box the drawing occupies at labels of `units` drawing units, for the bounds test. */
export function layoutIntervals(view: IntervalsView, units: number = FONT_SIZE): Box[] {
  const { rows, axisMax, active, clashAt } = view;
  const { charW, labelX, x0 } = columns(rows, units);
  const scale = scaleFrom(x0);
  const boxes: Box[] = [];
  rows.forEach((row, k) => {
    boxes.push({ id: `bar-${k}`, x0: scale(row.s, axisMax), y0: rowTop(k) + BAR_Y, x1: scale(row.e, axisMax), y1: rowTop(k) + BAR_Y + BAR_H });
    boxes.push({ id: `label-${k}`, x0: labelX, y0: rowTop(k) + 12 - 0.6 * units, x1: labelX + `#${row.id}`.length * charW, y1: rowTop(k) + 12 + 0.6 * units });
  });
  clashAt.forEach((i) => {
    const a = rows[i];
    const b = rows[i + 1];
    if (a && b) boxes.push({ id: `overlap-${i}`, x0: scale(b.s, axisMax), y0: rowTop(i) + BAR_Y - 2, x1: scale(Math.min(a.e, b.e), axisMax), y1: rowTop(i + 1) + BAR_Y + BAR_H + 2 });
  });
  if (active !== null) {
    boxes.push({ id: 'pointer-i', x0: 4, y0: rowTop(active) + 5, x1: 4 + charW, y1: rowTop(active) + 22 });
    boxes.push({ id: 'pointer-i1', x0: 4, y0: rowTop(active + 1) + 5, x1: 4 + 'i + 1'.length * charW, y1: rowTop(active + 1) + 22 });
  }
  const axisY = TOP + rows.length * ROW_H;
  boxes.push({ id: 'axis', x0, y0: axisY, x1: X1, y1: axisY + 6 + 1.1 * units });
  return boxes;
}

export default function IntervalsRenderer({ view }: { view: IntervalsView }) {
  const { rows, axisMax, sorted, active, clashAt, readout } = view;
  // Only the rows and the axis grow with the drawing. Its text is all labels and notes, which stop at 16px and stay
  // 13px, so their room is an inset at that size; with no values in it, the drawing may grow to the scale cap.
  const fit = useFitScale(VIEW_BOX.width, VIEW_BOX.height(rows.length, 0), {
    ...textScaleBounds(FONT_SIZE, FONT_SIZE),
    max: VISUALIZER.SCALE_MAX,
    insetX: INTERVALS_LAYOUT.PAD_X_PX,
    insetY: INTERVALS_LAYOUT.PAD_Y_PX + INTERVALS_LAYOUT.CAPTION_PX + INTERVALS_LAYOUT.READOUT_PX + AXIS_PER_UNIT * VISUALIZER.TEXT_LABEL_MAX_PX,
  });
  const units = labelUnits(fit);
  const height = VIEW_BOX.height(rows.length, units);
  const { labelX, x0 } = columns(rows, units);
  const scale = scaleFrom(x0);
  const axisY = TOP + rows.length * ROW_H;
  const step = axisMax <= 20 ? 5 : 10;
  const ticks = Array.from({ length: Math.floor(axisMax / step) + 1 }, (_, k) => k * step);
  const inClash = (k: number) => clashAt.includes(k) || clashAt.includes(k - 1);
  const stateOf = (k: number) => (active !== null && (k === active || k === active + 1) ? 'current' : inClash(k) ? 'clash' : 'idle');

  return (
    // The readout never shrinks below its fit-1 size (--viz-fit-text); the svg's labels follow the svg's fit.
    <div className={styles.root} style={{ '--viz-fit': fit, '--viz-fit-text': Math.max(1, fit) } as CSSProperties}>
      <p className={styles.caption} data-viz-text="note">{sorted ? 'm after sort: ordered by s, then e' : 'm in input order'}</p>
      <FitSvg className={styles.svg} viewWidth={VIEW_BOX.width} viewHeight={height} fit={{ min: fit, max: fit }} role="img" aria-label={`${rows.length} meetings on a time axis from 0 to ${axisMax}`}>
        {ticks.map((t) => (
          <line key={t} className={styles.grid} x1={scale(t, axisMax)} x2={scale(t, axisMax)} y1={TOP} y2={axisY} />
        ))}
        {rows.map((row, k) => (
          <g key={row.id}>
            <text className={styles.label} data-testid="interval-label" data-motion-key={`label-${row.id}`} data-viz-text="label" style={LABEL_FONT} x={labelX} y={rowTop(k) + 12} dominantBaseline="central">
              {`#${row.id}`}
            </text>
            <rect
              className={styles.bar}
              data-testid="interval-bar"
              data-state={stateOf(k)}
              data-motion-key={`bar-${row.id}`}
              x={scale(row.s, axisMax)}
              y={rowTop(k) + BAR_Y}
              width={Math.max(2, scale(row.e, axisMax) - scale(row.s, axisMax))}
              height={BAR_H}
              rx={3}
            />
          </g>
        ))}
        {clashAt.map((i) => {
          const a = rows[i];
          const b = rows[i + 1];
          if (!a || !b) return null;
          const x0 = scale(b.s, axisMax);
          return (
            <rect
              key={i}
              className={styles.overlap}
              data-testid="overlap"
              data-state="clash"
              data-motion-key={`overlap-${i}`}
              x={x0}
              y={rowTop(i) + BAR_Y - 2}
              width={Math.max(2, scale(Math.min(a.e, b.e), axisMax) - x0)}
              height={rowTop(i + 1) - rowTop(i) + BAR_H + 4}
              rx={3}
            />
          );
        })}
        {active !== null && (
          <g className={styles.pointer}>
            <text data-testid="pointer-i" data-motion-key="ptr-i" data-viz-text="label" style={LABEL_FONT} x={4} y={rowTop(active) + 12} dominantBaseline="central">
              i
            </text>
            <text data-testid="pointer-i1" data-motion-key="ptr-i1" data-viz-text="label" style={LABEL_FONT} x={4} y={rowTop(active + 1) + 12} dominantBaseline="central">
              i + 1
            </text>
          </g>
        )}
        <line className={styles.axis} x1={x0} x2={X1} y1={axisY + 2} y2={axisY + 2} />
        {ticks.map((t) => (
          <text key={t} className={styles.tick} data-viz-text="label" style={LABEL_FONT} x={scale(t, axisMax)} y={axisY + 6 + 0.95 * units} textAnchor="middle">
            {t}
          </text>
        ))}
      </FitSvg>
      <div className={styles.readout} data-testid="readout" data-viz-text="label" style={READOUT_FONT}>
        {readout}
      </div>
    </div>
  );
}
