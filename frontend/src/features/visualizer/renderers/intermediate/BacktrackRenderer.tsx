import type { ReactElement } from 'react';
import { FitSvg, textScaleBounds } from '../../motion';
import styles from './BacktrackRenderer.module.css';

/** What one candidate (a value v tried at a ring position) is, in the current pass over that position. */
export type CandidateState = 'idle' | 'trying' | 'chosen' | 'pruned' | 'used' | 'done';

export interface BacktrackView {
  n: number;
  /** ring[0..n-1] as placed so far; null where nothing is placed. */
  ring: (number | null)[];
  /** The candidate whose sum with the previous neighbour is being tested, if any. */
  trying: { pos: number; v: number; sum: number; prime: boolean } | null;
  /** The wrap-around sum ring[n - 1] + ring[0], once the ring is full. */
  closing: { sum: number; prime: boolean } | null;
  /** cols[pos - 1][v - 2]: the state of value v at ring position pos (positions 1..n-1, values 2..n). */
  cols: CandidateState[][];
  ways: number;
}

const W = 440;
const RING_CX = 106;
const RING_CY = 98;
const RING_R = 62;
const NODE_R = 15;
const GRID_X = 220;
const GRID_Y = 40;
const CELL_W = 28;
const CELL_H = 21;
// 15 and 14.5 in a 440-wide drawing stay 11px or more when a phone shrinks the drawing to about 0.77.
const FONT = 15;
const LEGEND_FONT = 14.5;
const LEGEND_Y = 22;
// The fit keeps 14.5 to 15 units between 11 and 28px. The root's padding (16 x 24 px) does not scale.
const FIT = { ...textScaleBounds(LEGEND_FONT, FONT), insetX: 16, insetY: 24 };

export const backtrackSize = (): { W: number; H: number } => ({ W, H: GRID_Y + 7 * CELL_H + 54 });

