import type { ReactElement } from 'react';
import { FitSvg, textScaleBounds, useCanvasSize, fitScale, vizFont, type FitOptions } from '../../motion';
import { NOTE_ROW_PX, READOUT_ROW_PX, monoWidth, readoutRow } from './textUnits';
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

/** The ring's ids are values in their circles; the edge sums, the table's headers and the readout are labels. */
const VALUE = 14;
const LABEL = 13;
const VALUE_STYLE = vizFont(VALUE);
const LABEL_STYLE = vizFont(LABEL);
const NODE_R = 15;
/** The sums sit this far outside the ring, on the bisector of their edge. */
const SUM_OUT = 24;
const PAD = 8;
/** Between the ring and the table, side by side or stacked. */
const GAP = 16;
/** The table: its header row, the row-header column (one digit), and "pos" left of the corner. */
const HDR_H = 22;
const RH_W = 16;
const POS_W = monoWidth(3, LABEL) + 6;
const CELL_MAX = 36;
/**
 * The fit keeps the labels at 11px or more and the ids at 26px or less. Canvas px that do not scale: the root's
 * padding (16 x 24 px), the readout row above the drawing and the legend row below it.
 */
const FIT: FitOptions = { ...textScaleBounds(LABEL, VALUE), insetX: 16, insetY: 24 + READOUT_ROW_PX + NOTE_ROW_PX };

const ringRadius = (n: number): number => Math.max(46, Math.ceil((n * 52) / (2 * Math.PI)));
/** The ring's square, its sums included. */
const ringBox = (n: number): number => 2 * (ringRadius(n) + SUM_OUT + 10);
/** A table cell: as large as the ring's height allows, at most CELL_MAX. */
const cellSize = (n: number): number => Math.min(CELL_MAX, Math.floor((ringBox(n) - HDR_H) / Math.max(1, n - 1)));
const tableSize = (n: number): { w: number; h: number } => ({ w: POS_W + RH_W + (n - 1) * cellSize(n), h: HDR_H + (n - 1) * cellSize(n) });

/** The drawing with the table beside the ring (a wide canvas) or under it (a tall one). */
export const backtrackSize = (n: number, stacked: boolean): { W: number; H: number } => {
  const ring = ringBox(n);
  const table = tableSize(n);
  return stacked
    ? { W: 2 * PAD + Math.max(ring, table.w), H: 2 * PAD + ring + GAP + table.h }
    : { W: 2 * PAD + ring + GAP + table.w, H: 2 * PAD + Math.max(ring, table.h) };
};

const LEGEND: [CandidateState, string][] = [['trying', 'trying'], ['chosen', 'placed'], ['pruned', 'pruned'], ['used', 'used'], ['done', 'undone']];

/** A candidate's mark, `g` units from its centre to its edge. */
function glyph(state: CandidateState, cx: number, cy: number, g: number) {
  switch (state) {
    case 'chosen':
      return <circle className={styles.gChosen} cx={cx} cy={cy} r={g} />;
    case 'done':
      return <circle className={styles.gDone} cx={cx} cy={cy} r={g * 0.85} />;
    case 'pruned':
      return (
        <g className={styles.gPruned}>
          <line x1={cx - g * 0.85} y1={cy - g * 0.85} x2={cx + g * 0.85} y2={cy + g * 0.85} />
          <line x1={cx - g * 0.85} y1={cy + g * 0.85} x2={cx + g * 0.85} y2={cy - g * 0.85} />
        </g>
      );
    case 'used':
      return <line className={styles.gUsed} x1={cx - g * 0.85} y1={cy} x2={cx + g * 0.85} y2={cy} />;
    case 'trying':
      return <rect className={styles.gTrying} x={cx - g} y={cy - g} width={2 * g} height={2 * g} rx={2} />;
    default:
      return null;
  }
}

