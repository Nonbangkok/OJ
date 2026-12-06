import { FitSvg, textScaleBounds, vizFont } from '../../motion';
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

/** The cells' numbers are values (half a cell's height); row names, indexes, pointers and m are labels. */
const VALUE = 15;
const LABEL = 12;
const VALUE_STYLE = vizFont(VALUE);
const LABEL_STYLE = vizFont(LABEL);
/** The row-name column: "calls" at the label's base size. */
const LM = 46;
const CW = 32;
const CH = 30;
const PAD = 8;
// The fit keeps the labels at 11px or more and the values at 26px or less. The root's padding (16 x 24 px) does not scale.
const FIT = { ...textScaleBounds(LABEL, VALUE), insetX: 16, insetY: 24 };
const POINTER_Y = 14;
const A_Y = 28;
const BUF_Y = A_Y + CH + 36;
const RUNS_Y = BUF_Y + CH + 42;
const STACK_Y = RUNS_Y + 20;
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
        <text data-viz-text="label" style={LABEL_STYLE} x={x} y={below ? y + 20 : POINTER_Y} textAnchor="middle">{name}</text>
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
      >
        <text className={styles.rowName} data-viz-text="label" style={LABEL_STYLE} x={LM - 6} y={A_Y + CH / 2} textAnchor="end" dominantBaseline="central">a</text>
        <text className={styles.rowName} data-viz-text="label" style={LABEL_STYLE} x={LM - 6} y={BUF_Y + CH / 2} textAnchor="end" dominantBaseline="central">buf</text>
        <text className={styles.rowName} data-viz-text="label" style={LABEL_STYLE} x={LM - 6} y={RUNS_Y + 4} textAnchor="end" dominantBaseline="central">runs</text>
        <text className={styles.rowName} data-viz-text="label" style={LABEL_STYLE} x={LM - 6} y={STACK_Y + 4} textAnchor="end" dominantBaseline="central">calls</text>

        {a.map((value, idx) => {
          const state = read === idx ? 'read' : inRange(idx) ? 'range' : 'out';
          return (
            <g key={idx} className={`${styles.cell} ${styles[`a_${state}`]}`} data-testid="ms-cell" data-state={state}>
              <rect data-motion-key={`a-box-${idx}`} data-motion-value={state} x={cx(idx) + 1} y={A_Y} width={CW - 2} height={CH} rx={5} />
              <text data-viz-text="value" style={VALUE_STYLE} data-motion-key={`a-val-${idx}`} data-motion-value={value} x={mid(idx)} y={A_Y + CH / 2} textAnchor="middle" dominantBaseline="central">{value}</text>
              <text className={styles.index} data-viz-text="label" style={LABEL_STYLE} x={mid(idx)} y={A_Y + CH + 13} textAnchor="middle">{idx}</text>
            </g>
          );
        })}

        {buf.map((value, idx) => {
          const state = wrote === idx ? 'wrote' : value === null ? 'empty' : 'written';
          return (
            <g key={idx} className={`${styles.cell} ${styles[`b_${state}`]}`} data-testid="ms-buf" data-state={state}>
              <rect data-motion-key={`buf-box-${idx}`} data-motion-value={state} x={cx(idx) + 1} y={BUF_Y} width={CW - 2} height={CH} rx={5} />
              <text data-viz-text="value" style={VALUE_STYLE} data-motion-key={`buf-val-${idx}`} data-motion-value={value ?? ''} x={mid(idx)} y={BUF_Y + CH / 2} textAnchor="middle" dominantBaseline="central">{value ?? ''}</text>
            </g>
          );
        })}

        {m !== null && l !== null && r !== null && (
          <g className={styles.split} data-testid="split" data-motion-key="split">
            <line x1={cx(m)} x2={cx(m)} y1={A_Y - 4} y2={BUF_Y + CH + 4} />
            <text data-viz-text="label" style={LABEL_STYLE} x={cx(m)} y={A_Y + CH + 27} textAnchor="middle">m = {m}</text>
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
