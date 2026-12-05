import type { CSSProperties } from 'react';
import { VISUALIZER } from '../../../../config/constants';
import { FitSvg, textScaleBounds, useCanvasSize, useFitScale, vizFont } from '../../motion';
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
   * View only (withBitsReserve): the most rows and boxes, whether captions, and the longest note any step of the
   * trace shows. The drawing is laid out for them on every step, so it keeps its size and never re-centres.
   */
  reserve?: { rows: number; boxes: number; captions: boolean; note?: string };
}

/** Gives every step of a trace the room of its fullest step (view only). */
export function withBitsReserve<S extends { view: BitsView }>(steps: S[]): S[] {
  const reserve = {
    rows: Math.max(0, ...steps.map((s) => s.view.rows.length)),
    boxes: Math.max(0, ...steps.map((s) => s.view.boxes.length)),
    captions: steps.some((s) => s.view.captions !== null),
    note: steps.reduce((longest, s) => (s.view.note.length > longest.length ? s.view.note : longest), ''),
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

/**
 * Drawing size and the coordinates the renderer uses, shared with the bounds test. `labels`: the size of the labels
 * (row names, `= value`, indices, captions) as a fraction of their fit-1 size; below 1 once they reach the 16px label
 * cap, and the label and value columns narrow with them. A note line is counted only when `note` is set (the
 * renderer draws its note under the svg, in HTML).
 */
export function bitsGeometry(view: Pick<BitsView, 'width' | 'rows' | 'captions' | 'boxes' | 'note' | 'reserve'>, labels = 1) {
  const col = BITS.CELL + BITS.GAP;
  const rowCount = Math.max(view.rows.length, view.reserve?.rows ?? 0);
  const boxCount = Math.max(view.boxes.length, view.reserve?.boxes ?? 0);
  const hasCaptions = view.captions !== null || view.reserve?.captions === true;
  const bitsW = Math.max(1, view.width) * col - BITS.GAP;
  const labelW = BITS.LABEL_W * labels;
  const valueW = BITS.VALUE_W * labels;
  const rowsW = BITS.PAD + labelW + bitsW + valueW + BITS.PAD;
  const boxesW = boxCount * (BITS.BOX_W + BITS.BOX_GAP) - BITS.BOX_GAP + 2 * BITS.PAD;
  const W = Math.max(BITS.MIN_W, rowsW, boxesW);
  const x0 = (W - (labelW + bitsW + valueW)) / 2 + labelW;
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
 * Text roles (motion/text.ts): the bits and the boxes' values are values (13 and 14 units); the row names, `= value`,
 * indices, captions and box names are labels, which stop at 16px. Text is 11 units (index, captions) to 14 (box
 * values); the root's padding does not scale.
 */
const FIT = { insetX: 16, insetY: 24 };
/** The fit's bounds: the smallest text is an 11-unit label; the largest value a box's (14 units), else a bit (13). */
const fitBounds = (hasBoxes: boolean) => textScaleBounds(BITS.SMALL, hasBoxes ? BITS.FONT + 1 : BITS.FONT);
const BIT_FONT = vizFont(BITS.FONT);
const BOX_VALUE_FONT = vizFont(BITS.FONT + 1);
const ROW_FONT = vizFont(BITS.FONT);
const SMALL_FONT = vizFont(BITS.SMALL);
const BOX_LABEL_FONT = vizFont(BITS.SMALL + 1);
/** The note under the drawing: a 13px label (a readout such as `acc = 3 ^ 5 = 6`), on lines of NOTE_LINE_PX. */
const NOTE_FONT = vizFont(13);
const NOTE_LINE_PX = 24;
const NOTE_MARGIN_PX = 4;
/** Average glyph width of the mono note, as a fraction of its size. */
const NOTE_GLYPH = 0.62;

export default function BitsRenderer({ view }: { view: BitsView }) {
  const { note } = view;
  const canvas = useCanvasSize();
  // The note is HTML under the svg, at most 16px: its room (as many lines as the trace's longest note wraps to at that
  // size) is an inset, and it never grows with the drawing.
  const longest = view.reserve?.note ?? note;
  const noteLines = longest ? Math.max(1, canvas.width > 32 ? Math.ceil((longest.length * NOTE_GLYPH * VISUALIZER.TEXT_LABEL_MAX_PX) / (canvas.width - 32)) : 1) : 0;
  const noteInset = noteLines * NOTE_LINE_PX + (noteLines > 0 ? NOTE_MARGIN_PX : 0);
  // First at full-size labels; then, if the labels pass their cap at that fit, the label columns narrow and the fit
  // is taken again (it only grows, so the labels only get smaller: the narrowed columns still hold them).
  const bounds = { ...fitBounds(Math.max(view.boxes.length, view.reserve?.boxes ?? 0) > 0), ...FIT, insetY: FIT.insetY + noteInset };
  const g1 = bitsGeometry({ ...view, note: '' });
  const fit1 = useFitScale(g1.W, g1.H, bounds);
  const labels = Math.min(1, VISUALIZER.TEXT_LABEL_MAX_PX / (BITS.FONT * fit1));
  const g = bitsGeometry({ ...view, note: '' }, labels);
  const fit = useFitScale(g.W, g.H, bounds);
  const { width, rows, captions, focus, boxes } = view;
  const positions = Array.from({ length: width }, (_, k) => width - 1 - k);

  return (
    <div className={styles.root} style={{ '--viz-fit-text': Math.max(1, fit) } as CSSProperties}>
      <FitSvg
        className={styles.svg}
        viewWidth={g.W}
        viewHeight={g.H}
        fit={{ min: fit, max: fit }}
        role="img"
        aria-label={`${rows.map((r) => `${r.label} = ${r.value}`).join(', ')}${note ? `. ${note}` : ''}`}
      >
        {rows.map((row, r) => {
          const y = g.rowsTop + r * BITS.ROW_H;
          return (
            <g key={row.label} data-testid="bits-row">
              <text className={styles.rowLabel} x={g.x0 - 10} y={y + BITS.CELL / 2 + 1} data-viz-text="label" style={ROW_FONT} textAnchor="end" dominantBaseline="central">
                {row.label}
              </text>
              {positions.map((p) => {
                const bit = row.bits[p] ?? 0;
                const state = row.highlight?.includes(p) ? 'focus' : bit === 1 ? 'on' : 'off';
                const dim = row.dim?.includes(p) ?? false;
                return (
                  <g key={p} className={`${styles.bit} ${styles[`bit_${state}`]} ${dim ? styles.dim : ''}`} data-testid="bit" data-state={state} data-bit={bit} data-pos={p}>
                    <rect x={g.cellX(p)} y={y} width={BITS.CELL} height={BITS.CELL} rx={4} data-motion-key={`bit-${row.label}-${p}`} data-motion-value={`${bit}${state}`} />
                    <text x={g.cellX(p) + BITS.CELL / 2} y={y + BITS.CELL / 2 + 1} data-viz-text="value" style={BIT_FONT} textAnchor="middle" dominantBaseline="central">
                      {bit}
                    </text>
                  </g>
                );
              })}
              <text className={styles.rowValue} x={g.x0 + g.bitsW + 10} y={y + BITS.CELL / 2 + 1} data-viz-text="label" style={ROW_FONT} dominantBaseline="central" data-testid="bits-value">
                = {row.value}
              </text>
            </g>
          );
        })}

        {positions.map((p) => (
          <text key={`i${p}`} className={styles.index} x={g.cellX(p) + BITS.CELL / 2} y={g.indexY} data-viz-text="label" style={SMALL_FONT} textAnchor="middle" dominantBaseline="central">
            {p}
          </text>
        ))}
        <text className={styles.index} x={g.x0 - 10} y={g.indexY} data-viz-text="label" style={SMALL_FONT} textAnchor="end" dominantBaseline="central">
          bit
        </text>
        {focus !== null && (
          <path className={styles.focusMark} data-motion-key="focus" d={`M${g.cellX(focus) + BITS.CELL / 2} ${g.indexY - 8} l-4 -5 h8 z`} data-testid="bits-focus" data-pos={focus} />
        )}
        {captions && (
          <g>
            <text className={styles.index} x={g.x0 - 10} y={g.captionY} data-viz-text="label" style={SMALL_FONT} textAnchor="end" dominantBaseline="central">
              {captions.label}
            </text>
            {positions.map((p) => (
              <text key={`c${p}`} className={styles.caption} x={g.cellX(p) + BITS.CELL / 2} y={g.captionY} data-viz-text="label" style={SMALL_FONT} textAnchor="middle" dominantBaseline="central" data-testid="bits-caption">
                {captions.cells[p] ?? ''}
              </text>
            ))}
          </g>
        )}

        {boxes.map((b, k) => (
          <g key={b.label} className={`${styles.box} ${b.changed ? styles.box_changed : ''}`} data-testid="bits-box" data-state={b.changed ? 'changed' : 'idle'}>
            <rect x={g.boxX(k)} y={g.boxesTop} width={BITS.BOX_W} height={BITS.BOX_H} rx={6} />
            <text className={styles.boxLabel} x={g.boxX(k) + BITS.BOX_W / 2} y={g.boxesTop + 14} data-viz-text="label" style={BOX_LABEL_FONT} textAnchor="middle" dominantBaseline="central">
              {b.label}
            </text>
            <text className={styles.boxValue} x={g.boxX(k) + BITS.BOX_W / 2} y={g.boxesTop + 32} data-viz-text="value" style={BOX_VALUE_FONT} textAnchor="middle" dominantBaseline="central" data-motion-key={`box-${b.label}`} data-motion-value={b.value}>
              {b.value}
            </text>
          </g>
        ))}
      </FitSvg>
      {noteLines > 0 && (
        // The trace's longest note, hidden, under this step's: the room is the same on every step.
        <div className={styles.noteBox} style={{ minHeight: noteLines * NOTE_LINE_PX }}>
          <p className={styles.note} aria-hidden="true" style={{ ...NOTE_FONT, visibility: 'hidden' }} data-viz-text="label">
            {longest}
          </p>
          {note && (
            <p className={styles.note} data-testid="bits-note" data-viz-text="label" style={NOTE_FONT}>
              {note}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
