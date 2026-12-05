import type { ReactNode } from 'react';
import { VISUALIZER } from '../../../config/constants';
import type { Scalar, VarValue } from '../types';
import { changedCells, changedMatrixCells, describeValue, formatPair, formatScalar, sameValue, toShape, type Shape } from '../varShapes';
import styles from './Panels.module.css';

export interface VariablesPanelProps {
  vars: Readonly<Record<string, VarValue>>;
  /** The previous step's vars: whatever differs from them is marked. Absent on the first step. */
  prev?: Readonly<Record<string, VarValue>>;
  /** Id of a visible heading that names the list; without it the list is labelled "Variables". */
  labelledBy?: string;
}

interface Slot {
  key: string;
  text: string;
  /** Pointer labels drawn above the cell. */
  marks?: string[];
  /** Index label drawn below the cell. */
  index?: number;
  highlight?: boolean;
  changed?: boolean;
  /** A ghost slot (an index past the end, such as hi = n) or the "+k more" slot. */
  variant?: 'ghost' | 'more';
  /** Step motion (MotionLayer): the slot's identity within its variable, and the value that pulses when it changes. */
  motionKey: string;
  motionValue?: string;
}

const on = (flag: boolean | undefined) => (flag ? 'true' : undefined);

function Cells({ slots, showMarks, showIndex }: { slots: Slot[]; showMarks: boolean; showIndex: boolean }) {
  return (
    <div className={styles.cells} aria-hidden="true">
      {slots.map((slot) => (
        <div key={slot.key} className={styles.slot} data-motion-key={slot.motionKey} data-motion-value={slot.motionValue}>
          {showMarks && <span className={styles.slotMark}>{slot.marks?.join(' ') ?? ''}</span>}
          <span
            className={slot.variant === 'more' ? styles.more : styles.cell}
            data-variant={slot.variant}
            data-highlight={on(slot.highlight)}
            data-changed={on(slot.changed)}
          >
            {slot.text}
          </span>
          {showIndex && <span className={styles.slotIndex}>{slot.index ?? ''}</span>}
        </div>
      ))}
    </div>
  );
}

function marksByIndex(marks: Readonly<Record<string, number>>): Map<number, string[]> {
  const out = new Map<number, string[]>();
  for (const [name, i] of Object.entries(marks)) out.set(i, [...(out.get(i) ?? []), name]);
  return out;
}

function ArrayCells({ shape, prev }: { shape: Extract<Shape, { kind: 'array' }>; prev?: Shape }) {
  const cap = VISUALIZER.VAR_ARRAY_PREVIEW;
  const changed = changedCells(shape, prev);
  const marks = marksByIndex(shape.marks);
  const lit = new Set(shape.highlight);
  const n = shape.items.length;
  const shown = Math.min(n, cap);
  const slots: Slot[] = shape.items.slice(0, shown).map((item, i) => ({
    key: String(i),
    motionKey: String(i),
    motionValue: formatScalar(item),
    text: formatScalar(item),
    marks: marks.get(i),
    index: i,
    highlight: lit.has(i),
    changed: changed.has(i),
  }));
  // Marks past the drawn cells: ghost slots when nothing is cut (hi = n), else named on the "+k more" slot.
  const beyond = [...marks.entries()].filter(([i]) => i >= shown).sort(([a], [b]) => a - b);
  if (n > shown) {
    slots.push({
      key: 'more',
      motionKey: 'more',
      text: `+${n - shown} more`,
      marks: beyond.flatMap(([i, names]) => names.map((name) => `${name}=${i}`)),
      variant: 'more',
    });
  } else {
    for (const [i, names] of beyond) slots.push({ key: `ghost-${i}`, motionKey: `ghost-${i}`, text: '', marks: names, index: i, variant: 'ghost' });
  }
  if (slots.length === 0) return <span className={styles.empty}>empty</span>;
  return <Cells slots={slots} showMarks={marks.size > 0} showIndex />;
}

type ListShape = Extract<Shape, { kind: 'queue' | 'stack' | 'deque' | 'pairs' }>;

function ListCells({ shape, prev }: { shape: ListShape; prev?: Shape }) {
  const cap = VISUALIZER.VAR_ARRAY_PREVIEW;
  const items = shape.items as ReadonlyArray<Scalar | readonly [Scalar, Scalar]>;
  if (items.length === 0) return <span className={styles.empty}>empty</span>;
  const changed = changedCells(shape, prev);
  const text = (item: Scalar | readonly [Scalar, Scalar]) =>
    Array.isArray(item) ? formatPair(item as readonly [Scalar, Scalar]) : formatScalar(item as Scalar);
  const n = items.length;
  // A stack keeps its top in view, so it drops cells from the bottom (the start of the list).
  const start = shape.kind === 'stack' ? Math.max(0, n - cap) : 0;
  const end = shape.kind === 'stack' ? n : Math.min(n, cap);
  const label = (i: number): string[] | undefined => {
    if (shape.kind === 'stack') return i === n - 1 ? ['top'] : undefined;
    if (shape.kind === 'pairs') return undefined;
    if (i === 0) return ['front'];
    if (shape.kind === 'deque' && i === n - 1) return ['back'];
    return undefined;
  };
  const slots: Slot[] = [];
  // An item keeps its identity while the container shifts (a queue pops its front, a stack pushes on
  // top): it is keyed by its value and which occurrence of that value it is, so items slide instead of
  // every cell changing.
  const seen = new Map<string, number>();
  for (let i = 0; i < end; i++) {
    const t = text(items[i]);
    const occurrence = seen.get(t) ?? 0;
    seen.set(t, occurrence + 1);
    if (i >= start) slots.push({ key: String(i), motionKey: `${t}#${occurrence}`, text: t, marks: label(i), changed: changed.has(i) });
  }
  const hidden = n - (end - start);
  if (hidden > 0) {
    const more: Slot = { key: 'more', motionKey: 'more', text: `+${hidden} more`, variant: 'more', marks: shape.kind === 'deque' ? ['back'] : undefined };
    if (shape.kind === 'stack') slots.unshift(more);
    else slots.push(more);
  }
  return <Cells slots={slots} showMarks={shape.kind !== 'pairs'} showIndex={false} />;
}

