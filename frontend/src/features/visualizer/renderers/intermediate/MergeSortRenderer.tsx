import { FitSvg, textScaleBounds } from '../../motion';
import styles from './MergeSortRenderer.module.css';

export interface MergeSortView {
  a: number[];
  /** Cells of buf written by the merge in progress; null elsewhere. */
  buf: (number | null)[];
  /** The running call's range a[l, r); null outside any call. */
  l: number | null;
  r: number | null;
  m: number | null;
  i: number | null;
  j: number | null;
  k: number | null;
  /** The a index just read, and the buf index just written. */
  read: number | null;
  wrote: number | null;
  /** Active calls, outermost first. */
  stack: [number, number][];
  /** Finished merges (sorted runs), left to right. */
  runs: [number, number][];
  /** Rows to reserve for the call stack, so the drawing keeps its height. */
  maxDepth: number;
}

const LM = 50;
const CW = 30;
const CH = 28;
const PAD = 8;
const FONT = 13;
// The row names and indexes are the smallest text; the fit keeps 13 units between 11 and 28px. The root's padding (16 x 24 px) does not scale.
const FIT = { ...textScaleBounds(FONT, FONT), insetX: 16, insetY: 24 };
const POINTER_Y = 16;
const A_Y = 30;
const BUF_Y = A_Y + CH + 38;
const RUNS_Y = BUF_Y + CH + 48;
const STACK_Y = RUNS_Y + 22;
const ROW = 14;

export const mergeSortSize = (n: number, maxDepth: number): { W: number; H: number } => ({
  W: LM + (n + 1) * CW + PAD,
  H: STACK_Y + maxDepth * ROW + PAD,
});

export default function MergeSortRenderer({ view }: { view: MergeSortView }) {
  const { a, buf, l, r, m, i, j, k, read, wrote, stack, runs, maxDepth } = view;
  const n = a.length;
  const { W, H } = mergeSortSize(n, maxDepth);
  const cx = (idx: number): number => LM + idx * CW;
  const mid = (idx: number): number => cx(idx) + CW / 2;
  const inRange = (idx: number): boolean => l !== null && r !== null && idx >= l && idx < r;

  // i and j can name the same cell (the left half drained before any right element was taken): nudge them apart.
  const pointer = (name: string, idx: number | null, className: string, below: boolean, dx = 0) => {
    if (idx === null) return null;
    const y = below ? BUF_Y + CH + 8 : A_Y - 6;
    const x = mid(idx) + dx;
    return (
      <g key={name} className={`${styles.pointer} ${className}`} data-testid={`pointer-${name}`} data-motion-key={`ptr-${name}`}>
        <path d={below ? `M${x} ${y} l-5 7 h10 z` : `M${x} ${y} l-5 -7 h10 z`} />
        <text x={x} y={below ? y + 22 : POINTER_Y} textAnchor="middle">{name}</text>
      </g>
    );
  };

  return (
    <div className={styles.root}>
      <FitSvg
        className={styles.svg}
        viewWidth={W}
        viewHeight={H}
        fit={FIT}
        role="img"
        aria-label={`Merge sort of ${n} values`}
        fontSize={FONT}
      >
        <text className={styles.rowName} x={LM - 6} y={A_Y + CH / 2 + 4.5} textAnchor="end">a</text>
        <text className={styles.rowName} x={LM - 6} y={BUF_Y + CH / 2 + 4.5} textAnchor="end">buf</text>
        <text className={styles.rowName} x={LM - 6} y={RUNS_Y + 5} textAnchor="end">runs</text>
        <text className={styles.rowName} x={LM - 6} y={STACK_Y + 9} textAnchor="end">calls</text>

        {a.map((value, idx) => {
          const state = read === idx ? 'read' : inRange(idx) ? 'range' : 'out';
          return (
            <g key={idx} className={`${styles.cell} ${styles[`a_${state}`]}`} data-testid="ms-cell" data-state={state}>
              <rect data-motion-key={`a-box-${idx}`} data-motion-value={state} x={cx(idx) + 1} y={A_Y} width={CW - 2} height={CH} rx={5} />
              <text data-motion-key={`a-val-${idx}`} data-motion-value={value} x={mid(idx)} y={A_Y + CH / 2 + 4.5} textAnchor="middle">{value}</text>
              <text className={styles.index} x={mid(idx)} y={A_Y + CH + 14} textAnchor="middle">{idx}</text>
            </g>
          );
        })}

        {buf.map((value, idx) => {
          const state = wrote === idx ? 'wrote' : value === null ? 'empty' : 'written';
          return (
            <g key={idx} className={`${styles.cell} ${styles[`b_${state}`]}`} data-testid="ms-buf" data-state={state}>
              <rect data-motion-key={`buf-box-${idx}`} data-motion-value={state} x={cx(idx) + 1} y={BUF_Y} width={CW - 2} height={CH} rx={5} />
              <text data-motion-key={`buf-val-${idx}`} data-motion-value={value ?? ''} x={mid(idx)} y={BUF_Y + CH / 2 + 4.5} textAnchor="middle">{value ?? ''}</text>
            </g>
          );
        })}

        {m !== null && l !== null && r !== null && (
          <g className={styles.split} data-testid="split" data-motion-key="split">
            <line x1={cx(m)} x2={cx(m)} y1={A_Y - 4} y2={BUF_Y + CH + 4} />
            <text x={cx(m)} y={A_Y + CH + 28} textAnchor="middle">m = {m}</text>
          </g>
        )}

        {pointer('i', i, styles.pi, false, i !== null && i === j ? -8 : 0)}
        {pointer('j', j, styles.pj, false, i !== null && i === j ? 8 : 0)}
        {pointer('k', k, styles.pk, true)}

        {runs.map(([rl, rr]) => (
          <rect key={`${rl}-${rr}`} className={styles.run} data-motion-key={`run-${rl}-${rr}`} x={cx(rl) + 2} y={RUNS_Y} width={(rr - rl) * CW - 4} height={8} rx={2} data-testid="ms-run" />
        ))}

        {stack.map(([sl, sr], depth) => (
          <g key={depth} className={depth === stack.length - 1 ? styles.callTop : styles.call} data-testid="ms-call" data-state={depth === stack.length - 1 ? 'top' : 'open'}>
            <rect data-motion-key={`call-${sl}-${sr}`} data-motion-value={depth === stack.length - 1 ? 'top' : 'open'} x={cx(sl) + 2} y={STACK_Y + depth * ROW} width={(sr - sl) * CW - 4} height={8} rx={2} />
          </g>
        ))}
      </FitSvg>
    </div>
  );
}
