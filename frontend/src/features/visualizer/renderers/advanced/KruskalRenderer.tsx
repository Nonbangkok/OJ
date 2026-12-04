import GraphRenderer, { type GraphView } from '../GraphRenderer';
import DsuForest, { type DsuForestView } from './DsuForest';
import styles from './KruskalRenderer.module.css';

export type SortedEdgeState = 'pending' | 'current' | 'accepted' | 'rejected';

export interface KruskalView {
  graph: GraphView;
  /** The edges in the order sort(edges) leaves them. */
  sorted: { id: number; u: number; v: number; w: number; state: SortedEdgeState }[];
  forest: DsuForestView;
}

const STATE_WORD: Record<SortedEdgeState, string> = {
  pending: 'waiting',
  current: 'now',
  accepted: 'take',
  rejected: 'skip',
};

/**
 * The graph (GraphRenderer, accepted edges green, the edge being tested purple), the DSU forest and
 * the sorted edge list. A skipped edge carries its state in the list: dashed, struck through, "skip".
 */
export default function KruskalRenderer({ view }: { view: KruskalView }) {
  return (
    <div className={styles.root}>
      <div className={styles.graphBox}>
        <GraphRenderer view={view.graph} />
      </div>
      <div className={styles.forestSlot}>
        <DsuForest view={view.forest} />
      </div>
      <ol className={styles.list} aria-label="Edges sorted by weight">
        {view.sorted.map((e) => (
          <li
            key={e.id}
            className={`${styles.chip} ${styles[`chip_${e.state}`]}`}
            data-testid="sorted-edge"
            data-state={e.state}
            data-id={e.id}
          >
            <span className={styles.ends}>{e.u}-{e.v}</span>
            <span className={styles.w}>w {e.w}</span>
            <span className={styles.word}>{STATE_WORD[e.state]}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
