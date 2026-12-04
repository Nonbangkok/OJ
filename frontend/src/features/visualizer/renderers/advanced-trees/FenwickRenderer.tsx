import { useRef } from 'react';
import { FitSvg, textScaleBounds } from '../../motion';
import styles from './FenwickRenderer.module.css';
import { useScrollActiveIntoView } from './useScrollActiveIntoView';
import { bitLength, coverage, lowbit, toBinary } from './fenwickGeometry';

export type FenwickSign = '' | '+' | '-';

export interface FenwickView {
  n: number;
  /** The real array a[1..n] (a[i - 1]); the code keeps only t, this is what t stands for. */
  a: number[];
  /** t[1..n] (t[i - 1]). */
  t: number[];
  /** The cell i the loop is on this step; null between loops. */
  cur: number | null;
  /** Cells the loop already passed in this call (not `cur`); `sign` is how a rangeSum counts them. */
  visited: { i: number; sign: FenwickSign }[];
  /** lowbit(cur), and the index the loop jumps to next (0 or past n ends the loop). */
  lowbit: number | null;
  next: number | null;
  dir: 'up' | 'down' | null;
  /** The position an add changes (a[target]). */
  target: number | null;
  /** The running sum s, or the finished answer. */
  sum: number | null;
  /** What is going on, e.g. "2 1 7: sum of a[1..7]". */
  label: string;
  /** Replaces the lowbit lines of the info block (the median template's descent has its own). */
  info?: string[];
  /** Replaces the caption under the info block. */
  caption?: string;
  /** A row of text under the index row, one entry per position (e.g. the value a compressed position stands for). */
  values?: (number | string)[];
}

export const SLOT = 44;
export const PAD = 12;
export const BAR_H = 38;
export const BAR_GAP = 4;
export const INFO_H = 8;
export const A_H = 30;
export const FONT = 13;
export const MIN_W = 340;
/** Average glyph width as a fraction of the font size, for fitting text into a bar. */
const GLYPH = 0.6;
/**
 * CSS px per drawing unit: the largest that fits the canvas, with the 13px text between 11px and 28px (a longer
 * array scrolls sideways inside the canvas). The root's padding (12px tall, 8px wide each side) and the info block
 * above the drawing (three lines and the caption at 13px x 1.45, and its margin) do not scale.
 */
export const INFO_LINES = 4;
const FIT = { ...textScaleBounds(FONT, FONT), insetX: 16, insetY: 24 + 4 + Math.ceil(INFO_LINES * FONT * 1.45) };

export function layout(n: number, hasValues = false) {
  const top = 1 << Math.floor(Math.log2(Math.max(1, n)));
  const levels = Math.log2(top) + 1;
  const W = Math.max(n * SLOT + 2 * PAD, MIN_W);
  const x0 = (W - n * SLOT) / 2;
  const barsTop = INFO_H;
  const barY = (i: number): number => barsTop + (levels - 1 - Math.log2(lowbit(i))) * (BAR_H + BAR_GAP);
  const aTop = barsTop + levels * (BAR_H + BAR_GAP) + 4;
  const H = aTop + A_H + FONT + 10 + (hasValues ? FONT + 6 : 0);
  return { W, H, x0, levels, barY, aTop };
}

type BarState = 'idle' | 'visited' | 'current';
type CellState = 'idle' | 'target' | 'cover' | 'plus' | 'minus';

const fit = (text: string, width: number) => (text.length * FONT * GLYPH > width ? { textLength: width, lengthAdjust: 'spacingAndGlyphs' as const } : {});

