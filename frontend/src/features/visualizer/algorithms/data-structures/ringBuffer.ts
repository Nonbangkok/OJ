import type { AlgorithmModule, ParseError, Step, VarValue } from '../../types';
import { lineFinder } from '../../codeLines';
import { byLine, parseIntStrict, splitLines, tokens } from '../../parseUtil';
import BufferRenderer, { MAX_CAP, type BufferCell, type BufferMark, type BufferPanel, type BufferView, type CellState } from '../../renderers/data-structures/BufferRenderer';
import { arrayVar } from '../../varShapes';
import { grownCap, marksAt, withTraceSize } from './vecSim';

export type { BufferView };

export interface RingInput {
  ops: ({ kind: 'push'; x: number } | { kind: 'pop' })[];
}

const LIMITS = { ops: 30, x: { min: -999, max: 999 } };

// Copied from CP-Author/header-problems/lib/queue.h (the fields including aux, the default constructor, expand with
// its mFront = 0, ensureCapacity), trimmed to what a run touches (no copy constructor, destructor or empty / size).
// push and pop are copied verbatim from hp_que01_at/meta.json "declarations" (each marked above it). The
// `namespace CP { class queue { ... } }` frame and main are a wrapper added here.
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

namespace CP {
template <typename T>
class queue
{
protected:
  T *mData;
  size_t mCap;
  size_t mSize;
  size_t mFront;
  int aux;

  void expand(size_t capacity)
  {
    T *arr = new T[capacity]();
    for (size_t i = 0; i < mSize; i++)
    {
      arr[i] = mData[(mFront + i) % mCap];
    }
    delete[] mData;
    mData = arr;
    mCap = capacity;
    mFront = 0;
  }

  void ensureCapacity(size_t capacity)
  {
    if (capacity > mCap)
    {
      size_t s = (capacity > 2 * mCap) ? capacity : 2 * mCap;
      expand(s);
    }
  }

public:
  queue() : mData(new T[1]()), mCap(1), mSize(0), mFront(0), aux(0) {}

  // จาก hp_que01_at/meta.json (declarations)
  void push(const T &element)
  {
    ensureCapacity(mSize + 1);
    mData[(mFront + mSize) % mCap] = element;
    mSize++;
  }

  // จาก hp_que01_at/meta.json (declarations)
  void pop()
  {
    mFront = (mFront + 1) % mCap;
    mSize--;
  }
};
}  // namespace CP

