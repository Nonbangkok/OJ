import type { CSSProperties } from 'react';
import { FitSvg, textScaleBounds, useFitScale } from '../../motion';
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
export const FONT_SIZE = 15;
const X0 = 92;
const CHAR_W = FONT_SIZE * 0.62;
const LABEL_X = 56;
const X1 = 424;

/** The viewBox is 440 wide and as tall as its rows need. */
export const VIEW_BOX = { width: 440, height: (rows: number) => TOP + rows * ROW_H + 28 } as const;

/**
 * Size at scale 1 (CSS px) of the caption above and the readout under the drawing, matching
 * IntervalsRenderer.module.css; the root's own padding does not scale.
 */
export const INTERVALS_LAYOUT = { CAPTION_PX: 20, READOUT_PX: 32, PAD_X_PX: 16, PAD_Y_PX: 24 } as const;

const scale = (v: number, max: number) => X0 + (Math.max(0, Math.min(v, max)) / Math.max(1, max)) * (X1 - X0);
const rowTop = (k: number) => TOP + k * ROW_H;

export interface Box {
  id: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Every box the drawing occupies, for the bounds test. */
export function layoutIntervals(view: IntervalsView): Box[] {
  const { rows, axisMax, active, clashAt } = view;
  const boxes: Box[] = [];
  rows.forEach((row, k) => {
    boxes.push({ id: `bar-${k}`, x0: scale(row.s, axisMax), y0: rowTop(k) + 5, x1: scale(row.e, axisMax), y1: rowTop(k) + 19 });
    boxes.push({ id: `label-${k}`, x0: LABEL_X, y0: rowTop(k) + 5, x1: LABEL_X + `#${row.id}`.length * CHAR_W, y1: rowTop(k) + 22 });
  });
  clashAt.forEach((i) => {
    const a = rows[i];
    const b = rows[i + 1];
    if (a && b) boxes.push({ id: `overlap-${i}`, x0: scale(b.s, axisMax), y0: rowTop(i) + 3, x1: scale(Math.min(a.e, b.e), axisMax), y1: rowTop(i + 1) + 21 });
  });
  if (active !== null) {
    boxes.push({ id: 'pointer-i', x0: 4, y0: rowTop(active) + 5, x1: 4 + CHAR_W, y1: rowTop(active) + 22 });
    boxes.push({ id: 'pointer-i1', x0: 4, y0: rowTop(active + 1) + 5, x1: 4 + 'i + 1'.length * CHAR_W, y1: rowTop(active + 1) + 22 });
  }
  const axisY = TOP + rows.length * ROW_H;
  boxes.push({ id: 'axis', x0: X0, y0: axisY, x1: X1, y1: axisY + 24 });
  return boxes;
}

export default function IntervalsRenderer({ view }: { view: IntervalsView }) {
  const { rows, axisMax, sorted, active, clashAt, readout } = view;
  const height = VIEW_BOX.height(rows.length);
  // Text is 12px (the caption) to 15 units (the bars' labels); the caption and readout scale with the drawing.
  const fit = useFitScale(VIEW_BOX.width, height + INTERVALS_LAYOUT.CAPTION_PX + INTERVALS_LAYOUT.READOUT_PX, {
    ...textScaleBounds(12, FONT_SIZE),
    insetX: INTERVALS_LAYOUT.PAD_X_PX,
    insetY: INTERVALS_LAYOUT.PAD_Y_PX,
  });
  const axisY = TOP + rows.length * ROW_H;
  const step = axisMax <= 20 ? 5 : 10;
  const ticks = Array.from({ length: Math.floor(axisMax / step) + 1 }, (_, k) => k * step);
  const inClash = (k: number) => clashAt.includes(k) || clashAt.includes(k - 1);
  const stateOf = (k: number) => (active !== null && (k === active || k === active + 1) ? 'current' : inClash(k) ? 'clash' : 'idle');

  return (
    <div className={styles.root} style={{ '--viz-fit': fit } as CSSProperties}>
      <p className={styles.caption}>{sorted ? 'm after sort: ordered by s, then e' : 'm in input order'}</p>
      <FitSvg className={styles.svg} viewWidth={VIEW_BOX.width} viewHeight={height} fit={{ min: fit, max: fit }} role="img" aria-label={`${rows.length} meetings on a time axis from 0 to ${axisMax}`}>
        {ticks.map((t) => (
          <line key={t} className={styles.grid} x1={scale(t, axisMax)} x2={scale(t, axisMax)} y1={TOP} y2={axisY} />
        ))}
        {rows.map((row, k) => (
          <g key={row.id}>
            <text className={styles.label} data-testid="interval-label" data-motion-key={`label-${row.id}`} x={LABEL_X} y={rowTop(k) + 18}>{`#${row.id}`}</text>
            <rect
              className={styles.bar}
              data-testid="interval-bar"
              data-state={stateOf(k)}
              data-motion-key={`bar-${row.id}`}
              x={scale(row.s, axisMax)}
              y={rowTop(k) + 5}
              width={Math.max(2, scale(row.e, axisMax) - scale(row.s, axisMax))}
              height={14}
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
              y={rowTop(i) + 3}
              width={Math.max(2, scale(Math.min(a.e, b.e), axisMax) - x0)}
              height={rowTop(i + 1) + 21 - (rowTop(i) + 3)}
              rx={3}
            />
          );
        })}
        {active !== null && (
          <g className={styles.pointer}>
            <text data-testid="pointer-i" data-motion-key="ptr-i" x={4} y={rowTop(active) + 18}>i</text>
            <text data-testid="pointer-i1" data-motion-key="ptr-i1" x={4} y={rowTop(active + 1) + 18}>i + 1</text>
          </g>
        )}
        <line className={styles.axis} x1={X0} x2={X1} y1={axisY + 2} y2={axisY + 2} />
        {ticks.map((t) => (
          <text key={t} className={styles.tick} x={scale(t, axisMax)} y={axisY + 19} textAnchor="middle">{t}</text>
        ))}
      </FitSvg>
      <div className={styles.readout} data-testid="readout">{readout}</div>
    </div>
  );
}
