import styles from './MatrixPowerRenderer.module.css';

export type MatrixRole = 'idle' | 'read' | 'written';

export interface MatrixPowerView {
  mod: number;
  /** n in binary, most significant bit first ("0" when n is 0). */
  bits: string;
  /** How many low bits `e >>= 1` has dropped so far. */
  shifted: number;
  /** e as the code holds it, in decimal. */
  e: string;
  /** Matrices (and the column vector v) drawn left to right, named as the C++ names them. */
  matrices: { name: string; rows: number[][]; role: MatrixRole }[];
}

const ROLE_WORD: Record<MatrixRole, string> = { idle: '', read: 'read', written: 'written' };

/**
 * The exponent's bits (the rightmost undropped one is the one `e & 1` looks at) and the matrices the code
 * holds. A matrix being assigned has a thick solid frame, one being read a dashed one, so colour is never alone.
 */
export default function MatrixPowerRenderer({ view }: { view: MatrixPowerView }) {
  const { bits, shifted, matrices } = view;
  const last = bits.length - 1;
  const bitState = (i: number): 'done' | 'current' | 'pending' => {
    const fromRight = last - i;
    if (fromRight < shifted) return 'done';
    return fromRight === shifted && BigInt(view.e) > 0n ? 'current' : 'pending';
  };
  return (
    <div className={styles.root}>
      <div className={styles.exponent}>
        <div className={styles.eLine}>
          <span className={styles.name}>e</span>
          <span className={styles.eValue} data-testid="matrix-e">{view.e}</span>
          <span className={styles.mod}>mod {view.mod}</span>
        </div>
        <ol className={styles.bits} aria-label={`Bits of n, most significant first (${bits})`}>
          {bits.split('').map((b, i) => (
            <li key={i} className={`${styles.bit} ${styles[`bit_${bitState(i)}`]}`} data-testid="matrix-bit" data-state={bitState(i)}>
              {b}
            </li>
          ))}
        </ol>
      </div>
      <div className={styles.matrices}>
        {matrices.map((m) => (
          <figure key={m.name} className={`${styles.block} ${styles[`block_${m.role}`]}`} data-testid="matrix-block" data-name={m.name} data-role={m.role}>
            <figcaption className={styles.caption}>
              <span className={styles.name}>{m.name}</span>
              {m.role !== 'idle' && <span className={styles.role}>{ROLE_WORD[m.role]}</span>}
            </figcaption>
            <table className={styles.table} aria-label={`Matrix ${m.name}`}>
              <tbody>
                {m.rows.map((row, r) => (
                  <tr key={r}>
                    {row.map((cell, c) => (
                      <td key={c} className={styles.cell} data-testid="matrix-cell" data-row={r} data-col={c}>
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </figure>
        ))}
      </div>
    </div>
  );
}