export default function BacktrackRenderer({ view }: { view: BacktrackView }) {
  const { n, ring, trying, closing, cols, ways } = view;
  const { H } = backtrackSize();
  const slot = (p: number): { x: number; y: number } => {
    const a = -Math.PI / 2 + (2 * Math.PI * p) / n;
    return { x: RING_CX + RING_R * Math.cos(a), y: RING_CY + RING_R * Math.sin(a) };
  };
  const edge = (from: number, to: number, sum: number, cls: string, key: string, testId: string) => {
    const a = slot(from);
    const b = slot(to);
    // The sum sits outside the ring, on the bisector between the two slots (from is always the earlier neighbour).
    const mid = -Math.PI / 2 + (2 * Math.PI * (from + 0.5)) / n;
    const lx = RING_CX + (RING_R + 24) * Math.cos(mid);
    const ly = RING_CY + (RING_R + 24) * Math.sin(mid);
    return (
      <g key={key} className={`${styles.edge} ${cls}`} data-testid={testId}>
        <line data-motion-key={`edge-${key}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
        <text data-motion-key={`edge-sum-${key}`} data-motion-value={sum} x={lx} y={ly + 4.5} textAnchor="middle">{sum}</text>
      </g>
    );
  };

  const placedCount = ring.reduce((count, v) => (v === null ? count : count + 1), 0);
  const edges: ReactElement[] = [];
  for (let p = 1; p < placedCount; p++) {
    edges.push(edge(p - 1, p, (ring[p - 1] as number) + (ring[p] as number), styles.edgeOk, `e${p}`, 'ring-edge'));
  }
  if (trying) {
    edges.push(edge(trying.pos - 1, trying.pos, trying.sum, trying.prime ? styles.edgeTry : styles.edgeBad, 'try', 'ring-try-edge'));
  }
  if (closing) {
    edges.push(edge(n - 1, 0, closing.sum, closing.prime ? styles.edgeOk : styles.edgeBad, 'close', 'ring-close-edge'));
  }

  const glyph = (state: CandidateState, cx: number, cy: number) => {
    switch (state) {
      case 'chosen':
        return <circle className={styles.gChosen} cx={cx} cy={cy} r={6} />;
      case 'done':
        return <circle className={styles.gDone} cx={cx} cy={cy} r={5} />;
      case 'pruned':
        return (
          <g className={styles.gPruned}>
            <line x1={cx - 5} y1={cy - 5} x2={cx + 5} y2={cy + 5} />
            <line x1={cx - 5} y1={cy + 5} x2={cx + 5} y2={cy - 5} />
          </g>
        );
      case 'used':
        return <line className={styles.gUsed} x1={cx - 5} y1={cy} x2={cx + 5} y2={cy} />;
      case 'trying':
        return <rect className={styles.gTrying} x={cx - 6} y={cy - 6} width={12} height={12} rx={2} />;
      default:
        return null;
    }
  };

  const values = Array.from({ length: n - 1 }, (_, i) => i + 2);
  const legend: [CandidateState, string][] = [['trying', 'trying'], ['chosen', 'placed'], ['pruned', 'pruned'], ['used', 'used'], ['done', 'undone']];

  return (
    <div className={styles.root}>
      <FitSvg
        className={styles.svg}
        viewWidth={W}
        viewHeight={H}
        fit={FIT}
        role="img"
        aria-label={`Prime ring search for n = ${n}`}
        fontSize={FONT}
      >
        {edges}
        {Array.from({ length: n }, (_, p) => {
          const { x, y } = slot(p);
          const v = ring[p];
          const isTry = trying !== null && trying.pos === p && v === null;
          const state = v !== null ? 'placed' : isTry ? 'trying' : 'empty';
          return (
            <g key={p} className={`${styles.node} ${styles[`node_${state}`]}`} data-testid="ring-node" data-state={state}>
              <circle data-motion-key={`node-${p}`} data-motion-value={state} cx={x} cy={y} r={NODE_R} />
              <text data-motion-key={`node-val-${p}`} data-motion-value={v ?? (isTry ? trying.v : '')} x={x} y={y + 4.5} textAnchor="middle">{v ?? (isTry ? trying.v : '')}</text>
            </g>
          );
        })}

        <text className={styles.hdr} x={GRID_X - 6} y={GRID_Y - 12} textAnchor="end">pos</text>
        {Array.from({ length: n - 1 }, (_, c) => (
          <text key={c} className={styles.hdr} x={GRID_X + 18 + c * CELL_W + CELL_W / 2} y={GRID_Y - 12} textAnchor="middle">{c + 1}</text>
        ))}
        {values.map((v, r) => (
          <g key={v}>
            <text className={styles.hdr} x={GRID_X + 8} y={GRID_Y + r * CELL_H + CELL_H / 2 + 4.5} textAnchor="middle">{v}</text>
            {cols.map((col, c) => {
              const state = col[v - 2];
              const cx = GRID_X + 18 + c * CELL_W + CELL_W / 2;
              const cy = GRID_Y + r * CELL_H + CELL_H / 2;
              return (
                <g key={c} className={`${styles.cand} ${styles[`c_${state}`]}`} data-testid="candidate" data-state={state} data-pos={c + 1} data-v={v}>
                  <rect data-motion-key={`cand-${c + 1}-${v}`} data-motion-value={state} x={cx - CELL_W / 2 + 1} y={cy - CELL_H / 2 + 1} width={CELL_W - 2} height={CELL_H - 2} rx={3} />
                  {glyph(state, cx, cy)}
                </g>
              );
            })}
          </g>
        ))}
        <text className={styles.hdr} x={GRID_X + 8} y={GRID_Y - 12} textAnchor="middle">v</text>

        <text className={styles.ways} x={12} y={H - 10} data-testid="ways">ways = {ways}</text>
        {legend.map(([state, label], i) => (
          <g key={state} className={styles.legend} fontSize={LEGEND_FONT} transform={`translate(${GRID_X - 40 + i * 56}, ${H - LEGEND_Y})`}>
            <g className={styles[`c_${state}`]}>{glyph(state, 6, 0)}</g>
            <text x={6} y={14} textAnchor="middle">{label}</text>
          </g>
        ))}
      </FitSvg>
    </div>
  );
}
