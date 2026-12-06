import type { Scalar, VarValue } from './types';

/*
 * Builders for the Variables panel's shapes, plus the pure helpers the panel draws with:
 * normalizing a VarValue to one shape, formatting scalars, and working out what changed since
 * the previous step.
 */

type ArrayOptions = { highlight?: ReadonlyArray<number>; marks?: Readonly<Record<string, number | null | undefined>> };

/** Indexed cells with tinted `highlight` cells and pointer `marks`; marks whose index is null/undefined are left out. */
export function arrayVar(items: ReadonlyArray<Scalar>, { highlight, marks }: ArrayOptions = {}): VarValue {
  const kept = marks
    ? Object.fromEntries(Object.entries(marks).filter((entry): entry is [string, number] => typeof entry[1] === 'number'))
    : undefined;
  return {
    kind: 'array',
    items: [...items],
    ...(highlight && highlight.length > 0 ? { highlight: [...highlight] } : {}),
    ...(kept && Object.keys(kept).length > 0 ? { marks: kept } : {}),
  };
}

/** Front first. */
export const queueVar = (items: ReadonlyArray<Scalar>): VarValue => ({ kind: 'queue', items: [...items] });
/** Bottom first: the last item is the top. */
export const stackVar = (items: ReadonlyArray<Scalar>): VarValue => ({ kind: 'stack', items: [...items] });
/** Front first. */
export const dequeVar = (items: ReadonlyArray<Scalar>): VarValue => ({ kind: 'deque', items: [...items] });
export const pairsVar = (items: ReadonlyArray<readonly [Scalar, Scalar]>): VarValue => ({
  kind: 'pairs',
  items: items.map(([a, b]) => [a, b] as const),
});
export const matrixVar = (rows: ReadonlyArray<ReadonlyArray<Scalar>>, highlight?: ReadonlyArray<readonly [number, number]>): VarValue => ({
  kind: 'matrix',
  rows: rows.map((row) => [...row]),
  ...(highlight && highlight.length > 0 ? { highlight: highlight.map(([r, c]) => [r, c] as const) } : {}),
});

export type Shape =
  | { kind: 'scalar'; value: Scalar }
  | { kind: 'array'; items: ReadonlyArray<Scalar>; highlight: ReadonlyArray<number>; marks: Readonly<Record<string, number>> }
  | { kind: 'queue' | 'stack' | 'deque'; items: ReadonlyArray<Scalar> }
  | { kind: 'pairs'; items: ReadonlyArray<readonly [Scalar, Scalar]> }
  | { kind: 'matrix'; rows: ReadonlyArray<ReadonlyArray<Scalar>>; highlight: ReadonlyArray<readonly [number, number]> };

export function toShape(value: VarValue): Shape {
  if (value === null || typeof value !== 'object') return { kind: 'scalar', value: value as Scalar };
  if (Array.isArray(value)) return { kind: 'array', items: value as ReadonlyArray<Scalar>, highlight: [], marks: {} };
  const shaped = value as Exclude<VarValue, Scalar | ReadonlyArray<Scalar>>;
  switch (shaped.kind) {
    case 'array':
      return { kind: 'array', items: shaped.items, highlight: shaped.highlight ?? [], marks: shaped.marks ?? {} };
    case 'matrix':
      return { kind: 'matrix', rows: shaped.rows, highlight: shaped.highlight ?? [] };
    default:
      return shaped;
  }
}

/** `null` is a dash, ±Infinity is ∞, everything else is its string form. */
export function formatScalar(value: Scalar): string {
  if (value === null) return '-';
  if (value === Infinity) return '∞';
  if (value === -Infinity) return '-∞';
  return String(value);
}

export const formatPair = ([a, b]: readonly [Scalar, Scalar]): string => `(${formatScalar(a)}, ${formatScalar(b)})`;

const sameScalar = (a: Scalar | undefined, b: Scalar | undefined): boolean => Object.is(a, b) || (a === b);

const sameList = <T>(a: ReadonlyArray<T>, b: ReadonlyArray<T>, eq: (x: T, y: T) => boolean): boolean =>
  a.length === b.length && a.every((x, i) => eq(x, b[i]));

const samePair = (a: readonly [Scalar, Scalar], b: readonly [Scalar, Scalar]): boolean => sameScalar(a[0], b[0]) && sameScalar(a[1], b[1]);