export default function BacktrackRenderer({ view }: { view: BacktrackView }) {
  const { n, ring, trying, closing, cols, ways } = view;
  // The table goes under the ring when that gives the larger drawing: the layout depends on n and the canvas only.
  const canvas = useCanvasSize();
  const side = backtrackSize(n, false);
  const under = backtrackSize(n, true);
  const fitSide = fitScale({ width: side.W, height: side.H }, canvas, FIT);
  const fitUnder = fitScale({ width: under.W, height: under.H }, canvas, FIT);
  const stacked = fitUnder > fitSide;
  const { W, H } = stacked ? under : side;
  const fit = stacked ? fitUnder : fitSide;

  const R = ringRadius(n);
  const rb = ringBox(n);
  const table = tableSize(n);
  const ringX = stacked ? (W - rb) / 2 : PAD;
  const ringY = stacked ? PAD : PAD + (H - 2 * PAD - rb) / 2;
  const cxRing = ringX + rb / 2;
  const cyRing = ringY + rb / 2;
  const tableX = stacked ? (W - table.w) / 2 : PAD + rb + GAP;
  const tableY = stacked ? PAD + rb + GAP : PAD + (H - 2 * PAD - table.h) / 2;
  const cell = cellSize(n);
  const g = cell * 0.22;
  // The grid's left edge: past "pos" and the row headers.
  const gridX = tableX + POS_W + RH_W;
  const gridY = tableY + HDR_H;

  const slot = (p: number): { x: number; y: number } => {
    const a = -Math.PI / 2 + (2 * Math.PI * p) / n;
    return { x: cxRing + R * Math.cos(a), y: cyRing + R * Math.sin(a) };
  };
  const edge = (from: number, to: number, sum: number, cls: string, key: string, testId: string) => {
    const a = slot(from);
    const b = slot(to);
    // The sum sits outside the ring, on the bisector between the two slots (from is always the earlier neighbour).
    const mid = -Math.PI / 2 + (2 * Math.PI * (from + 0.5)) / n;
    const lx = cxRing + (R + SUM_OUT) * Math.cos(mid);
    const ly = cyRing + (R + SUM_OUT) * Math.sin(mid);
    return (
      <g key={key} className={`${styles.edge} ${cls}`} data-testid={testId}>
        <line data-motion-key={`edge-${key}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
        <text data-viz-text="label" style={LABEL_STYLE} data-motion-key={`edge-sum-${key}`} data-motion-value={sum} x={lx} y={ly} textAnchor="middle" dominantBaseline="central">{sum}</text>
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

  const values = Array.from({ length: n - 1 }, (_, i) => i + 2);

  return (
    <div className={styles.root}>
      <div className={styles.readouts} style={readoutRow(W, fit)}>
        <span className={styles.ways} data-viz-text="label" style={LABEL_STYLE} data-testid="ways">ways = {ways}</span>
      </div>
      <FitSvg
        className={styles.svg}
        viewWidth={W}
        viewHeight={H}
        fit={{ min: fit, max: fit }}
        role="img"
        aria-label={`Prime ring search for n = ${n}`}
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
              <text data-viz-text="value" style={VALUE_STYLE} data-motion-key={`node-val-${p}`} data-motion-value={v ?? (isTry ? trying.v : '')} x={x} y={y} textAnchor="middle" dominantBaseline="central">{v ?? (isTry ? trying.v : '')}</text>
            </g>
          );
        })}

        <text className={styles.hdr} data-viz-text="label" style={LABEL_STYLE} x={gridX - RH_W - 4} y={tableY + HDR_H / 2} textAnchor="end" dominantBaseline="central">pos</text>
        <text className={styles.hdr} data-viz-text="label" style={LABEL_STYLE} x={gridX - RH_W / 2} y={tableY + HDR_H / 2} textAnchor="middle" dominantBaseline="central">v</text>
        {Array.from({ length: n - 1 }, (_, c) => (
          <text key={c} className={styles.hdr} data-viz-text="label" style={LABEL_STYLE} x={gridX + c * cell + cell / 2} y={tableY + HDR_H / 2} textAnchor="middle" dominantBaseline="central">{c + 1}</text>
        ))}
        {values.map((v, r) => (
          <g key={v}>
            <text className={styles.hdr} data-viz-text="label" style={LABEL_STYLE} x={gridX - RH_W / 2} y={gridY + r * cell + cell / 2} textAnchor="middle" dominantBaseline="central">{v}</text>
            {cols.map((col, c) => {
              const state = col[v - 2];
              const cx = gridX + c * cell + cell / 2;
              const cy = gridY + r * cell + cell / 2;
              return (
                <g key={c} className={`${styles.cand} ${styles[`c_${state}`]}`} data-testid="candidate" data-state={state} data-pos={c + 1} data-v={v}>
                  <rect data-motion-key={`cand-${c + 1}-${v}`} data-motion-value={state} x={cx - cell / 2 + 1.5} y={cy - cell / 2 + 1.5} width={cell - 3} height={cell - 3} rx={3} />
                  {glyph(state, cx, cy, g)}
                </g>
              );
            })}
          </g>
        ))}
      </FitSvg>
      <ul className={styles.legend} aria-label="Legend">
        {LEGEND.map(([state, word]) => (
          <li key={state}>
            <svg className={styles.legendIcon} viewBox="-8 -8 16 16" aria-hidden="true">
              <g className={styles[`c_${state}`]}>{glyph(state, 0, 0, 6)}</g>
            </svg>
            <span data-viz-text="note">{word}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
