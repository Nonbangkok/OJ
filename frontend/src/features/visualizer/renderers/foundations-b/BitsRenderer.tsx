import { FitSvg, textScaleBounds } from '../../motion';
import styles from './BitsRenderer.module.css';

export interface BitRow {
  label: string;
  /** Index = bit position, so bits[0] is the lowest bit. It is drawn highest bit first, like binary is written. */
  bits: number[];
  /** The row's value in decimal, shown after the bits. */
  value: string;
  /** Bit positions to emphasise (the bit being tested, the bits the step touches). */
  highlight?: number[];
  /** Bit positions drawn faded (leading zeros that no longer matter). */
  dim?: number[];
}

export interface BitBox {
  label: string;
  value: string;
  /** Changed in this step. */
  changed?: boolean;
}

export interface BitsView {
  /** Number of bit positions (columns). */
  width: number;
  rows: BitRow[];
  /** A small label under each bit position, e.g. the weight of item i. null = none. */
  captions: { label: string; cells: (string | null)[] } | null;
  /** The bit position the loop variable i points at, if any. */
  focus: number | null;
  boxes: BitBox[];
  /** One line under everything, e.g. the subset the mask stands for. */
  note: string;
  /**
   * View only (withBitsReserve): the most rows and boxes, and whether captions, any step of the trace shows. The
   * drawing is laid out for them on every step, so it keeps its size and never re-centres.
   */
  reserve?: { rows: number; boxes: number; captions: boolean };
}

/** Gives every step of a trace the room of its fullest step (view only). */
export function withBitsReserve<S extends { view: BitsView }>(steps: S[]): S[] {
  const reserve = {
    rows: Math.max(0, ...steps.map((s) => s.view.rows.length)),
    boxes: Math.max(0, ...steps.map((s) => s.view.boxes.length)),
    captions: steps.some((s) => s.view.captions !== null),
  };
  for (const step of steps) step.view.reserve = reserve;
  return steps;
}

export const BITS = {
  CELL: 24,
  GAP: 3,
  LABEL_W: 72,
  VALUE_W: 92,
  ROW_H: 32,
  BOX_W: 100,
  BOX_H: 46,
  BOX_GAP: 8,
  PAD: 10,
  MIN_W: 300,
  FONT: 13,
  SMALL: 11,
} as const;

/** Drawing size and the coordinates the renderer uses, shared with the bounds test. */
export function bitsGeometry(view: Pick<BitsView, 'width' | 'rows' | 'captions' | 'boxes' | 'note' | 'reserve'>) {
  const col = BITS.CELL + BITS.GAP;
  const rowCount = Math.max(view.rows.length, view.reserve?.rows ?? 0);
  const boxCount = Math.max(view.boxes.length, view.reserve?.boxes ?? 0);
  const hasCaptions = view.captions !== null || view.reserve?.captions === true;
  const bitsW = Math.max(1, view.width) * col - BITS.GAP;
  const rowsW = BITS.PAD + BITS.LABEL_W + bitsW + BITS.VALUE_W + BITS.PAD;
  const boxesW = boxCount * (BITS.BOX_W + BITS.BOX_GAP) - BITS.BOX_GAP + 2 * BITS.PAD;
  const W = Math.max(BITS.MIN_W, rowsW, boxesW);
  const x0 = (W - (BITS.LABEL_W + bitsW + BITS.VALUE_W)) / 2 + BITS.LABEL_W;
  const rowsTop = BITS.PAD + 18;
  const rowsBottom = rowsTop + rowCount * BITS.ROW_H;
  const indexY = rowsBottom + 12;
  const captionY = indexY + 18;
  const afterCols = hasCaptions ? captionY + 8 : indexY + 8;
  const boxesTop = afterCols + 16;
  const boxesBottom = boxCount > 0 ? boxesTop + BITS.BOX_H : afterCols;
  const noteY = boxesBottom + 22;
  const H = (view.note ? noteY + 10 : boxesBottom) + BITS.PAD;
  /** Left edge of the cell for bit position p (highest bit leftmost). */
  const cellX = (p: number) => x0 + (view.width - 1 - p) * col;
  // Boxes fill the reserved strip from its left end: one coming in later never moves the others.
  const boxX = (k: number) => (W - (boxCount * (BITS.BOX_W + BITS.BOX_GAP) - BITS.BOX_GAP)) / 2 + k * (BITS.BOX_W + BITS.BOX_GAP);
  return { W, H, x0, bitsW, rowsTop, indexY, captionY, boxesTop, noteY, cellX, boxX, col };
}

/**
 * The size is the drawing with room for the note line, whether or not this step has one, so the scale
 * (and with it the layout) stays the same from step to step. Text is 11 units (index, captions) to 14
 * (box values); the root's padding does not scale.
 */
