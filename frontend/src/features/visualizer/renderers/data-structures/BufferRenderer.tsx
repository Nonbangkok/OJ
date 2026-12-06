import { FitSvg, textScaleBounds, useFitScale, vizFont } from '../../motion';
import styles from './BufferRenderer.module.css';

/** spare = past mSize (it may still hold a stale value), read / write = the two ends of the copy this step. */
export type CellState = 'used' | 'spare' | 'read' | 'write';

export interface BufferCell {
  value: number | null;
  state: CellState;
}

/** A pointer label under (or, on a ring, outside) the cell at `index`. */
export interface BufferMark {
  name: string;
  index: number;
}

export interface BufferPanel {
  /** The C++ name of the array, e.g. "mData" or "arr". */
  name: string;
  /** Short remark next to the name, e.g. "delete[]-ed". */
  note?: string;
  /** One cell per slot of the capacity. */
  cells: BufferCell[];
  /** Omit for a panel without pointers; the room for them is reserved so the drawing does not jump. */
  marks?: BufferMark[];
}

export interface BufferView {
  /** Grid wraps a row every GRID_COLS cells; ring puts the slots on a circle (slot 0 at the top, clockwise). */
  layout: 'grid' | 'ring';
  panels: BufferPanel[];
  /** Counters drawn along the top, e.g. mSize and mCap. */
  facts: { label: string; value: number }[];
  /** A temporary copy held outside the array (`value` in insert); null when the code has none. */
  held: { label: string; value: number | null } | null;
  /** The operation being traced, e.g. "push 7". */
  op: string;
  /** View only: the largest drawing (viewBox units) any step of the trace needs, so the scale holds as the capacity grows. */
  size?: { width: number; height: number; side?: { width: number; height: number } };
}

export const GRID_COLS = 8;
/** Largest capacity the wave's modules allow; the layout is sized for it. */
export const MAX_CAP = 16;

const PAD = 12;
const PITCH = 44;
const CELL_W = 40;
const CELL_H = 36;
const VALUE_FONT = 15;
const INDEX_FONT = 13;
const MARK_FONT = 13;
const MARK_LINES = 2;
const NAME_FONT = 13;
/** The smallest font the drawing uses (px at scale 1), for the scale floor. */
export const SMALLEST_FONT = NAME_FONT;
const FACT_FONT = 14;
const HEAD_H = 34;
const NAME_H = 22;
const ROW_H = CELL_H + INDEX_FONT + 4 + MARK_LINES * (MARK_FONT + 2) + 10;
const HELD = { w: 96, h: 40 };
/** Ring geometry: slot circle radius, minimum ring radius, room around a ring for pointer labels. */
const RING_CELL = 17;
const RING_PITCH = 42;
/** 14 keeps "-999" inside a slot (4 x 0.6 x 14 < 34) and the values no smaller than the facts line, a label of 14. */
const RING_FONT = 14;
const RING_MIN_R = 56;
const RING_SIDE = 46;
const RING_TOP = 50;
const RING_GAP = 8;
/** The root's padding (0.75rem x 0.5rem): canvas px that do not scale. */
const INSET_X = 16;
const INSET_Y = 24;
const GLYPH = 0.6;
/**
 * Text roles (motion/text.ts): the numbers in the slots and in the held box are values; the facts, array names,
 * indexes, pointer marks and the held box's name are labels; an array's remark is a note.
 */
const VALUE_STYLE = vizFont(VALUE_FONT);
const RING_VALUE_STYLE = vizFont(RING_FONT);
const INDEX_STYLE = vizFont(INDEX_FONT);
const MARK_STYLE = vizFont(MARK_FONT);
const NAME_STYLE = vizFont(NAME_FONT);
const FACT_STYLE = vizFont(FACT_FONT);

const ringRadius = (cap: number): number => Math.max(RING_MIN_R, Math.ceil((cap * RING_PITCH) / (2 * Math.PI)));
const ringWidth = (cap: number): number => 2 * (ringRadius(cap) + RING_SIDE);
const ringHeight = (cap: number): number => 2 * ringRadius(cap) + RING_TOP * 2 + NAME_H;

