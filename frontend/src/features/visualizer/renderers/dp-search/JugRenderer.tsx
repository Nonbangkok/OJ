import type { CSSProperties } from 'react';
import { useCanvasSize, vizFont } from '../../motion';
import { fillVars, roleSize, useWrapFill } from './fill';
import styles from './JugRenderer.module.css';

/** unseen = never reached, queued = reached and waiting in the queue, done = popped, current = being expanded, found = the goal. */
export type JugCellState = 'unseen' | 'queued' | 'done' | 'current' | 'found';

export interface JugCandidate {
  /** The move, e.g. "fill A" or "pour A to B". */
  move: string;
  a: number;
  b: number;
  /** new = first time seen (dist set, pushed); seen = already has a dist, skipped. */
  status: 'new' | 'seen';
}

export interface JugView {
  A: number;
  B: number;
  D: number;
  /** dist[a][b], null while -1. */
  dist: (number | null)[][];
  state: JugCellState[][];
  /** The six moves of the state being expanded; null outside an expansion. */
  candidates: JugCandidate[] | null;
  /** Front first. */
  queue: [number, number][];
  /** layers[d] = the states found at distance d, in discovery order. */
  layers: [number, number][][];
  note: string | null;
  /**
   * View only: the most queue chips and layer rows any step of the trace shows. Every step keeps their room (and the
   * room of the note and the six moves), so the drawing never changes size, and never re-centres, from step to step.
   */
  reserve?: { queue: number; layers: number };
}

const BLANK = '\u00a0';
const PLACEHOLDER_MOVES: JugCandidate[] = ['fill A', 'fill B', 'empty A', 'empty B', 'pour A to B', 'pour B to A'].map((move) => ({ move, a: 0, b: 0, status: 'seen' }));
const hiddenStyle = { visibility: 'hidden' } as const;

const pair = ([a, b]: readonly [number, number]) => `(${a},${b})`;

/**
 * Geometry at scale 1 (CSS px), matching JugRenderer.module.css, which sets the line height these assume. `f` scales
 * boxes (`--viz-fit`), `t` scales text (`--viz-fit-text`, kept at 11px or more).
 *
 * Text roles (motion/text.ts): a state's distance is a 16px value (half its cell), the queue's and the layer
 * table's states 12px values; the axes, headers, moves and the queue's name are 12px labels; the step line, the legend
 * and "empty" are notes (13px at every size).
 */
const LINE = 1.3;
const CELL_BASE = 16;
const TEXT_BASE = 12;
const CELL_FONT = vizFont(CELL_BASE);
const VALUE_FONT = vizFont(TEXT_BASE);
const LABEL_FONT = vizFont(TEXT_BASE);
/** The text scale at box scale `f`, as useWrapFill clamps it for these bases. */
const textAt = (f: number) => Math.min(26 / CELL_BASE, Math.max(11 / TEXT_BASE, f));
const CHAR = 0.58;
const LEGEND_CHARS = 75;
const QUEUE_LABEL_CHARS = 19;
const MIN_COLUMN_PX = 240;

export interface JugDims {
  A: number;
  B: number;
  /** Queue chips and layer rows to make room for. */
  queue: number;
  layers: number;
}

/** Lines a row of `items` boxes (each `w` wide, `gap` apart) wraps to in `width`. */
function wrappedLines(first: number, items: number, w: number, gap: number, width: number): number {
  let lines = 1;
  let x = first;
  for (let i = 0; i < items; i += 1) {
    if (x > 0 && x + gap + w > width) {
      lines += 1;
      x = w;
    } else x += (x > 0 ? gap : 0) + w;
  }
  return lines;
}