/** Deep equality of two values as the panel draws them (a plain array equals the same `kind: 'array'` with no marks). */
export function sameValue(a: VarValue | undefined, b: VarValue | undefined): boolean {
  if (a === undefined || b === undefined) return a === b;
  const x = toShape(a);
  const y = toShape(b);
  if (x.kind !== y.kind) return false;
  switch (x.kind) {
    case 'scalar':
      return sameScalar(x.value, (y as typeof x).value);
    case 'array': {
      const o = y as typeof x;
      const marks = (m: Readonly<Record<string, number>>) => Object.entries(m).sort(([p], [q]) => (p < q ? -1 : p > q ? 1 : 0));
      return sameList(x.items, o.items, sameScalar)
        && sameList(x.highlight, o.highlight, (p, q) => p === q)
        && sameList(marks(x.marks), marks(o.marks), (p, q) => p[0] === q[0] && p[1] === q[1]);
    }
    case 'pairs':
      return sameList(x.items, (y as typeof x).items, samePair);
    case 'matrix': {
      const o = y as typeof x;
      return sameList(x.rows, o.rows, (p, q) => sameList(p, q, sameScalar))
        && sameList(x.highlight, o.highlight, (p, q) => p[0] === q[0] && p[1] === q[1]);
    }
    default:
      return sameList(x.items, (y as typeof x).items, sameScalar);
  }
}

/**
 * Which positions of `items` are new since `prev`: index by index for arrays (a cell whose value
 * differs, or that did not exist), and by count for queues, stacks, deques and pairs, whose items
 * shift as the front is popped (an item is new when it occurs more often than before; among equal
 * items the ones nearest the back count as new). `prev` of another kind marks nothing: the name
 * carries that change.
 */
export function changedCells(shape: Shape, prev: Shape | undefined): Set<number> {
  const out = new Set<number>();
  if (!prev || prev.kind !== shape.kind) return out;
  if (shape.kind === 'array') {
    const before = (prev as typeof shape).items;
    shape.items.forEach((item, i) => {
      if (i >= before.length || !sameScalar(item, before[i])) out.add(i);
    });
    return out;
  }
  if (shape.kind === 'queue' || shape.kind === 'stack' || shape.kind === 'deque' || shape.kind === 'pairs') {
    const key = (item: Scalar | readonly [Scalar, Scalar]): string =>
      Array.isArray(item) ? `p:${formatPair(item as readonly [Scalar, Scalar])}` : `s:${typeof item}:${formatScalar(item as Scalar)}`;
    const left = new Map<string, number>();
    for (const item of (prev as { items: ReadonlyArray<Scalar | readonly [Scalar, Scalar]> }).items) {
      left.set(key(item), (left.get(key(item)) ?? 0) + 1);
    }
    const items = shape.items as ReadonlyArray<Scalar | readonly [Scalar, Scalar]>;
    // Front items claim the old copies first, so the surplus (the new ones) sits toward the back.
    items.forEach((item, i) => {
      const k = key(item);
      const count = left.get(k) ?? 0;
      if (count > 0) left.set(k, count - 1);
      else out.add(i);
    });
    return out;
  }
  return out;
}

/** Changed [row, col] cells of a matrix, as "r,c" keys. */
export function changedMatrixCells(shape: Shape, prev: Shape | undefined): Set<string> {
  const out = new Set<string>();
  if (shape.kind !== 'matrix' || !prev || prev.kind !== 'matrix') return out;
  shape.rows.forEach((row, r) => row.forEach((cell, c) => {
    const before = prev.rows[r];
    if (!before || c >= before.length || !sameScalar(cell, before[c])) out.add(`${r},${c}`);
  }));
  return out;
}

/** Plain-text form for screen readers and copy: `[1, 2, -]`, `front [(0,0), (0,1)] back`, … */
export function describeValue(value: VarValue): string {
  const shape = toShape(value);
  const list = (items: ReadonlyArray<Scalar>) => `[${items.map(formatScalar).join(', ')}]`;
  switch (shape.kind) {
    case 'scalar':
      return formatScalar(shape.value);
    case 'array': {
      const marks = Object.entries(shape.marks).map(([name, i]) => `${name} = ${i}`);
      return list(shape.items) + (marks.length > 0 ? ` (${marks.join(', ')})` : '');
    }
    case 'queue':
    case 'deque':
      return shape.items.length === 0 ? 'empty' : `front ${list(shape.items)} back`;
    case 'stack':
      return shape.items.length === 0 ? 'empty' : `bottom ${list(shape.items)} top`;
    case 'pairs':
      return `[${shape.items.map(formatPair).join(', ')}]`;
    case 'matrix':
      return shape.rows.map((row) => list(row)).join(', ');
    default:
      return '';
  }
}