function MatrixCells({ shape, prev }: { shape: Extract<Shape, { kind: 'matrix' }>; prev?: Shape }) {
  const cap = VISUALIZER.VAR_MATRIX_PREVIEW;
  const width = Math.max(0, ...shape.rows.map((row) => row.length));
  const rows = shape.rows.slice(0, cap);
  const cols = Math.min(cap, width);
  if (rows.length === 0 || cols === 0) return <span className={styles.empty}>empty</span>;
  const changed = changedMatrixCells(shape, prev);
  const lit = new Set(shape.highlight.map(([r, c]) => `${r},${c}`));
  const hiddenRows = shape.rows.length - rows.length;
  const hiddenCols = width - cols;
  const note = [hiddenRows > 0 ? `+${hiddenRows} more rows` : '', hiddenCols > 0 ? `+${hiddenCols} more columns` : '']
    .filter(Boolean)
    .join(', ');
  return (
    <div className={styles.matrixWrap} aria-hidden="true">
      <div className={styles.matrix} style={{ gridTemplateColumns: `auto repeat(${cols}, auto)` }}>
        <span />
        {Array.from({ length: cols }, (_, c) => <span key={`h${c}`} className={styles.slotIndex}>{c}</span>)}
        {rows.map((row, r) => [
          <span key={`r${r}`} className={styles.slotIndex}>{r}</span>,
          ...Array.from({ length: cols }, (_, c) => (
            <span
              key={`${r},${c}`}
              className={styles.cell}
              data-motion-key={`${r},${c}`}
              data-motion-value={c < row.length ? formatScalar(row[c]) : ''}
              data-highlight={on(lit.has(`${r},${c}`))}
              data-changed={on(changed.has(`${r},${c}`))}
            >
              {c < row.length ? formatScalar(row[c]) : ''}
            </span>
          )),
        ])}
      </div>
      {note && <span className={styles.more}>{note}</span>}
    </div>
  );
}

function Graphic({ shape, prev }: { shape: Shape; prev?: Shape }): ReactNode {
  switch (shape.kind) {
    case 'scalar':
      return null;
    case 'array':
      return <ArrayCells shape={shape} prev={prev} />;
    case 'matrix':
      return <MatrixCells shape={shape} prev={prev} />;
    default:
      return <ListCells shape={shape} prev={prev} />;
  }
}

/**
 * Variables as graphics: scalars are name-over-value readouts, arrays and containers are rows of cells and a
 * matrix is a small grid. Whatever differs from the previous step is marked by shape as well as
 * colour (a thicker outline, a bar under the value, a dot by the name) and says "changed" to screen
 * readers, which read each drawing as text while its cells stay hidden from them.
 */
export function VariablesPanel({ vars, prev, labelledBy }: VariablesPanelProps) {
  const entries = Object.entries(vars).map(([name, value]) => ({ name, value, shape: toShape(value) }));
  // Chips first, so they share a line above the drawings.
  const ordered = [...entries.filter((e) => e.shape.kind === 'scalar'), ...entries.filter((e) => e.shape.kind !== 'scalar')];
  return (
    <dl className={styles.vars} aria-label={labelledBy ? undefined : 'Variables'} aria-labelledby={labelledBy}>
      {ordered.map(({ name, value, shape }) => {
        const before = prev?.[name];
        const changed = prev !== undefined && !sameValue(before, value);
        if (shape.kind === 'scalar') {
          return (
            <div key={name} className={styles.chip} data-var={name} data-changed={on(changed)} data-motion-key={`chip:${name}`} data-motion-value={formatScalar(shape.value)}>
              <dt className={styles.varName}>
                {changed && <span className={styles.changeDot} aria-hidden="true" />}
                {name}
              </dt>
              <dd className={styles.chipValue}>
                {formatScalar(shape.value)}
                {changed && <span className={styles.srOnly}> (changed)</span>}
              </dd>
            </div>
          );
        }
        return (
          <div key={name} className={styles.varBlock} data-var={name} data-kind={shape.kind} data-changed={on(changed)} data-motion-scope={name}>
            <dt className={styles.varName}>
              {changed && <span className={styles.changeDot} aria-hidden="true" />}
              {name}
            </dt>
            <dd className={styles.blockValue}>
              <span className={styles.srOnly}>{describeValue(value)}{changed ? ' (changed)' : ''}</span>
              <Graphic shape={shape} prev={before === undefined ? undefined : toShape(before)} />
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
