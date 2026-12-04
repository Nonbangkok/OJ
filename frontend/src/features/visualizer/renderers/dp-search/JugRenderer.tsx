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

/** The BFS over (a, b): a grid of every state with its distance, the queue, the six moves being tried, and the layer table. */
export default function JugRenderer({ view }: { view: JugView }) {
  const { A, B, D, dist, state, candidates, queue, layers, note } = view;
  return (
    <div className={styles.root}>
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
        {queue.length === 0 ? (
          <span className={styles.empty}>empty</span>
        ) : (
          queue.map(([a, b], i) => (
            <span key={`${a},${b},${i}`} className={styles.chip}>{pair([a, b])}</span>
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
