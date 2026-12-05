import { FitSvg, textScaleBounds, useFitScale, vizFont } from '../../motion';
import { READOUT_ROW_PX, barHeight, labelUnits, monoWidth, readoutRow } from './textUnits';
import styles from './GreedyViews.module.css';

export interface FractionalView {
  cap: number;
  /** Sorted by value per weight once the code has sorted them. */
  items: { label: string; w: number; v: number; take: number; state: 'pending' | 'current' | 'done' }[];
  left: number;
  total: number;
  axisMax: number;
}

const W = 440;
const PAD_Y = 6;
const ROW_H = 32;
/** A bar is 18 to 24 units thick, by the size of its label at the fit (textUnits.barHeight). */
const BAR_MIN = 18;
const BAR_MAX = 24;
/** Room between the bag and the items. */
const BAG_GAP = 10;
/** Every text is a label (item names, amounts, the readouts); 15 units keep the phone's 0.77 fit at 11px. */
const LABEL = 15;
const LABEL_STYLE = vizFont(LABEL);
/**
 * No text sits inside a shape, so only the labels' 11px floor bounds the fit; the labels cap themselves at 16px and
 * the bars grow on. The root's padding (16 x 24 px) and the readout row do not scale.
 */
const FIT = { min: textScaleBounds(LABEL, LABEL).min, insetX: 16, insetY: 24 + READOUT_ROW_PX };

export const fractionalHeight = (rows: number): number => PAD_Y + ROW_H + BAG_GAP + rows * ROW_H + PAD_Y;

const itemLabel = (it: { label: string; w: number; v: number }): string => `${it.label} v/w ${Number((it.v / it.w).toFixed(2))}`;

export default function FractionalRenderer({ view }: { view: FractionalView }) {
  const { cap, items, left, total, axisMax } = view;
  const H = fractionalHeight(items.length);
  const fit = useFitScale(W, H, FIT);
  // The label column and the amounts' margin are as wide as their text at this fit: what a capped label frees goes to the bars.
  const lu = labelUnits(LABEL, fit);
  const barH = barHeight(lu, BAR_MIN, BAR_MAX);
  const labelW = monoWidth(Math.max(3, ...items.map((it) => itemLabel(it).length)), lu) + 2;
  const amountW = monoWidth(Math.max(...items.map((it) => `${it.w}/${it.w}`.length)), lu) + 8;
  const plotX = labelW + 8;
  const plotW = W - plotX - amountW;
  const x = (u: number): number => plotX + (u / axisMax) * plotW;
  // Where each item's piece starts in the bag: the sum of the takes before it.
  const starts = items.map((_, k) => items.slice(0, k).reduce((sum, it) => sum + it.take, 0));
  const bagY = PAD_Y + (ROW_H - barH) / 2;
  return (
    <div className={styles.root}>
      <div className={styles.readouts} style={readoutRow(W, fit)}>
        <span className={styles.readoutStat} data-viz-text="label" style={LABEL_STYLE} data-testid="total">total = {Number(total.toFixed(2))}</span>
        <span className={styles.readoutMuted} data-viz-text="label" style={LABEL_STYLE} data-testid="cap-left">cap = {left}</span>
      </div>
      <FitSvg
        className={styles.svg}
        viewWidth={W}
        viewHeight={H}
        fit={{ min: fit, max: fit }}
        role="img"
        aria-label={`Bag of capacity ${cap} and ${items.length} items`}
      >
        <text className={styles.hdr} data-viz-text="label" style={LABEL_STYLE} x={labelW} y={bagY + barH / 2} textAnchor="end" dominantBaseline="central">bag</text>
        <rect className={styles.shape} x={x(0)} y={bagY} width={x(cap) - x(0)} height={barH} rx={3} data-testid="bag" />
        {items.map((it, k) =>
          it.take <= 0 ? null : (
            <rect key={it.label} className={styles.fillbar} data-motion-key={`piece-${it.label}`} x={x(starts[k])} y={bagY + 1} width={x(starts[k] + it.take) - x(starts[k])} height={barH - 2} data-testid="bag-piece" data-label={it.label} />
          ),
        )}
        {items.map((it, row) => {
          const y = PAD_Y + ROW_H + BAG_GAP + row * ROW_H + (ROW_H - barH) / 2;
          return (
            <g key={it.label} className={styles[`s_${it.state}`]} data-testid="item" data-state={it.state} data-label={it.label}>
              <text className={styles.label} data-viz-text="label" style={LABEL_STYLE} data-motion-key={`label-${it.label}`} x={labelW} y={y + barH / 2} textAnchor="end" dominantBaseline="central">{itemLabel(it)}</text>
              <rect className={styles.shape} data-motion-key={`weight-${it.label}`} x={x(0)} y={y} width={x(it.w) - x(0)} height={barH} rx={3} />
              {it.take > 0 && <rect className={styles.fillbar} data-motion-key={`take-${it.label}`} x={x(0)} y={y} width={x(it.take) - x(0)} height={barH} rx={3} data-testid="item-take" />}
              <text className={styles.num} data-viz-text="label" style={LABEL_STYLE} data-motion-key={`amount-${it.label}`} data-motion-value={it.take} x={x(it.w) + 6} y={y + barH / 2} dominantBaseline="central">
                {it.take}/{it.w}
              </text>
            </g>
          );
        })}
      </FitSvg>
    </div>
  );
}