/** Keys the value texts of a panel: a value that moves to another slot of its panel is the same key, so it slides. Equal values are told apart by their order. */
function valueKeys(panel: BufferPanel): (string | undefined)[] {
  const seen = new Map<number, number>();
  return panel.cells.map((cell) => {
    if (cell.value === null) return undefined;
    const k = seen.get(cell.value) ?? 0;
    seen.set(cell.value, k + 1);
    return `val-${panel.name}-${cell.value}#${k}`;
  });
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The viewBox size of this step's drawing. */
export function bufferLayoutSize(view: BufferView, side = false): { width: number; height: number } {
  const { W, H } = layoutPanels(view, side);
  return { width: W, height: H };
}

/** `side`: grid panels sit next to each other (on a wide canvas) instead of one under the other. */
function layoutPanels(view: BufferView, side = false): { boxes: Box[]; W: number; H: number } {
  const factsW = 14 * 9 * Math.max(1, view.facts.length) + 2 * PAD;
  if (view.layout === 'ring') {
    let x = PAD;
    let tallest = 0;
    const boxes = view.panels.map((p) => {
      const w = ringWidth(p.cells.length);
      const h = ringHeight(p.cells.length);
      const box = { x, y: HEAD_H, w, h };
      x += w + RING_GAP;
      tallest = Math.max(tallest, h);
      return box;
    });
    return { boxes, W: Math.max(x - RING_GAP + PAD, factsW, 300), H: HEAD_H + tallest + PAD };
  }
  if (side) {
    let x = PAD;
    let tallest = 0;
    const boxes = view.panels.map((p) => {
      const h = NAME_H + Math.ceil(p.cells.length / GRID_COLS) * ROW_H;
      const box = { x, y: HEAD_H, w: GRID_COLS * PITCH, h };
      x += GRID_COLS * PITCH + RING_GAP;
      tallest = Math.max(tallest, h);
      return box;
    });
    return { boxes, W: x - RING_GAP + PAD, H: HEAD_H + tallest + PAD };
  }
  let y = HEAD_H;
  const boxes = view.panels.map((p) => {
    const rows = Math.ceil(p.cells.length / GRID_COLS);
    const h = NAME_H + rows * ROW_H;
    const box = { x: PAD, y, w: GRID_COLS * PITCH, h };
    y += h + 4;
    return box;
  });
  return { boxes, W: 2 * PAD + GRID_COLS * PITCH, H: y + PAD - 4 };
}

function GridPanel({ panel, box }: { panel: BufferPanel; box: Box }) {
  const keys = valueKeys(panel);
  const rows = Math.ceil(panel.cells.length / GRID_COLS);
  return (
    <g data-testid="buffer-panel" data-name={panel.name}>
      <text x={box.x} y={box.y + NAME_H / 2} className={styles.panelName} data-viz-text="label" style={NAME_STYLE} dominantBaseline="central">
        {panel.name}
        {panel.note ? <tspan className={styles.panelNote} data-viz-text="note" dx={8}>{panel.note}</tspan> : null}
      </text>
      {Array.from({ length: rows }, (_, r) => {
        const top = box.y + NAME_H + r * ROW_H;
        return panel.cells.slice(r * GRID_COLS, (r + 1) * GRID_COLS).map((cell, c) => {
          const i = r * GRID_COLS + c;
          const x = box.x + c * PITCH;
          const text = cell.value === null ? '' : String(cell.value);
          const here = (panel.marks ?? []).filter((m) => m.index === i);
          return (
            <g key={i} className={`${styles.cell} ${styles[`cell_${cell.state}`]}`} data-testid="buffer-cell" data-state={cell.state} data-index={i}>
              <rect x={x + 2} y={top + 2} width={CELL_W - 2} height={CELL_H - 4} rx={4} data-motion-key={`slot-${panel.name}-${i}`} data-motion-value={cell.state} />
              <text
                x={x + 2 + (CELL_W - 2) / 2}
                y={top + CELL_H / 2}
                className={styles.cellValue}
                data-viz-text="value"
                style={VALUE_STYLE}
                textAnchor="middle"
                dominantBaseline="central"
                data-motion-key={keys[i]}
              >
                {text}
              </text>
              <text x={x + 2 + (CELL_W - 2) / 2} y={top + CELL_H + INDEX_FONT - 2} className={styles.cellIndex} data-viz-text="label" style={INDEX_STYLE} textAnchor="middle">
                {i}
              </text>
              {here.map((m, k) => (
                <text
                  key={m.name}
                  x={x + 2 + (CELL_W - 2) / 2}
                  y={top + CELL_H + INDEX_FONT + 4 + MARK_FONT / 2 + 2 + k * (MARK_FONT + 2)}
                  className={styles.mark}
                  data-viz-text="label"
                  style={MARK_STYLE}
                  textAnchor="middle"
                  dominantBaseline="central"
                  data-testid="buffer-mark"
                  data-name={m.name}
                  data-motion-key={`mark-${panel.name}-${m.name}`}
                >
                  {m.name}
                </text>
              ))}
            </g>
          );
        });
      })}
    </g>
  );
}

function RingPanel({ panel, box }: { panel: BufferPanel; box: Box }) {
  const keys = valueKeys(panel);
  const cap = panel.cells.length;
  const R = ringRadius(cap);
  const cx = box.x + box.w / 2;
  const cy = box.y + NAME_H + RING_TOP + R;
  const at = (i: number, radius: number) => {
    const a = (2 * Math.PI * i) / cap - Math.PI / 2;
    return { x: cx + radius * Math.cos(a), y: cy + radius * Math.sin(a) };
  };
  return (
    <g data-testid="buffer-panel" data-name={panel.name}>
      <text x={cx} y={box.y + NAME_H / 2} className={styles.panelName} data-viz-text="label" style={NAME_STYLE} textAnchor="middle" dominantBaseline="central">
        {panel.name}
        {panel.note ? <tspan className={styles.panelNote} data-viz-text="note" dx={8}>{panel.note}</tspan> : null}
      </text>
      <circle cx={cx} cy={cy} r={R} fill="none" stroke="var(--viz-muted)" strokeWidth={1} strokeDasharray="1 5" />
      {panel.cells.map((cell, i) => {
        const p = at(i, R);
        const label = at(i, Math.max(R - 30, 12));
        const here = (panel.marks ?? []).filter((m) => m.index === i);
        const text = cell.value === null ? '' : String(cell.value);
        return (
          <g key={i} className={`${styles.cell} ${styles[`cell_${cell.state}`]}`} data-testid="buffer-cell" data-state={cell.state} data-index={i}>
            <circle cx={p.x} cy={p.y} r={RING_CELL} data-motion-key={`slot-${panel.name}-${i}`} data-motion-value={cell.state} />
            <text x={p.x} y={p.y} className={styles.cellValue} data-viz-text="value" style={RING_VALUE_STYLE} textAnchor="middle" dominantBaseline="central" data-motion-key={keys[i]}>
              {text}
            </text>
            <text x={label.x} y={label.y} className={styles.cellIndex} data-viz-text="label" style={INDEX_STYLE} textAnchor="middle" dominantBaseline="central">
              {i}
            </text>
            {here.map((m, k) => {
              const t = at(i, R + RING_CELL + 12 + k * (MARK_FONT + 1));
              return (
                <text key={m.name} x={t.x} y={t.y} className={styles.mark} data-viz-text="label" style={MARK_STYLE} textAnchor="middle" dominantBaseline="central" data-testid="buffer-mark" data-name={m.name} data-motion-key={`mark-${panel.name}-${m.name}`}>
                  {m.name}
                </text>
              );
            })}
          </g>
        );
      })}
    </g>
  );
}

export default function BufferRenderer({ view }: { view: BufferView }) {
  // The scale comes from the largest drawing of the trace, so it does not change when the capacity doubles.
  // Two grid panels (a resize) sit side by side when that gives the larger scale (a wide canvas), else stacked.
  const bounds = textScaleBounds(NAME_FONT, VALUE_FONT);
  const own = bufferLayoutSize(view);
  const stacked = view.size ?? own;
  const fitStacked = useFitScale(stacked.width, stacked.height, { ...bounds, insetX: INSET_X, insetY: INSET_Y });
  const sideNatural = view.size?.side ?? stacked;
  const fitSide = useFitScale(sideNatural.width, sideNatural.height, { ...bounds, insetX: INSET_X, insetY: INSET_Y });
  const side = view.layout === 'grid' && view.size?.side !== undefined && fitSide > fitStacked;
  const fit = side ? fitSide : fitStacked;
  const { boxes, W, H } = layoutPanels(view, side);
  const heldState = view.held && view.held.value !== null ? 'held' : 'empty';
  const heldX = W - PAD - HELD.w;
  const main = view.panels[0];
  const label = `${main ? `${main.name}, ` : ''}${view.facts.map((f) => `${f.label} ${f.value}`).join(', ')}: ${view.op}`;
  return (
    <div className={styles.root}>
      <FitSvg
        viewWidth={W}
        viewHeight={H}
        fit={{ min: fit, max: fit }}
        className={styles.svg}
        role="img"
        aria-label={label}
      >
        <text x={PAD} y={HEAD_H / 2 + 2} data-viz-text="label" style={FACT_STYLE} dominantBaseline="central" data-testid="buffer-facts">
          {view.facts.map((f, i) => (
            <tspan key={f.label} className={styles.fact} dx={i === 0 ? 0 : 14}>
              <tspan className={styles.factLabel}>{f.label} = </tspan>
              {f.value}
            </tspan>
          ))}
        </text>
        {view.held ? (
          <g className={`${styles.held} ${styles[`held_${heldState}`]}`} data-testid="buffer-held" data-state={heldState}>
            <rect x={heldX} y={2} width={HELD.w} height={HELD.h - 6} rx={6} data-motion-key="held" data-motion-value={heldState} />
            <text x={heldX + 8} y={2 + (HELD.h - 6) / 2} className={styles.heldLabel} data-viz-text="label" style={NAME_STYLE} dominantBaseline="central">
              {view.held.label}
            </text>
            <text x={heldX + HELD.w - 8} y={2 + (HELD.h - 6) / 2} className={styles.heldValue} data-viz-text="value" style={VALUE_STYLE} textAnchor="end" dominantBaseline="central" data-testid="buffer-held-value" data-motion-key={view.held.value === null ? undefined : 'held-value'} data-motion-value={String(view.held.value ?? '')}>
              {view.held.value ?? ''}
            </text>
          </g>
        ) : null}
        {view.panels.map((p, i) =>
          view.layout === 'ring' ? <RingPanel key={`${p.name}${i}`} panel={p} box={boxes[i]} /> : <GridPanel key={`${p.name}${i}`} panel={p} box={boxes[i]} />,
        )}
      </FitSvg>
    </div>
  );
}

/** Average glyph width as a fraction of the font size; exported so a test can check values fit their cells. */
export const GLYPH_WIDTH = GLYPH;