int main()
{
  CP::queue<int> q;
  string op;
  while (cin >> op)
  {
    if (op == "push")
    {
      int x;
      cin >> x;
      q.push(x);
    }
    else
    {
      q.pop();
    }
  }
}`;

const at = lineFinder(code, 'ring buffer');
const L = (() => {
  const expandFn = at('void expand(size_t capacity)');
  const ensureFn = at('void ensureCapacity(size_t capacity)');
  const pushFn = at('void push(const T &element)');
  const popFn = at('void pop()');
  const mainFn = at('int main()');
  return {
    expandNew: at('T *arr = new T[capacity]();', expandFn),
    expandFor: at('for (size_t i = 0; i < mSize; i++)', expandFn),
    expandCopy: at('arr[i] = mData[(mFront + i) % mCap];', expandFn),
    expandDelete: at('delete[] mData;', expandFn),
    expandData: at('mData = arr;', expandFn),
    expandCap: at('mCap = capacity;', expandFn),
    expandFront: at('mFront = 0;', expandFn),
    ensureIf: at('if (capacity > mCap)', ensureFn),
    ensureS: at('size_t s = (capacity > 2 * mCap) ? capacity : 2 * mCap;', ensureFn),
    ensureCall: at('expand(s);', ensureFn),
    ctor: at('queue() : mData(new T[1]()), mCap(1), mSize(0), mFront(0), aux(0) {}'),
    decl: at('CP::queue<int> q;', mainFn),
    pushEnsure: at('ensureCapacity(mSize + 1);', pushFn),
    pushStore: at('mData[(mFront + mSize) % mCap] = element;', pushFn),
    pushSize: at('mSize++;', pushFn),
    popFront: at('mFront = (mFront + 1) % mCap;', popFn),
    popSize: at('mSize--;', popFn),
    mainPush: at('if (op == "push")', mainFn),
    mainPushCall: at('q.push(x);', mainFn),
    mainPopCall: at('q.pop();', mainFn),
  };
})();

function parse(text: string) {
  const lines = splitLines(text);
  if (lines.length === 0) {
    return { ok: false as const, errors: [{ line: 1, message: 'Enter at least one operation: "push x" or "pop", one per line.' }] };
  }
  const errors: ParseError[] = [];
  const ops: RingInput['ops'] = [];
  let size = 0;
  let cap = 1;
  lines.forEach((line, i) => {
    const lineNo = i + 1;
    if (lineNo > LIMITS.ops) {
      if (lineNo === LIMITS.ops + 1) errors.push({ line: lineNo, message: `At most ${LIMITS.ops} operations are allowed.` });
      return;
    }
    const t = tokens(line);
    if (t.length === 0) {
      errors.push({ line: lineNo, message: 'Blank line: write "push x" or "pop".' });
    } else if (t[0] === 'push') {
      const x = t.length === 2 ? parseIntStrict(t[1], LIMITS.x) : null;
      if (x === null) errors.push({ line: lineNo, message: `"push x" needs one integer x between ${LIMITS.x.min} and ${LIMITS.x.max}.` });
      else if (grownCap(cap, size + 1) > MAX_CAP) errors.push({ line: lineNo, message: `The queue can hold at most ${MAX_CAP} elements.` });
      else {
        cap = grownCap(cap, size + 1);
        size++;
        ops.push({ kind: 'push', x });
      }
    } else if (t[0] === 'pop') {
      if (t.length !== 1) errors.push({ line: lineNo, message: '"pop" takes no argument.' });
      else if (size === 0) errors.push({ line: lineNo, message: 'pop on an empty queue: push something first.' });
      else {
        size--;
        ops.push({ kind: 'pop' });
      }
    } else {
      errors.push({ line: lineNo, message: 'Each line must be "push x" or "pop".' });
    }
  });
  if (errors.length > 0) return { ok: false as const, errors: byLine(errors) };
  return { ok: true as const, value: { ops } };
}

interface Q {
  data: (number | null)[];
  cap: number;
  size: number;
  front: number;
}

function trace({ ops }: RingInput): Step<BufferView>[] {
  const q: Q = { data: [null], cap: 1, size: 0, front: 0 };
  const steps: Step<BufferView>[] = [];
  let opText = 'start';

  /** Slot i is in the queue when it lies within mSize slots after mFront (going round). */
  const cells = (data: ReadonlyArray<number | null>, isUsed: (i: number) => boolean, states: Readonly<Record<number, CellState>> = {}): BufferCell[] =>
    data.map((value, i) => ({ value, state: states[i] ?? (isUsed(i) ? 'used' : 'spare') }));
  const inQueue = (i: number) => (i - q.front + q.cap) % q.cap < q.size;
  const ringMarks = (): BufferMark[] =>
    marksAt(q.data.length, { front: q.front, back: q.size > 0 ? (q.front + q.size - 1) % q.cap : null });
  const main = (states: Record<number, CellState> = {}): BufferPanel => ({ name: 'mData', cells: cells(q.data, inQueue, states), marks: ringMarks() });

  const emit = (line: number[], narration: string, panels: BufferPanel[], vars: Record<string, VarValue> = {}) =>
    steps.push({
      line,
      narration,
      vars: {
        mFront: q.front,
        mSize: q.size,
        mCap: q.cap,
        mData: arrayVar(q.data.map((v) => v ?? 0), { marks: Object.fromEntries((panels[0]?.marks ?? []).map((m) => [m.name, m.index])) }),
        aux: 0,
        ...vars,
      },
      view: {
        layout: 'ring',
        panels: panels.map((p) => ({ ...p, cells: p.cells.map((c) => ({ ...c })), marks: p.marks?.map((m) => ({ ...m })) })),
        facts: [{ label: 'mFront', value: q.front }, { label: 'mSize', value: q.size }, { label: 'mCap', value: q.cap }],
        held: null,
        op: opText,
      },
    });

  /** ensureCapacity(capacity), from `if (capacity > mCap)` on. expand reads the queue in order and restarts it at slot 0. */
  function ensureCapacitySteps(capacity: number) {
    const grow = capacity > q.cap;
    emit(
      [L.ensureIf],
      grow
        ? `capacity (${capacity}) มากกว่า mCap (${q.cap}) แปลว่าที่ว่างไม่พอ ต้องขยาย`
        : `capacity (${capacity}) ไม่เกิน mCap (${q.cap}) ที่ว่างพอแล้ว ไม่ต้องขยาย`,
      [main()],
      { capacity, 'capacity > mCap': grow },
    );
    if (!grow) return;
    const s = capacity > 2 * q.cap ? capacity : 2 * q.cap;
    emit([L.ensureS], `s = ${s}: ขยายเป็นสองเท่าของ mCap (2 * ${q.cap})`, [main()], { capacity, s });
    emit([L.ensureCall], `เรียก expand(${s}) ข้างในพารามิเตอร์ capacity คือ ${s}`, [main()], { capacity: s, s });

    const old = q.data;
    const arr: (number | null)[] = Array<number | null>(s).fill(null);
    const pair = (i: number | null, copied: number, oldNote?: string): BufferPanel[] => [
      {
        name: 'mData',
        note: oldNote,
        cells: cells(old, oldNote ? () => false : inQueue, i === null ? {} : { [(q.front + i) % q.cap]: 'read' }),
        marks: marksAt(old.length, { front: q.front, src: i === null ? null : (q.front + i) % q.cap }),
      },
      { name: 'arr', cells: cells(arr, (k) => k < copied, i === null ? {} : { [i]: 'write' }), marks: marksAt(s, { i }) },
    ];
    const arrVar = (): VarValue => arrayVar(arr.map((v) => v ?? 0));
    emit(
      [L.expandNew],
      `new T[${s}]() จองอาเรย์ใหม่ ${s} ช่อง ทุกช่องเริ่มเป็น 0 แต่ยังไม่ใช่ข้อมูลจริง วงเก่ายังอยู่ครบ`,
      pair(null, 0),
      { capacity: s, arr: arrVar() },
    );
    if (q.size === 0) emit([L.expandFor], 'mSize = 0 ลูปคัดลอกไม่ทำงาน ไม่มีอะไรให้ย้าย', pair(null, 0), { capacity: s, arr: arrVar() });
    for (let i = 0; i < q.size; i++) {
      const src = (q.front + i) % q.cap;
      arr[i] = old[src];
      emit(
        [L.expandFor, L.expandCopy],
        `i = ${i}: arr[${i}] = mData[(mFront + i) % mCap] = mData[(${q.front} + ${i}) % ${q.cap}] = mData[${src}] คัดลอก ${old[src]} (ตัวที่ ${i} ของคิว) ไปช่อง ${i} ของอาเรย์ใหม่${q.front + i >= q.cap ? ' (ตรงนี้วนรอบวงมาแล้ว)' : ''}`,
        pair(i, i + 1),
        { capacity: s, i, arr: arrVar() },
      );
    }
    emit([L.expandDelete], 'delete[] mData คืนวงเก่า ข้อมูลทั้งหมดอยู่ใน arr แล้ว เรียงตามลำดับของคิวตั้งแต่ช่อง 0', pair(null, q.size, 'delete[]-ed'), { capacity: s, arr: arrVar() });
    q.data = arr;
    // Between the lines mData is the new array but mCap and mFront still have their old values.
    emit(
      [L.expandData],
      `mData = arr ให้ mData ชี้ไปที่อาเรย์ใหม่ (mCap ยังเป็น ${q.cap} และ mFront ยังเป็น ${q.front} อยู่ จะแก้ในสองบรรทัดถัดไป)`,
      [{ name: 'mData', note: '= arr', cells: cells(arr, (k) => k < q.size), marks: marksAt(s, { front: q.front }) }],
      { capacity: s },
    );
    q.cap = s;
    emit(
      [L.expandCap],
      `mCap = ${s} ตอนนี้อาเรย์จุได้ ${s} ช่อง แต่ mFront ยังเป็น ${q.front} ถ้าไม่แก้ ตำแหน่งตัวหน้าจะผิด`,
      [{ name: 'mData', cells: cells(arr, (k) => k < q.size), marks: marksAt(s, { front: q.front }) }],
      { capacity: s },
    );
    q.front = 0;
    emit(
      [L.expandFront],
      'mFront = 0 คิวถูกเรียงตรงตั้งแต่ช่อง 0 ในอาเรย์ใหม่ทุกครั้งที่ขยาย ไม่ว่าเดิมจะวนรอบวงมาแล้วหรือไม่',
      [main()],
      { capacity: s },
    );
  }

  emit(
    [L.decl, L.ctor],
    'เริ่มจากคิวว่าง: จองอาเรย์ 1 ช่อง (mCap = 1) mFront = 0 mSize = 0 มองอาเรย์เป็นวงกลม ช่องถัดจาก mCap - 1 วนกลับไปที่ 0',
    [main()],
  );

  for (const op of ops) {
    if (op.kind === 'push') {
      opText = `push ${op.x}`;
      emit([L.mainPush, L.mainPushCall], `${opText}: เรียก q.push(${op.x}) ตอนนี้ mFront = ${q.front} mSize = ${q.size} mCap = ${q.cap}`, [main()], { x: op.x });
      emit([L.pushEnsure], `ขอที่ก่อนเขียนเสมอ ensureCapacity(mSize + 1) = ensureCapacity(${q.size + 1})`, [main()], { x: op.x });
      ensureCapacitySteps(q.size + 1);
      const slot = (q.front + q.size) % q.cap;
      q.data[slot] = op.x;
      emit(
        [L.pushStore],
        `mData[(mFront + mSize) % mCap] = mData[(${q.front} + ${q.size}) % ${q.cap}] = mData[${slot}] เขียน ${op.x} ลงช่องว่างถัดจากตัวท้าย${q.front + q.size >= q.cap ? ' (เกินท้ายอาเรย์เลยวนกลับมาต้นอาเรย์)' : ''}`,
        [main({ [slot]: 'write' })],
        { x: op.x },
      );
      q.size++;
      emit([L.pushSize], `mSize++ เป็น ${q.size} ตัวท้ายของคิวคือช่อง ${slot}`, [main()], { x: op.x });
    } else {
      const frontValue = q.data[q.front];
      opText = 'pop';
      emit([L.mainPopCall], `pop: เรียก q.pop() จะเอาตัวหน้า (ช่อง ${q.front} ค่า ${frontValue}) ออก ไม่ต้องย้ายข้อมูลเลย`, [main({ [q.front]: 'read' })]);
      const old = q.front;
      q.front = (q.front + 1) % q.cap;
      emit(
        [L.popFront],
        `mFront = (mFront + 1) % mCap = (${old} + 1) % ${q.cap} = ${q.front} เลื่อนจุดเริ่มต้นแทนการเลื่อนข้อมูล${q.front === 0 && q.cap > 1 ? ' (ถึงท้ายอาเรย์แล้ววนกลับมาที่ 0)' : ''}`,
        [main()],
        { oldFront: old },
      );
      q.size--;
      emit(
        [L.popSize],
        `mSize-- เป็น ${q.size} ค่า ${frontValue} ในช่อง ${old} ไม่นับเป็นข้อมูลแล้ว แต่ยังค้างอยู่ (วาดจางเป็นเส้นประ) push ที่วนมาถึงช่องนี้จะเขียนทับ${q.size === 0 ? ' คิวว่างแล้ว' : ''}`,
        [main()],
      );
    }
  }
  return withTraceSize(steps);
}

const ringBuffer: AlgorithmModule<RingInput, BufferView> = {
  code,
  inputFormat:
    'One operation per line: "push x" (integer x from -999 to 999) or "pop". At most 30 operations, at most 16 elements (the capacity doubles, so it never passes 16), and pop needs a non-empty queue.',
  options: [],
  examples: [
    { name: 'Wrap around, then expand', input: 'push 5\npush 6\npop\npush 7\npush 8' },
    { name: 'Fill, drain and refill a 4-slot ring', input: 'push 1\npush 2\npush 3\npop\npop\npush 4\npush 5\npush 6\npop' },
    { name: 'A queue that never grows keeps circling', input: 'push 4\npush 8\npop\npush 15\npop\npush 16\npop\npush 23\npop' },
  ],
  parse,
  trace,
  Renderer: BufferRenderer,
};

export default ringBuffer;
