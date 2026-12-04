import styles from './ContainerRenderer.module.css';

export type CellState = 'idle' | 'new' | 'changed' | 'removed';

export interface ContainerCell {
  /** The key (map), the value (set) or the element (priority_queue). */
  label: string;
  /** Under the label: a map's count, say "x2". */
  sub: string | null;
  state: CellState;
}

export interface ContainerView {
  kind: 'map' | 'set' | 'priority_queue';
  /** The declaration the cells stand for, e.g. "map<long long, int> cnt". */
  title: string;
  /** Contents in the order the container keeps them: sorted keys, or pop order for a priority_queue. */
  cells: ContainerCell[];
  /** Tag over the first cell: begin() for a set or map, top() for a priority_queue. */
  firstTag: string;
  /** An iterator under a cell; index === cells.length means end(). */
  pointer: { name: string; index: number } | null;
  /** The input values still to be read: `current` is the one this step reads, earlier ones are done. */
  stream: { label: string; items: string[]; current: number | null; done: number } | null;
  /** What the program has printed so far, one entry per line. */
  output: string[];
}

export default function ContainerRenderer({ view }: { view: ContainerView }) {
  const { cells, pointer, stream, output } = view;
  const ghost = pointer !== null && pointer.index >= cells.length;
  const slots = ghost ? cells.length + 1 : cells.length;
  // The tag belongs to the first element still in the container, never to a removed ghost.
  const firstLive = cells.findIndex((c) => c.state !== 'removed');

  return (
    <div className={styles.root} role="img" aria-label={`${view.title} holding ${cells.length} ${cells.length === 1 ? 'element' : 'elements'}`}>
      <div className={styles.title}>{view.title}</div>
      {view.kind === 'priority_queue' && (
        <div className={styles.caveat} data-testid="container-caveat">
          sorted view (pop order), not the heap&apos;s internal array
        </div>
      )}
      {stream && (
        <div className={styles.streamRow}>
          <span className={styles.rowLabel}>{stream.label}</span>
          {stream.items.map((item, k) => {
            const state = stream.current === k ? 'current' : k < stream.done ? 'done' : 'pending';
            return (
              <span key={k} className={`${styles.streamItem} ${styles[`stream_${state}`]}`} data-testid="container-stream" data-state={state}>
                {item}
              </span>
            );
          })}
        </div>
      )}
      <div className={styles.cells}>
        {cells.length === 0 && !ghost && (
          <div className={styles.empty} data-testid="container-empty">
            empty
          </div>
        )}
        {Array.from({ length: slots }, (_, i) => {
          const isGhost = i === cells.length;
          const cell = isGhost ? null : cells[i];
          return (
            <div key={i} className={styles.slot}>
              <div className={styles.tag}>{i === firstLive && !isGhost ? view.firstTag : ''}</div>
              {cell ? (
                <div className={`${styles.cell} ${styles[`cell_${cell.state}`]}`} data-testid="container-cell" data-state={cell.state}>
                  <span className={styles.cellLabel}>{cell.label}</span>
                  {cell.sub !== null && <span className={styles.cellSub}>{cell.sub}</span>}
                </div>
              ) : (
                <div className={`${styles.cell} ${styles.cell_end}`} data-testid="container-end" data-state="end">
                  <span className={styles.cellLabel}>end()</span>
                </div>
              )}
              <div className={styles.pointers}>
                {pointer !== null && pointer.index === i && (
                  <span className={styles.pointer} data-testid="container-pointer">
                    {pointer.name}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <div className={styles.outputRow}>
        <span className={styles.rowLabel}>output</span>
        <span className={styles.output} data-testid="container-output">
          {output.length === 0 ? '-' : output.join(' | ')}
        </span>
      </div>
    </div>
  );
}