/** The drawing's height in a canvas `width` wide at box scale `f` (text at `t`), laid out in one column or two (`side`); Infinity when it cannot fit that width. */
export function jugHeightAt(d: JugDims, f: number, t: number, width: number, side: boolean): number {
  const padX = 16 * f;
  const padY = 28 * f;
  const label = roleSize.label(TEXT_BASE, t);
  const value = roleSize.value(TEXT_BASE, t);
  const note = roleSize.note();
  const axisW = 5 * label * CHAR + 8 * f + 2;
  const gridW = 2 + axisW + (d.B + 1) * (36 * f + 2);
  const gridH = 2 + label * LINE + 2 + (d.A + 1) * (32 * f + 2);
  const inner = width - 2 * padX;
  const mainW = side ? Math.max(gridW, MIN_COLUMN_PX * f) : inner;
  const workW = side ? inner - mainW - 24 * f : inner;
  if (gridW > mainW || workW < MIN_COLUMN_PX * f) return Infinity;
  const noteH = note * LINE + 8 * f;
  const legend = Math.ceil((LEGEND_CHARS * note * CHAR) / mainW) * note * LINE + 20 * f;
  const cols = Math.max(1, Math.floor((workW + 8 * f) / (168 * f + 8 * f)));
  const moveRows = Math.ceil(6 / cols);
  const moves = moveRows * (label * LINE + 4 * f + 4) + (moveRows - 1) * 4 * f + 12 * f;
  const chipW = 5 * value * CHAR + 12 * f + 4;
  const queueLines = wrappedLines(QUEUE_LABEL_CHARS * label * CHAR + 4 * f, Math.max(1, d.queue), chipW, 4 * f, workW);
  const queueH = queueLines * (Math.max(label, value, note) * LINE + 4) + (queueLines - 1) * 4 * f + 12 * f;
  const layersH = (d.layers + 1) * (Math.max(label, value) * LINE + 4 * f + 1);
  const main = noteH + gridH + legend;
  const work = moves + queueH + layersH;
  return padY + (side ? Math.max(main, work) : main + work);
}

