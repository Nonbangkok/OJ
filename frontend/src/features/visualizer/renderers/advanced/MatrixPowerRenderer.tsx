import { useId, type CSSProperties } from 'react';
import { VISUALIZER } from '../../../../config/constants';
import { fitScale, textScaleBounds, useCanvasSize, vizFont, type CanvasSize } from '../../motion';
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
  /**
   * What the whole trace needs, so the drawing keeps one size from step to step: the longest cell (in digits), the
   * columns of the most matrices ever drawn at once, and their rows. Absent: this step's own matrices.
   */
  reserve?: MatrixReserve;
}

export interface MatrixReserve {
  digits: number;
  cols: number[];
  rows: number;
}

/**
 * Size at scale 1 (CSS px), matching MatrixPowerRenderer.module.css. Everything but the root's padding scales
 * with --viz-fit. Text roles (motion/text.ts): a cell and a bit are values (14px, up to TEXT_MAX_PX); the exponent
 * line and a matrix's name and role word are labels (12-14px, up to TEXT_LABEL_MAX_PX), so their lines stop growing
 * before the cells do and the cells take the room.
 */
const CELL_MIN_PX = 48;
const DIGIT_PX = 8.6;
const CELL_PAD_PX = 14;
const CELL_H_PX = 32;
const SPACING_PX = 2;
const BLOCK_PAD_X_PX = 28;
const BLOCK_PAD_Y_PX = 22;
/** A caption line (14px name, line-height 1.4) and its 0.25rem gap to the table. */
const CAPTION_TEXT_PX = 14;
const CAPTION_GAP_PX = 4;
const LINE = 1.4;
const BLOCK_GAP_PX = 16;
/** A block is at least as wide as its caption with the longest role word ("v written"), whatever its role. */
const BLOCK_MIN_PX = 84;
const BIT_W_PX = 22;
const BIT_H_PX = 28;
const BIT_GAP_PX = 2;
/** The exponent line: 14px text, line-height 1.4. */
const E_TEXT_PX = 14;
const SECTION_GAP_PX = 20;
const E_BITS_GAP_PX = 8;
const PAD_X_PX = 24;
const PAD_Y_PX = 32;
const VALUE_PX = 14;
const FIT_BOUNDS = textScaleBounds(12, VALUE_PX);
const VALUE_FONT = vizFont(VALUE_PX);
const NAME_FONT = vizFont(14);
const SMALL_LABEL_FONT = vizFont(12);

/** Height of a line of label text of base size `px` at scale `s`: the label stops growing at TEXT_LABEL_MAX_PX. */
const labelLine = (px: number, s: number): number => Math.min(px * s, VISUALIZER.TEXT_LABEL_MAX_PX) * LINE;

const blockWidth = (cols: number, digits: number): number =>
  Math.max(BLOCK_MIN_PX, cols * (Math.max(CELL_MIN_PX, digits * DIGIT_PX + CELL_PAD_PX) + SPACING_PX) + BLOCK_PAD_X_PX);
/** A block's height at scale `s`, in canvas px: the table and padding scale, the caption is a label line. */
const blockHeight = (rows: number, s: number): number =>
  (rows * (CELL_H_PX + SPACING_PX) + SPACING_PX + BLOCK_PAD_Y_PX + CAPTION_GAP_PX) * s + labelLine(CAPTION_TEXT_PX, s);

/**
 * The room of the most matrices the trace draws at once at scale `s`, wrapping into rows like the flex layout: the
 * widest row and the total height, in canvas px.
 */
function blocksAt(canvas: CanvasSize, reserve: MatrixReserve, s: number): { width: number; height: number } {
  const widths = reserve.cols.map((c) => blockWidth(c, reserve.digits));
  const content = (canvas.width - PAD_X_PX) / s;
  let rows = 1;
  let line = 0;
  let widest = 0;
  for (const w of widths) {
    if (line > 0 && line + BLOCK_GAP_PX + w > content) {
      rows++;
      line = w;
    } else line += (line > 0 ? BLOCK_GAP_PX : 0) + w;
    widest = Math.max(widest, line);
  }
  return { width: Math.min(content, widest) * s, height: rows * blockHeight(reserve.rows, s) + (rows - 1) * BLOCK_GAP_PX * s };
}

/**
 * The scale at which the exponent, its bits and the matrices (wrapping into rows like the flex layout) are the largest
 * that fit the canvas: a pure function of the canvas and the trace's reserve, never of one step. On a phone only the
 * width binds. Below the readable minimum it keeps the minimum and the canvas scrolls.
 */
