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
const LABEL_W = 110;
const PLOT_X = LABEL_W + 6;
const PLOT_W = W - PLOT_X - 12;
const TOP = 44;
const ROW_H = 28;
const BAR_H = 16;

export const fractionalHeight = (rows: number): number => TOP + 28 + rows * ROW_H + 10;

export default function FractionalRenderer({ view }: { view: FractionalView }) {
  const { cap, items, left, total, axisMax } = view;
  const H = fractionalHeight(items.length);
  const x = (u: number): number => PLOT_X + (u / axisMax) * PLOT_W;
  // Where each item's piece starts in the bag: the sum of the takes before it.
  const starts = items.map((_, k) => items.slice(0, k).reduce((sum, it) => sum + it.take, 0));
  return (
    <div className={styles.root}>
      <svg
        className={styles.svg}
        viewBox={`0 0 ${W} ${H}`}
        style={{ maxWidth: `${W * 1.5}px` }}
        role="img"
        aria-label={`Bag of capacity ${cap} and ${items.length} items`}
        fontSize={15}
      >
        <text className={styles.stat} x={8} y={16} data-testid="total">total = {Number(total.toFixed(2))}</text>
        <text className={styles.hdr} x={W - 8} y={16} textAnchor="end" data-testid="cap-left">cap = {left}</text>
        <text className={styles.hdr} x={LABEL_W} y={TOP + 12} textAnchor="end">bag</text>
        <rect className={styles.shape} x={x(0)} y={TOP} width={x(cap) - x(0)} height={BAR_H + 4} rx={3} data-testid="bag" />
        {items.map((it, k) =>
          it.take <= 0 ? null : (
            <rect key={it.label} className={styles.fillbar} x={x(starts[k])} y={TOP + 1} width={x(starts[k] + it.take) - x(starts[k])} height={BAR_H + 2} data-testid="bag-piece" data-label={it.label} />
          ),
        )}
        {items.map((it, row) => {
          const y = TOP + 28 + row * ROW_H + (ROW_H - BAR_H) / 2;
          return (
            <g key={it.label} className={styles[`s_${it.state}`]} data-testid="item" data-state={it.state} data-label={it.label}>
              <text className={styles.label} x={LABEL_W} y={y + BAR_H / 2 + 4.5} textAnchor="end">{it.label} v/w {Number((it.v / it.w).toFixed(2))}</text>
              <rect className={styles.shape} x={x(0)} y={y} width={x(it.w) - x(0)} height={BAR_H} rx={3} />
              {it.take > 0 && <rect className={styles.fillbar} x={x(0)} y={y} width={x(it.take) - x(0)} height={BAR_H} rx={3} data-testid="item-take" />}
              <text className={styles.num} x={x(it.w) + 6 > W - 40 ? x(it.w) - 6 : x(it.w) + 6} y={y + BAR_H / 2 + 4.5} textAnchor={x(it.w) + 6 > W - 40 ? 'end' : 'start'}>
                {it.take}/{it.w}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
