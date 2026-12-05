import { FitSvg, textScaleBounds, useFitScale, vizFont } from '../../motion';
import { NOTE_ROW_PX, READOUT_ROW_PX, monoWidth, readoutRow } from './textUnits';
import styles from './GreedyViews.module.css';

export interface PotionsView {
  bottles: { a: number; state: 'pending' | 'current' | 'drunk' | 'thrown' }[];
  hp: number | null;
  /** Values in the min-heap, smallest (top) first. */
  heap: number[];
}

/** A bottle's value (up to "-99") is a value in its box; the indexes, row names and the readout are labels. */
const VALUE = 14;
const LABEL = 14;
const VALUE_STYLE = vizFont(VALUE);
const LABEL_STYLE = vizFont(LABEL);
/** The row-name column: "drunk" (the heap's name in the code) at the base size. */
const LM = monoWidth(5, LABEL) + 8;
const CW = 42;
const CH = 34;
const ROW_Y = 4;
const HEAP_Y = 70;
const H = HEAP_Y + CH + 4;
/** The fit keeps the labels at 11px or more and the values at 26px or less; the padding and the HTML rows do not scale. */
const FIT = { ...textScaleBounds(Math.min(VALUE, LABEL), VALUE), insetX: 16, insetY: 24 + READOUT_ROW_PX + NOTE_ROW_PX };

export default function PotionsRenderer({ view }: { view: PotionsView }) {
  const { bottles, hp, heap } = view;
  const W = LM + bottles.length * CW + 8;
  const fit = useFitScale(W, H, FIT);
  const cx = (i: number): number => LM + i * CW;
  return (
    <div className={styles.root}>
      <div className={styles.readouts} style={readoutRow(W, fit)}>
        <span className={styles.readoutStat} data-viz-text="label" style={LABEL_STYLE} data-testid="hp">hp = {hp ?? 0}</span>
      </div>
      <FitSvg
        className={styles.svg}
        viewWidth={W}
        viewHeight={H}
        fit={{ min: fit, max: fit }}
        role="img"
        aria-label={`${bottles.length} potions in a row, hp ${hp ?? 0}`}
      >
        <text className={styles.hdr} data-viz-text="label" style={LABEL_STYLE} x={LM - 8} y={ROW_Y + CH / 2} textAnchor="end" dominantBaseline="central">a</text>
        <text className={styles.hdr} data-viz-text="label" style={LABEL_STYLE} x={LM - 8} y={HEAP_Y + CH / 2} textAnchor="end" dominantBaseline="central">drunk</text>
        {bottles.map((b, i) => (
          <g key={i} className={styles[`s_${b.state}`]} data-testid="bottle" data-state={b.state}>
            <rect className={styles.shape} data-motion-key={`bottle-${i}`} data-motion-value={b.state} x={cx(i) + 2} y={ROW_Y} width={CW - 4} height={CH} rx={5} />
            <text className={styles.num} data-viz-text="value" style={VALUE_STYLE} x={cx(i) + CW / 2} y={ROW_Y + CH / 2} textAnchor="middle" dominantBaseline="central">{b.a}</text>
            <text className={styles.muted} data-viz-text="label" style={LABEL_STYLE} x={cx(i) + CW / 2} y={ROW_Y + CH + 12} textAnchor="middle" dominantBaseline="central">{i}</text>
            {b.state === 'thrown' && <line className={styles.strike} data-motion-key={`strike-${i}`} x1={cx(i) + 4} x2={cx(i) + CW - 4} y1={ROW_Y + CH / 2} y2={ROW_Y + CH / 2} />}
          </g>
        ))}
        {heap.map((v, i) => {
          // A heap value is a traveller: a push slides the larger ones right. Equal values are told apart by their order.
          const id = `${v}#${heap.slice(0, i).filter((u) => u === v).length}`;
          return (
            <g key={i} className={i === 0 ? styles.s_current : styles.s_drunk} data-testid="heap-item">
              <rect className={styles.shape} data-motion-key={`heap-box-${id}`} data-motion-value={i === 0 ? 'top' : 'rest'} x={cx(i) + 2} y={HEAP_Y} width={CW - 4} height={CH} rx={5} />
              <text className={styles.num} data-viz-text="value" style={VALUE_STYLE} data-motion-key={`heap-val-${id}`} x={cx(i) + CW / 2} y={HEAP_Y + CH / 2} textAnchor="middle" dominantBaseline="central">{v}</text>
            </g>
          );
        })}
      </FitSvg>
      <p className={styles.caption} data-viz-text="note">drunk is a min-heap: smallest (top) first</p>
    </div>
  );
}