export function matrixPowerFit(canvas: CanvasSize, bitCount: number, reserve: MatrixReserve): number {
  const widths = reserve.cols.map((c) => blockWidth(c, reserve.digits));
  const widest = Math.max(1, ...widths);
  const byWidth = fitScale({ width: widest, height: 1 }, canvas, { ...FIT_BOUNDS, insetX: PAD_X_PX, axis: 'width' });
  if (!(canvas.width > 0) || canvas.phone || !(canvas.height > 0)) return byWidth;
  const heightAt = (s: number): number => {
    const content = (canvas.width - PAD_X_PX) / s;
    const perRow = Math.max(1, Math.floor((content + BIT_GAP_PX) / (BIT_W_PX + BIT_GAP_PX)));
    const bitRows = Math.max(1, Math.ceil(bitCount / perRow));
    return labelLine(E_TEXT_PX, s) + (E_BITS_GAP_PX + bitRows * BIT_H_PX + (bitRows - 1) * BIT_GAP_PX + SECTION_GAP_PX) * s + blocksAt(canvas, reserve, s).height + PAD_Y_PX;
  };
  for (let s = byWidth; s > FIT_BOUNDS.min + 0.005; s = Math.round((s - 0.01) * 100) / 100) {
    if (heightAt(s) <= canvas.height) return s;
  }
  return FIT_BOUNDS.min;
}

const ROLE_WORD: Record<MatrixRole, string> = { idle: '', read: 'read', written: 'written' };

/**
 * The exponent's bits (the rightmost undropped one is the one `e & 1` looks at) and the matrices the code
 * holds. A matrix being assigned has a thick solid frame, one being read a dashed one, so colour is never alone.
 */
export default function MatrixPowerRenderer({ view }: { view: MatrixPowerView }) {
  const { bits, shifted, matrices } = view;
  const scope = useId();
  const canvas = useCanvasSize();
  const reserve: MatrixReserve = view.reserve ?? {
    digits: Math.max(1, ...matrices.flatMap((m) => m.rows.flat().map((x) => String(x).length))),
    cols: matrices.map((m) => m.rows[0]?.length ?? 1),
    rows: Math.max(1, ...matrices.map((m) => m.rows.length)),
  };
  const fit = matrixPowerFit(canvas, bits.length, reserve);
  // The matrices keep the room of the most the trace ever draws at once (their rows as they wrap) and fill it from
  // the left, so nothing moves when one comes or goes.
  const room = canvas.width > 0 ? blocksAt(canvas, reserve, fit) : null;
  const blocksRoom: CSSProperties | undefined = room ? { width: Math.floor(room.width), minHeight: Math.floor(room.height) } : undefined;
  const last = bits.length - 1;
  const bitState = (i: number): 'done' | 'current' | 'pending' => {
    const fromRight = last - i;
    if (fromRight < shifted) return 'done';
    return fromRight === shifted && BigInt(view.e) > 0n ? 'current' : 'pending';
  };
  return (
    <div className={styles.root} data-motion-scope={scope} style={{ '--viz-fit': fit } as CSSProperties}>
      <div className={styles.exponent}>
        <div className={styles.eLine}>
          <span className={styles.name} data-viz-text="label" style={NAME_FONT}>e</span>
          <span className={styles.eValue} data-testid="matrix-e" data-viz-text="label" style={NAME_FONT}>{view.e}</span>
          <span className={styles.mod} data-viz-text="label" style={SMALL_LABEL_FONT}>mod {view.mod}</span>
        </div>
        <ol className={styles.bits} aria-label={`Bits of n, most significant first (${bits})`}>
          {bits.split('').map((b, i) => (
            <li
              key={i}
              className={`${styles.bit} ${styles[`bit_${bitState(i)}`]}`}
              data-testid="matrix-bit"
              data-state={bitState(i)}
              data-motion-key={`bit-${i}`}
              data-motion-value={bitState(i)}
              data-viz-text="value"
              style={VALUE_FONT}
            >
              {b}
            </li>
          ))}
        </ol>
      </div>
      <div className={styles.matrices} style={blocksRoom}>
        {matrices.map((m) => (
          <figure key={m.name} className={`${styles.block} ${styles[`block_${m.role}`]}`} data-testid="matrix-block" data-name={m.name} data-role={m.role}>
            <figcaption className={styles.caption}>
              <span className={styles.name} data-viz-text="label" style={NAME_FONT}>{m.name}</span>
              {m.role !== 'idle' && (
                <span className={styles.role} data-motion-key={`role-${m.name}`} data-motion-value={m.role} data-viz-text="label" style={SMALL_LABEL_FONT}>
                  {ROLE_WORD[m.role]}
                </span>
              )}
            </figcaption>
            <table className={styles.table} aria-label={`Matrix ${m.name}`}>
              <tbody>
                {m.rows.map((row, r) => (
                  <tr key={r}>
                    {row.map((cell, c) => (
                      <td
                        key={c}
                        className={styles.cell}
                        data-testid="matrix-cell"
                        data-row={r}
                        data-col={c}
                        data-motion-key={`cell-${m.name}-${r}-${c}`}
                        data-motion-value={String(cell)}
                        data-viz-text="value"
                        style={VALUE_FONT}
                      >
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
