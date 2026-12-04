import styles from './GreedyViews.module.css';

export interface PotionsView {
  bottles: { a: number; state: 'pending' | 'current' | 'drunk' | 'thrown' }[];
  hp: number | null;
  /** Values in the min-heap, smallest (top) first. */
  heap: number[];
}

const W = 440;
const LM = 8;
const CW = 34;
const CH = 30;
const ROW_Y = 40;
const HEAP_Y = 120;
const H = 168;

export default function PotionsRenderer({ view }: { view: PotionsView }) {
  const { bottles, hp, heap } = view;
  const cx = (i: number): number => LM + i * CW;
  return (
    <div className={styles.root}>
      <svg
        className={styles.svg}
        viewBox={`0 0 ${W} ${H}`}
        style={{ maxWidth: `${W * 1.5}px` }}
        role="img"
        aria-label={`${bottles.length} potions in a row, hp ${hp ?? 0}`}
        fontSize={13}
      >
        <text className={styles.stat} x={LM} y={20} data-testid="hp">hp = {hp ?? 0}</text>
        {bottles.map((b, i) => (
          <g key={i} className={styles[`s_${b.state}`]} data-testid="bottle" data-state={b.state}>
            <rect className={styles.shape} x={cx(i) + 2} y={ROW_Y} width={CW - 4} height={CH} rx={5} />
            <text className={styles.num} x={cx(i) + CW / 2} y={ROW_Y + CH / 2 + 4.5} textAnchor="middle">{b.a}</text>
            <text className={styles.muted} x={cx(i) + CW / 2} y={ROW_Y + CH + 16} textAnchor="middle">{i}</text>
            {b.state === 'thrown' && <line className={styles.strike} x1={cx(i) + 4} x2={cx(i) + CW - 4} y1={ROW_Y + CH / 2} y2={ROW_Y + CH / 2} />}
          </g>
        ))}
        <text className={styles.hdr} x={LM} y={HEAP_Y - 12}>min-heap drunk (top first)</text>
        {heap.map((v, i) => (
          <g key={i} className={i === 0 ? styles.s_current : styles.s_drunk} data-testid="heap-item">
            <rect className={styles.shape} x={cx(i) + 2} y={HEAP_Y} width={CW - 4} height={CH} rx={5} />
            <text className={styles.num} x={cx(i) + CW / 2} y={HEAP_Y + CH / 2 + 4.5} textAnchor="middle">{v}</text>
          </g>
        ))}
      </svg>
    </div>
  );
}
