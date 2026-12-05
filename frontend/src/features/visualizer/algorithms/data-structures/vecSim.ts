import { bufferLayoutSize, type BufferCell, type BufferMark, type BufferPanel, type BufferView, type CellState } from '../../renderers/data-structures/BufferRenderer';
import type { Step, VarValue } from '../../types';
import { arrayVar } from '../../varShapes';

/** The array under a CP:: container: what `new T[cap]()` holds, with `null` for a slot never written (it reads as 0). */
export interface Vec {
  data: (number | null)[];
  size: number;
  cap: number;
}

/** View only: records on every step the largest drawing the trace needs, so the drawing's scale holds when the capacity grows. */
export function withTraceSize(steps: Step<BufferView>[]): Step<BufferView>[] {
  let width = 0;
  let height = 0;
  let sideWidth = 0;
  let sideHeight = 0;
  for (const step of steps) {
    const size = bufferLayoutSize(step.view);
    width = Math.max(width, size.width);
    height = Math.max(height, size.height);
    const next = bufferLayoutSize(step.view, true);
    sideWidth = Math.max(sideWidth, next.width);
    sideHeight = Math.max(sideHeight, next.height);
  }
  const side = steps.some((step) => step.view.layout === 'grid' && step.view.panels.length > 1) ? { width: sideWidth, height: sideHeight } : undefined;
  for (const step of steps) step.view.size = { width, height, side };
  return steps;
}

export const newVec = (): Vec => ({ data: [null], size: 0, cap: 1 });

/** What ensureCapacity(capacity) leaves mCap at (the lesson's rule: double, or the asked size if that is more). */
export const grownCap = (cap: number, capacity: number): number => (capacity > cap ? (capacity > 2 * cap ? capacity : 2 * cap) : cap);

/** Cells below `size` are live elements, the rest are spare (a spare slot may still show a stale value). */
export function cellsOf(data: ReadonlyArray<number | null>, size: number, states: Readonly<Record<number, CellState>> = {}): BufferCell[] {
  return data.map((value, i) => ({ value, state: states[i] ?? (i < size ? 'used' : 'spare') }));
}

export const marksAt = (len: number, marks: Record<string, number | null>): BufferMark[] =>
  Object.entries(marks)
    .filter((e): e is [string, number] => e[1] !== null && e[1] >= 0 && e[1] < len)
    .map(([name, index]) => ({ name, index }));

/** (line numbers, Thai narration, the panels to draw, extra variables of that line) */
export type Emit = (line: number[], narration: string, panels: BufferPanel[], vars?: Record<string, VarValue>) => void;

/** The variables every step of a vector-like trace reports: the real array (zeros where never written) with the panel's marks. */
export function standardVars(vec: Vec, panels: BufferPanel[]): Record<string, VarValue> {
  const marks = Object.fromEntries((panels[0]?.marks ?? []).map((m) => [m.name, m.index]));
  return {
    mSize: vec.size,
    mCap: vec.cap,
    mData: arrayVar(vec.data.map((v) => v ?? 0), { marks }),
  };
}

export interface EnsureLines {
  ensureIf: number;
  ensureS: number;
  ensureCall: number;
  expandNew: number;
  expandFor: number;
  expandCopy: number;
  expandDelete: number;
  expandData: number;
  expandCap: number;
}

/** Finds the expand / ensureCapacity lines (copied from vector.h, same in stack.h) in a module's code. */
export function findEnsureLines(at: (needle: string, from?: number) => number): EnsureLines {
  const expandFn = at('void expand(size_t capacity)');
  const ensureFn = at('void ensureCapacity(size_t capacity)');
  return {
    expandNew: at('T *arr = new T[capacity]();', expandFn),
    expandFor: at('for (size_t i = 0; i < mSize; i++)', expandFn),
    expandCopy: at('arr[i] = mData[i];', expandFn),
    expandDelete: at('delete[] mData;', expandFn),
    expandData: at('mData = arr;', expandFn),
    expandCap: at('mCap = capacity;', expandFn),
    ensureIf: at('if (capacity > mCap)', ensureFn),
    ensureS: at('size_t s = (capacity > 2 * mCap) ? capacity : 2 * mCap;', ensureFn),
    ensureCall: at('expand(s);', ensureFn),
  };
}

/** expand and ensureCapacity verbatim from CP-Author/header-problems/lib/vector.h (identical in stack.h), indented one level for a class body. */
export const ENSURE_CODE = String.raw`  void expand(size_t capacity)
  {
    T *arr = new T[capacity]();
    for (size_t i = 0; i < mSize; i++)
    {
      arr[i] = mData[i];
    }
    delete[] mData;
    mData = arr;
    mCap = capacity;
  }

  void ensureCapacity(size_t capacity)
  {
    if (capacity > mCap)
    {
      size_t s = (capacity > 2 * mCap) ? capacity : 2 * mCap;
      expand(s);
    }
  }`;

