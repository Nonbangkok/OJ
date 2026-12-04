import { FitSvg, textScaleBounds } from '../../motion';
import styles from './GreedyViews.module.css';

export interface PotionsView {
  bottles: { a: number; state: 'pending' | 'current' | 'drunk' | 'thrown' }[];
  hp: number | null;
  /** Values in the min-heap, smallest (top) first. */
  heap: number[];
}

const LM = 8;
const CW = 34;
// The heap caption is about 240 units wide; the row of bottles sets the width otherwise.
const MIN_W = 260;
const CH = 30;
const ROW_Y = 40;
const HEAP_Y = 120;
const H = 168;
// Text is 15 units: the fit keeps it between 11 and 28px. The root's padding (16 x 24 px) does not scale.
const FIT = { ...textScaleBounds(15, 15), insetX: 16, insetY: 24 };

export default function PotionsRenderer({ view }: { view: PotionsView }) {
  const { bottles, hp, heap } = view;
  const W = Math.max(MIN_W, 2 * LM + bottles.length * CW);
  const cx = (i: number): number => LM + i * CW;
  return (
    <div className={styles.root}>
      <FitSvg
        className={styles.svg}
        viewWidth={W}
        viewHeight={H}
        fit={FIT}
        role="img"
        aria-label={`${bottles.length} potions in a row, hp ${hp ?? 0}`}
        fontSize={15}
      >
        <text className={styles.stat} x={LM} y={20} data-testid="hp">hp = {hp ?? 0}</text>
        {bottles.map((b, i) => (
          <g key={i} className={styles[`s_${b.state}`]} data-testid="bottle" data-state={b.state}>
            <rect className={styles.shape} data-motion-key={`bottle-${i}`} data-motion-value={b.state} x={cx(i) + 2} y={ROW_Y} width={CW - 4} height={CH} rx={5} />
            <text className={styles.num} x={cx(i) + CW / 2} y={ROW_Y + CH / 2 + 4.5} textAnchor="middle">{b.a}</text>
            <text className={styles.muted} x={cx(i) + CW / 2} y={ROW_Y + CH + 16} textAnchor="middle">{i}</text>
            {b.state === 'thrown' && <line className={styles.strike} data-motion-key={`strike-${i}`} x1={cx(i) + 4} x2={cx(i) + CW - 4} y1={ROW_Y + CH / 2} y2={ROW_Y + CH / 2} />}
          </g>
        ))}
        <text className={styles.hdr} x={LM} y={HEAP_Y - 12}>min-heap drunk (top first)</text>
        {heap.map((v, i) => {
          // A heap value is a traveller: a push slides the larger ones right. Equal values are told apart by their order.
          const id = `${v}#${heap.slice(0, i).filter((u) => u === v).length}`;
          return (
            <g key={i} className={i === 0 ? styles.s_current : styles.s_drunk} data-testid="heap-item">
              <rect className={styles.shape} data-motion-key={`heap-box-${id}`} data-motion-value={i === 0 ? 'top' : 'rest'} x={cx(i) + 2} y={HEAP_Y} width={CW - 4} height={CH} rx={5} />
              <text className={styles.num} data-motion-key={`heap-val-${id}`} x={cx(i) + CW / 2} y={HEAP_Y + CH / 2 + 4.5} textAnchor="middle">{v}</text>
            </g>
          );
        })}
      </FitSvg>
    </div>
  );
}