/** The BFS over (a, b): a grid of every state with its distance, the queue, the six moves being tried, and the layer table. */
export default function JugRenderer({ view }: { view: JugView }) {
  const { A, B, D, dist, state, candidates, queue, layers, note, reserve } = view;
  const canvas = useCanvasSize();
  const reservedLayers = Math.max(layers.length, reserve?.layers ?? 0);
  const spareChips = Math.max(0, (reserve?.queue ?? 0) - Math.max(1, queue.length));
  const dims: JugDims = { A, B, queue: Math.max(queue.length, reserve?.queue ?? 0), layers: reservedLayers };
  const bounds = { smallestPx: TEXT_BASE, largestPx: CELL_BASE, minFit: 0.7 };
  // One column, or on a wide canvas the grid beside the moves, queue and layers, whichever gives the larger scale.
  const stacked = useWrapFill((f, width) => jugHeightAt(dims, f, textAt(f), width, false), bounds);
  const beside = useWrapFill((f, width) => jugHeightAt(dims, f, textAt(f), width, true), bounds);
  const side = !canvas.phone && canvas.width > 0 && beside.fit > stacked.fit && Number.isFinite(jugHeightAt(dims, beside.fit, beside.text, canvas.width, true));
  const scales = side ? beside : stacked;
  return (
    <div className={styles.root} data-layout={side ? 'side' : 'stacked'} style={fillVars(scales) as CSSProperties}>
      <div className={styles.main}>
      {note !== null ? (
        <p className={styles.note} data-testid="jug-note" data-viz-text="note">
          {note}
        </p>
      ) : (
        reserve && <p className={styles.note} aria-hidden="true" data-viz-text="note">{BLANK}</p>
      )}
      <table className={styles.grid} aria-label={`Grid of every state (a, b) of jugs ${A} and ${B}, with its BFS distance`}>
        <thead>
          <tr>
            <th className={styles.corner} scope="col" data-viz-text="label" style={LABEL_FONT}>a \ b</th>
            {Array.from({ length: B + 1 }, (_, b) => (
              <th key={b} scope="col" className={styles.axis} data-viz-text="label" style={LABEL_FONT}>{b}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: A + 1 }, (_, a) => (
            <tr key={a}>
              <th scope="row" className={styles.axis} data-viz-text="label" style={LABEL_FONT}>{a}</th>
              {Array.from({ length: B + 1 }, (_, b) => (
                <td
                  key={b}
                  className={[styles.cell, styles[`state_${state[a][b]}`], a === D || b === D ? styles.goal : ''].filter(Boolean).join(' ')}
                  data-testid="jug-cell"
                  data-state={state[a][b]}
                  data-goal={a === D || b === D ? 'true' : 'false'}
                  data-a={a}
                  data-b={b}
                  data-motion-key={`state-${a}-${b}`}
                  data-motion-value={`${state[a][b]}:${dist[a][b] ?? ''}`}
                  data-viz-text="value"
                  style={CELL_FONT}
                >
                  {dist[a][b] ?? ''}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className={styles.legend} data-viz-text="note">number = dist, corner mark = goal (a = {D} or b = {D}), dashed = waiting in the queue</p>
      </div>
      <div className={styles.work}>

      {candidates !== null ? (
        <ul className={styles.moves} aria-label="The six moves from the current state" data-testid="jug-moves">
          {candidates.map((c) => (
            <li key={c.move} className={styles.move} data-state={c.status} data-testid="jug-move" data-viz-text="label" style={LABEL_FONT}>
              <span className={styles.moveName}>{c.move}</span>
              <span className={styles.moveTo}>{pair([c.a, c.b])}</span>
              <span className={styles.moveTag}>{c.status === 'new' ? 'new' : 'seen'}</span>
            </li>
          ))}
        </ul>
      ) : (
        reserve && (
          <ul className={styles.moves} aria-hidden="true" style={hiddenStyle}>
            {PLACEHOLDER_MOVES.map((c) => (
              <li key={c.move} className={styles.move} data-viz-text="label" style={LABEL_FONT}>
                <span className={styles.moveName}>{c.move}</span>
                <span className={styles.moveTo}>{pair([c.a, c.b])}</span>
                <span className={styles.moveTag}>seen</span>
              </li>
            ))}
          </ul>
        )
      )}

      <div className={styles.queueRow} data-testid="jug-queue">
        <span className={styles.queueLabel} data-viz-text="label" style={LABEL_FONT}>queue (front first)</span>
        {/* A state enters the queue at most once (dist is set on the push), so (a, b) alone keys a chip: no index, which would change when the front pops. */}
        {queue.length === 0 ? (
          <span className={styles.empty} data-viz-text="note">empty</span>
        ) : (
          queue.map(([a, b]) => (
            <span key={`${a},${b}`} className={styles.chip} data-motion-key={`queue-${a}-${b}`} data-viz-text="value" style={VALUE_FONT}>{pair([a, b])}</span>
          ))
        )}
        {/* Invisible chips up to the longest queue of the trace: the row wraps to as many lines on every step. */}
        {Array.from({ length: spareChips }, (_, i) => (
          <span key={`spare-${i}`} className={styles.chip} aria-hidden="true" data-viz-text="value" style={{ ...VALUE_FONT, ...hiddenStyle }}>(0,0)</span>
        ))}
      </div>

      <table className={styles.layers} aria-label="States found at each BFS layer" data-testid="jug-layers">
        <thead>
          <tr>
            <th scope="col" className={styles.layerHead} data-viz-text="label" style={LABEL_FONT}>dist</th>
            <th scope="col" className={styles.layerHeadWide} data-viz-text="label" style={LABEL_FONT}>states found at this layer</th>
          </tr>
        </thead>
        <tbody>
          {layers.map((layer, d) => (
            <tr key={d}>
              <th scope="row" className={styles.layerNo} data-viz-text="label" style={LABEL_FONT}>{d}</th>
              <td className={styles.layerStates} data-viz-text="value" style={VALUE_FONT}>{layer.map(pair).join(' ')}</td>
            </tr>
          ))}
          {Array.from({ length: reservedLayers - layers.length }, (_, i) => (
            <tr key={`spare-${i}`} className={styles.spare} aria-hidden="true" style={hiddenStyle}>
              <th scope="row" className={styles.layerNo} data-viz-text="label" style={LABEL_FONT}>{layers.length + i}</th>
              <td className={styles.layerStates} data-viz-text="value" style={VALUE_FONT}>{BLANK}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </div>
  );
}