const FIT = { ...textScaleBounds(BITS.SMALL, BITS.FONT + 1), insetX: 16, insetY: 24 };

export default function BitsRenderer({ view }: { view: BitsView }) {
  const { note } = view;
  const g = bitsGeometry({ ...view, note: note || ' ' });
  const { width, rows, captions, focus, boxes } = view;
  const positions = Array.from({ length: width }, (_, k) => width - 1 - k);

  return (
    <div className={styles.root}>
      <FitSvg
        className={styles.svg}
        viewWidth={g.W}
        viewHeight={g.H}
        fit={FIT}
        role="img"
        aria-label={`${rows.map((r) => `${r.label} = ${r.value}`).join(', ')}${note ? `. ${note}` : ''}`}
      >
        {rows.map((row, r) => {
          const y = g.rowsTop + r * BITS.ROW_H;
          return (
            <g key={row.label} data-testid="bits-row">
              <text className={styles.rowLabel} x={g.x0 - 10} y={y + BITS.CELL / 2 + 1} fontSize={BITS.FONT} textAnchor="end" dominantBaseline="central">
                {row.label}
              </text>
              {positions.map((p) => {
                const bit = row.bits[p] ?? 0;
                const state = row.highlight?.includes(p) ? 'focus' : bit === 1 ? 'on' : 'off';
                const dim = row.dim?.includes(p) ?? false;
                return (
                  <g key={p} className={`${styles.bit} ${styles[`bit_${state}`]} ${dim ? styles.dim : ''}`} data-testid="bit" data-state={state} data-bit={bit} data-pos={p}>
                    <rect x={g.cellX(p)} y={y} width={BITS.CELL} height={BITS.CELL} rx={4} data-motion-key={`bit-${row.label}-${p}`} data-motion-value={`${bit}${state}`} />
                    <text x={g.cellX(p) + BITS.CELL / 2} y={y + BITS.CELL / 2 + 1} fontSize={BITS.FONT} textAnchor="middle" dominantBaseline="central">
                      {bit}
                    </text>
                  </g>
                );
              })}
              <text className={styles.rowValue} x={g.x0 + g.bitsW + 10} y={y + BITS.CELL / 2 + 1} fontSize={BITS.FONT} dominantBaseline="central" data-testid="bits-value">
                = {row.value}
              </text>
            </g>
          );
        })}

        {positions.map((p) => (
          <text key={`i${p}`} className={styles.index} x={g.cellX(p) + BITS.CELL / 2} y={g.indexY} fontSize={BITS.SMALL} textAnchor="middle" dominantBaseline="central">
            {p}
          </text>
        ))}
        <text className={styles.index} x={g.x0 - 10} y={g.indexY} fontSize={BITS.SMALL} textAnchor="end" dominantBaseline="central">
          bit
        </text>
        {focus !== null && (
          <path className={styles.focusMark} data-motion-key="focus" d={`M${g.cellX(focus) + BITS.CELL / 2} ${g.indexY - 8} l-4 -5 h8 z`} data-testid="bits-focus" data-pos={focus} />
        )}
        {captions && (
          <g>
            <text className={styles.index} x={g.x0 - 10} y={g.captionY} fontSize={BITS.SMALL} textAnchor="end" dominantBaseline="central">
              {captions.label}
            </text>
            {positions.map((p) => (
              <text key={`c${p}`} className={styles.caption} x={g.cellX(p) + BITS.CELL / 2} y={g.captionY} fontSize={BITS.SMALL} textAnchor="middle" dominantBaseline="central" data-testid="bits-caption">
                {captions.cells[p] ?? ''}
              </text>
            ))}
          </g>
        )}

        {boxes.map((b, k) => (
          <g key={b.label} className={`${styles.box} ${b.changed ? styles.box_changed : ''}`} data-testid="bits-box" data-state={b.changed ? 'changed' : 'idle'}>
            <rect x={g.boxX(k)} y={g.boxesTop} width={BITS.BOX_W} height={BITS.BOX_H} rx={6} />
            <text className={styles.boxLabel} x={g.boxX(k) + BITS.BOX_W / 2} y={g.boxesTop + 14} fontSize={BITS.SMALL + 1} textAnchor="middle" dominantBaseline="central">
              {b.label}
            </text>
            <text className={styles.boxValue} x={g.boxX(k) + BITS.BOX_W / 2} y={g.boxesTop + 32} fontSize={BITS.FONT + 1} textAnchor="middle" dominantBaseline="central" data-motion-key={`box-${b.label}`} data-motion-value={b.value}>
              {b.value}
            </text>
          </g>
        ))}
        {note && (
          <text className={styles.note} x={g.W / 2} y={g.noteY} fontSize={BITS.FONT} textAnchor="middle" dominantBaseline="central" data-testid="bits-note">
            {note}
          </text>
        )}
      </FitSvg>
    </div>
  );
}
