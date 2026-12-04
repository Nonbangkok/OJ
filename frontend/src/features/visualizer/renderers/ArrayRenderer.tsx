import styles from './ArrayRenderer.module.css';

export interface ArrayView {
  values: number[];
  pointers: { name: string; index: number }[];
  /** Half-open [lo, hi) still undecided; null when no range applies. */
  range: [number, number] | null;
  highlight: number[];
  result: number | null;
}

export default function ArrayRenderer({ view }: { view: ArrayView }) {
  const { values, pointers, range, highlight, result } = view;
  const n = values.length;
  const hasGhost = pointers.some((p) => p.index >= n) || result === n;
  const slots = hasGhost ? n + 1 : n;

  return (
    <div className={styles.root} role="img" aria-label={`Array of ${n} values`}>
      <div className={styles.row}>
        {Array.from({ length: slots }, (_, i) => {
          const ghost = i === n;
          const here = pointers.filter((p) => p.index === i);
          const inRange = range !== null && i >= range[0] && i < range[1];
          const cls = [
            styles.cell,
            ghost ? styles.ghost : '',
            !ghost && range !== null && !inRange ? styles.out : '',
            !ghost && highlight.includes(i) ? styles.highlight : '',
            result === i ? styles.result : '',
          ]
            .filter(Boolean)
            .join(' ');
          return (
            <div key={i} className={styles.slot} data-index={i}>
              <div className={cls} data-testid={ghost ? 'array-ghost' : 'array-cell'}>
                {ghost ? '' : values[i]}
              </div>
              <div className={styles.index}>{i}</div>
              <div className={styles.pointers}>
                {here.map((p) => (
                  <span key={p.name} className={`${styles.pointer} ${styles[`p_${p.name}`] ?? ''}`} data-testid={`pointer-${p.name}`}>
                    {p.name}
                  </span>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      {result === -1 && (
        <div className={styles.notFound} data-testid="not-found">
          not found
        </div>
      )}
    </div>
  );
}