/**
 * The steps inside ensureCapacity(capacity), from `if (capacity > mCap)` on. `vec` is updated as the code would
 * (new array, new mCap), so the caller's emit reads the live state. `marks` are the pointers of the main panel.
 */
export function ensureCapacitySteps(vec: Vec, capacity: number, L: EnsureLines, emit: Emit, marks: BufferMark[]): void {
  const main = (states: Record<number, CellState> = {}): BufferPanel => ({ name: 'mData', cells: cellsOf(vec.data, vec.size, states), marks });
  const grow = capacity > vec.cap;
  emit(
    [L.ensureIf],
    grow
      ? `capacity (${capacity}) มากกว่า mCap (${vec.cap}) แปลว่าที่ว่างไม่พอ ต้องขยายอาเรย์`
      : `capacity (${capacity}) ไม่เกิน mCap (${vec.cap}) ที่ว่างพอแล้ว ไม่ต้องขยายและไม่ต้อง copy อะไรเลย`,
    [main()],
    { capacity, 'capacity > mCap': grow },
  );
  if (!grow) return;

  const s = capacity > 2 * vec.cap ? capacity : 2 * vec.cap;
  const doubled = capacity <= 2 * vec.cap;
  emit(
    [L.ensureS],
    doubled
      ? `s = ${s}: ขยายเป็นสองเท่าของ mCap (2 * ${vec.cap}) เพราะสองเท่าก็พอสำหรับ capacity = ${capacity}`
      : `s = ${s}: capacity (${capacity}) มากกว่าสองเท่าของ mCap (${2 * vec.cap}) เลยขยายตามที่ขอ`,
    [main()],
    { capacity, s },
  );
  emit([L.ensureCall], `เรียก expand(${s}) ข้างในพารามิเตอร์ capacity คือ ${s}`, [main()], { capacity: s, s });

  const old = vec.data;
  const arr: (number | null)[] = Array<number | null>(s).fill(null);
  const pair = (i: number | null, copied: number, oldNote?: string): BufferPanel[] => [
    {
      name: 'mData',
      note: oldNote,
      cells: cellsOf(old, vec.size, i === null ? {} : { [i]: 'read' }).map((c) => (oldNote ? { ...c, state: 'spare' as const } : c)),
      marks: marksAt(old.length, { i }),
    },
    { name: 'arr', cells: cellsOf(arr, copied, i === null ? {} : { [i]: 'write' }), marks: marksAt(s, { i }) },
  ];
  const arrVar = (): VarValue => arrayVar(arr.map((v) => v ?? 0));
  emit(
    [L.expandNew],
    `new T[${s}]() จองอาเรย์ใหม่ ${s} ช่องบน heap ทุกช่องเริ่มเป็น 0 แต่ยังไม่ใช่ข้อมูลจริง อาเรย์เก่ายังอยู่ครบ`,
    pair(null, 0),
    { capacity: s, arr: arrVar() },
  );
  if (vec.size === 0) {
    emit([L.expandFor], `mSize = 0 ลูปคัดลอกเลยไม่ทำงาน ไม่มีอะไรให้ย้าย`, pair(null, 0), { capacity: s, arr: arrVar() });
  }
  for (let i = 0; i < vec.size; i++) {
    arr[i] = old[i];
    emit(
      [L.expandFor, L.expandCopy],
      `i = ${i}: arr[${i}] = mData[${i}] คัดลอก ${old[i]} จากอาเรย์เก่าไปช่องเดียวกันในอาเรย์ใหม่ (ย้ายแล้ว ${i + 1} จาก ${vec.size} ตัว)`,
      pair(i, i + 1),
      { capacity: s, i, arr: arrVar() },
    );
  }
  emit(
    [L.expandDelete],
    `delete[] mData คืนอาเรย์เก่าให้ระบบ ข้อมูลทั้งหมดอยู่ใน arr แล้ว`,
    pair(null, vec.size, 'delete[]-ed'),
    { capacity: s, arr: arrVar() },
  );
  vec.data = arr;
  emit(
    [L.expandData],
    `mData = arr ให้ mData ชี้ไปที่อาเรย์ใหม่ (mCap ยังเป็น ${vec.cap} อยู่ จะอัปเดตบรรทัดถัดไป)`,
    [{ name: 'mData', note: '= arr', cells: cellsOf(arr, vec.size), marks: [] }],
    { capacity: s },
  );
  vec.cap = s;
  emit([L.expandCap], `mCap = ${s} ตอนนี้อาเรย์จุได้ ${s} ช่อง ใช้อยู่ ${vec.size} ช่อง`, [main()], { capacity: s });
}