export default function FenwickRenderer({ view }: { view: FenwickView }) {
  const { n, a, t, cur, visited, target } = view;
  const { W, H, x0, barY, aTop } = layout(n, view.values !== undefined);
  const rootRef = useRef<HTMLDivElement>(null);
  useScrollActiveIntoView(rootRef, view);
  const bits = bitLength(n);

  const visitedOf = (i: number) => visited.find((v) => v.i === i);
  const barState = (i: number): BarState => (i === cur ? 'current' : visitedOf(i) ? 'visited' : 'idle');

  const cellState = (p: number): CellState => {
    if (p === target) return 'target';
    if (cur !== null) {
      const [lo, hi] = coverage(cur);
      if (p >= lo && p <= hi) return 'cover';
    }
    for (const sign of ['-', '+'] as const) {
      if (visited.some((v) => v.sign === sign && p >= coverage(v.i)[0] && p <= coverage(v.i)[1])) return sign === '+' ? 'plus' : 'minus';
    }
    return 'idle';
  };

  const infoLines: string[] =
    view.info ??
    (cur !== null && view.lowbit !== null && view.next !== null
      ? [
          `i = ${cur} = ${toBinary(cur, bits)}`,
          `i & -i = ${toBinary(view.lowbit, bits)} = ${view.lowbit}`,
          `${view.dir === 'up' ? 'i += i & -i' : 'i -= i & -i'}  →  ${view.next}`,
        ]
      : [view.label, view.sum !== null ? `s = ${view.sum}` : '']);

  return (
    <div className={styles.root}>
      <div className={styles.info} data-testid="fenwick-info">
        {infoLines.map((line, k) => (
          <div key={k} className={k === 0 ? styles.infoHead : styles.infoLine}>
            {line || '\u00a0'}
          </div>
        ))}
        <div className={styles.caption}>{view.caption ?? 'bar t[i] covers (i - lowbit(i), i]'}</div>
      </div>
      <div className={styles.scroller} ref={rootRef}>
      <FitSvg
        className={styles.svg}
        viewWidth={W}
        viewHeight={H}
        fit={FIT}
        role="img"
        aria-label={`Fenwick tree of ${n} ${n === 1 ? 'cell' : 'cells'}: ${view.label}`}
      >
        {t.map((value, k) => {
          const i = k + 1;
          const lb = lowbit(i);
          const state = barState(i);
          const sign = visitedOf(i)?.sign ?? '';
          const x = x0 + (i - lb) * SLOT + 2;
          const w = lb * SLOT - 4;
          const y = barY(i);
          const label = `${sign === '-' ? '−' : sign}t[${i}]`;
          return (
            <g
              key={`bar${i}`}
              className={`${styles.bar} ${styles[`bar_${state}`]} ${sign === '-' ? styles.bar_minus : ''}`}
              data-testid="fenwick-bar"
              data-state={state}
              data-index={i}
              data-sign={sign}
            >
              {/* Motion: the empty bar and each of its texts are keyed apart, so the bar pulses with its state and the value with itself. */}
              <rect x={x} y={y} width={w} height={BAR_H} rx={5} data-motion-key={`bar-${i}`} data-motion-value={`${state}${sign}`} />
              <text x={x + w / 2} y={y + 14} fontSize={FONT} textAnchor="middle" className={styles.barLabel} {...fit(label, w - 4)}>
                {label}
              </text>
              <text
                x={x + w / 2}
                y={y + 31}
                fontSize={FONT}
                textAnchor="middle"
                className={styles.barValue}
                data-motion-key={`bar-value-${i}`}
                data-motion-value={String(value)}
                {...fit(String(value), w - 4)}
              >
                {value}
              </text>
            </g>
          );
        })}

        {a.map((value, k) => {
          const p = k + 1;
          const state = cellState(p);
          const x = x0 + k * SLOT + 2;
          return (
            <g key={`a${p}`} className={`${styles.cell} ${styles[`cell_${state}`]}`} data-testid="fenwick-cell" data-state={state} data-index={p}>
              <rect x={x} y={aTop} width={SLOT - 4} height={A_H} rx={4} data-motion-key={`cell-${p}`} data-motion-value={state} />
              <text
                x={x + (SLOT - 4) / 2}
                y={aTop + A_H / 2 + 1}
                fontSize={FONT}
                textAnchor="middle"
                dominantBaseline="central"
                className={styles.cellValue}
                data-motion-key={`cell-value-${p}`}
                data-motion-value={String(value)}
                {...fit(String(value), SLOT - 8)}
              >
                {value}
              </text>
              <text x={x + (SLOT - 4) / 2} y={aTop + A_H + FONT + 2} fontSize={FONT} textAnchor="middle" className={styles.cellIndex}>
                {p}
              </text>
              {view.values && (
                <text x={x + (SLOT - 4) / 2} y={aTop + A_H + 2 * FONT + 7} fontSize={FONT} textAnchor="middle" className={styles.cellValueText} data-testid="fenwick-value" data-motion-key={`pos-value-${p}`} data-motion-value={String(view.values[k])} {...fit(String(view.values[k]), SLOT - 6)}>
                  {view.values[k]}
                </text>
              )}
            </g>
          );
        })}
      </FitSvg>
      </div>
    </div>
  );
}
