import type { CSSProperties } from 'react';
import { fillVars, useFill } from './fill';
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
}

const pair = ([a, b]: readonly [number, number]) => `(${a},${b})`;

/** Size at scale 1 (CSS px), matching JugRenderer.module.css; the layers table and the moves list are given room for their usual size so the scale holds for the whole trace. */
const CELL_PX = 38;
const ROW_PX = 34;
const AXIS_PX = 28;
const PAD_PX = 28;
const FIXED_PX = 22 + 22 + 36 + 72 + 36 + 24;

/** The BFS over (a, b): a grid of every state with its distance, the queue, the six moves being tried, and the layer table. */
export default function JugRenderer({ view }: { view: JugView }) {
  const { A, B, D, dist, state, candidates, queue, layers, note } = view;
  const scales = useFill(
    {
      width: Math.max(AXIS_PX + (B + 1) * CELL_PX + 2, 300) + PAD_PX,
      height: FIXED_PX + (A + 1) * ROW_PX + Math.min(Math.max(A + B, 4), 7) * 22 + PAD_PX,
    },
    { smallestPx: 12, largestPx: 13, minFit: 0.7 },
  );
  return (
    <div className={styles.root} style={fillVars(scales) as CSSProperties}>
      {note !== null && (
        <p className={styles.note} data-testid="jug-note">
          {note}
        </p>
      )}
      <table className={styles.grid} aria-label={`Grid of every state (a, b) of jugs ${A} and ${B}, with its BFS distance`}>
        <thead>
          <tr>
            <th className={styles.corner} scope="col">a \ b</th>
            {Array.from({ length: B + 1 }, (_, b) => (
              <th key={b} scope="col" className={styles.axis}>{b}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: A + 1 }, (_, a) => (
            <tr key={a}>
              <th scope="row" className={styles.axis}>{a}</th>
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
                >
                  {dist[a][b] ?? ''}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className={styles.legend}>number = dist, corner mark = goal (a = {D} or b = {D}), dashed = waiting in the queue</p>

      {candidates !== null && (
        <ul className={styles.moves} aria-label="The six moves from the current state" data-testid="jug-moves">
          {candidates.map((c) => (
            <li key={c.move} className={styles.move} data-state={c.status} data-testid="jug-move">
              <span className={styles.moveName}>{c.move}</span>
              <span className={styles.moveTo}>{pair([c.a, c.b])}</span>
              <span className={styles.moveTag}>{c.status === 'new' ? 'new' : 'seen'}</span>
            </li>
          ))}
        </ul>
      )}

      <div className={styles.queueRow} data-testid="jug-queue">
        <span className={styles.queueLabel}>queue (front first)</span>
        {/* A state enters the queue at most once (dist is set on the push), so (a, b) alone keys a chip: no index, which would change when the front pops. */}
        {queue.length === 0 ? (
          <span className={styles.empty}>empty</span>
        ) : (
          queue.map(([a, b]) => (
            <span key={`${a},${b}`} className={styles.chip} data-motion-key={`queue-${a}-${b}`}>{pair([a, b])}</span>
          ))
        )}
      </div>

      <table className={styles.layers} aria-label="States found at each BFS layer" data-testid="jug-layers">
        <thead>
          <tr>
            <th scope="col" className={styles.layerHead}>dist</th>
            <th scope="col" className={styles.layerHeadWide}>states found at this layer</th>
          </tr>
        </thead>
        <tbody>
          {layers.map((layer, d) => (
            <tr key={d}>
              <th scope="row" className={styles.layerNo}>{d}</th>
              <td className={styles.layerStates}>{layer.map(pair).join(' ')}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
