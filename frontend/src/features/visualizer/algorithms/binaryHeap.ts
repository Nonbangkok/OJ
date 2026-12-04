import type { AlgorithmModule, Options, ParseError, Step } from '../types';
import { lineFinder } from '../codeLines';
import { arrayVar } from '../varShapes';
import { parseIntStrict, splitLines, tokens } from '../parseUtil';
import TreeRenderer, { type HeapView } from '../renderers/TreeRenderer';

export type { HeapView };

export interface HeapInput {
  ops: ({ kind: 'push'; x: number } | { kind: 'pop' })[];
  /** true = max-heap (std::less), false = min-heap (std::greater). */
  max: boolean;
}

const LIMITS = {
  ops: 40,
  size: 31,
  x: { min: -999, max: 999 },
};

// Copied verbatim from CP-Author/header-problems/lib/priority_queue.h (the same source the lesson's fixUp comes from):
// the fields, expand, ensureCapacity, fixUp, fixDown, the default constructor, push and pop (the copy constructor,
// destructor, operator=, empty / size / top are left out), each method under its own `// จาก lib/priority_queue.h`
// line, shifted left one indent level because they sit directly in the class here. The lesson itself has only the
// fixUp snippet (no complete program), so the library header is the source. Wrapper, not from the library (every
// line that is not copied): `#include <bits/stdc++.h>`, `using namespace std;`, `namespace CP {` and its closing
// `}  // namespace CP`, the `template <typename T, typename Comp = std::less<T>>` and `class priority_queue` header
// lines with the `{` and the closing `};`, the `protected:` and `public:` labels, the blank lines, every
// `// จาก lib/priority_queue.h` comment, this top comment, and all of main.
// The Comp argument in main is the only line the `order` option changes.
const codeTemplate = String.raw`#include <bits/stdc++.h>
using namespace std;

namespace CP {
template <typename T, typename Comp = std::less<T>>
class priority_queue
{
protected:
  T *mData;
  size_t mCap;
  size_t mSize;
  Comp mLess;

  // จาก lib/priority_queue.h
  void expand(size_t capacity)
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

  // จาก lib/priority_queue.h
  void ensureCapacity(size_t capacity)
  {
    if (capacity > mCap)
    {
      size_t s = (capacity > 2 * mCap) ? capacity : 2 * mCap;
      expand(s);
    }
  }

  // จาก lib/priority_queue.h
  void fixUp(size_t idx)
  {
    T tmp = mData[idx];
    while (idx > 0)
    {
      size_t p = (idx - 1) / 2;
      if (mLess(tmp, mData[p]))
        break;
      mData[idx] = mData[p];
      idx = p;
    }
    mData[idx] = tmp;
  }

  // จาก lib/priority_queue.h
  void fixDown(size_t idx)
  {
    T tmp = mData[idx];
    size_t c;
    while ((c = 2 * idx + 1) < mSize)
    {
      if (c + 1 < mSize && mLess(mData[c], mData[c + 1]))
        c++;
      if (mLess(mData[c], tmp))
        break;
      mData[idx] = mData[c];
      idx = c;
    }
    mData[idx] = tmp;
  }

public:
  // จาก lib/priority_queue.h (default constructor)
  priority_queue(const Comp &c = Comp())
      : mData(new T[1]()), mCap(1), mSize(0), mLess(c) {}

  // จาก lib/priority_queue.h
  void push(const T &element)
  {
    ensureCapacity(mSize + 1);
    mData[mSize] = element;
    mSize++;
    fixUp(mSize - 1);
  }

  // จาก lib/priority_queue.h
  void pop()
  {
    if (mSize == 0)
      throw std::out_of_range("index out of range");
    mData[0] = mData[mSize - 1];
    mSize--;
    fixDown(0);
  }
};
}  // namespace CP

int main() {
  @@COMP@@
  string op;
  while (cin >> op) {
    if (op == "push") {
      int x;
      cin >> x;
      pq.push(x);
    } else {
      pq.pop();
    }
  }
}`;

const buildCode = (max: boolean): string =>
  codeTemplate.replace(
    '@@COMP@@',
    max
      ? 'CP::priority_queue<int, std::less<int>> pq;     // max-heap: ตัวใหญ่สุดอยู่ราก'
      : 'CP::priority_queue<int, std::greater<int>> pq;  // min-heap: ตัวเล็กสุดอยู่ราก',
  );

const code = buildCode(true);
const lineOf = lineFinder(code, 'binary heap');

const L = (() => {
  const fixUp = lineOf('void fixUp(size_t idx)');
  const fixDown = lineOf('void fixDown(size_t idx)');
  const push = lineOf('void push(const T &element)');
  const pop = lineOf('void pop()');
  const mainFn = lineOf('int main()');
  return {
    decl: lineOf('pq;', mainFn),
    ctor: lineOf(': mData(new T[1]()), mCap(1), mSize(0), mLess(c) {}'),
    ensure: lineOf('ensureCapacity(mSize + 1);', push),
    popGuard: lineOf('if (mSize == 0)', pop),
    // fixUp
    upTmp: lineOf('T tmp = mData[idx];', fixUp),
    upWhile: lineOf('while (idx > 0)', fixUp),
    upParent: lineOf('size_t p = (idx - 1) / 2;', fixUp),
    upIf: lineOf('if (mLess(tmp, mData[p]))', fixUp),
    upBreak: lineOf('break;', fixUp),
    upPull: lineOf('mData[idx] = mData[p];', fixUp),
    upMove: lineOf('idx = p;', fixUp),
    upWrite: lineOf('mData[idx] = tmp;', fixUp),
    // fixDown
    downTmp: lineOf('T tmp = mData[idx];', fixDown),
    downWhile: lineOf('while ((c = 2 * idx + 1) < mSize)', fixDown),
    downPick: lineOf('if (c + 1 < mSize && mLess(mData[c], mData[c + 1]))', fixDown),
    downInc: lineOf('c++;', fixDown),
    downIf: lineOf('if (mLess(mData[c], tmp))', fixDown),
    downBreak: lineOf('break;', fixDown),
    downPull: lineOf('mData[idx] = mData[c];', fixDown),
    downMove: lineOf('idx = c;', fixDown),
    downWrite: lineOf('mData[idx] = tmp;', fixDown),
    // push / pop
    pushStore: lineOf('mData[mSize] = element;', push),
    pushSize: lineOf('mSize++;', push),
    pushCall: lineOf('fixUp(mSize - 1);', push),
    popMove: lineOf('mData[0] = mData[mSize - 1];', pop),
    popSize: lineOf('mSize--;', pop),
    popCall: lineOf('fixDown(0);', pop),
    // main
    mainPush: lineOf('if (op == "push")', mainFn),
    mainPushCall: lineOf('pq.push(x);', mainFn),
    mainPopCall: lineOf('pq.pop();', mainFn),
  };
})();

function parse(text: string, options: Options) {
  const max = options.order !== 'min';
  const lines = splitLines(text);
  if (lines.length === 0) {
    return { ok: false as const, errors: [{ line: 1, message: 'Enter at least one operation: "push x" or "pop", one per line.' }] };
  }
  const errors: ParseError[] = [];
  const ops: HeapInput['ops'] = [];
  let size = 0;
  lines.forEach((line, i) => {
    const lineNo = i + 1;
    if (lineNo > LIMITS.ops) {
      // One error is enough; the rest of the text is not judged.
      if (lineNo === LIMITS.ops + 1) errors.push({ line: lineNo, message: `At most ${LIMITS.ops} operations are allowed.` });
      return;
    }
    const t = tokens(line);
    if (t.length === 0) {
      errors.push({ line: lineNo, message: 'Blank line: write "push x" or "pop".' });
    } else if (t[0] === 'push') {
      const x = t.length === 2 ? parseIntStrict(t[1], LIMITS.x) : null;
      if (x === null) {
        errors.push({ line: lineNo, message: `"push x" needs one integer x between ${LIMITS.x.min} and ${LIMITS.x.max}.` });
      } else if (size >= LIMITS.size) {
        errors.push({ line: lineNo, message: `The heap can hold at most ${LIMITS.size} elements (pop something first).` });
      } else {
        size++;
        ops.push({ kind: 'push', x });
      }
    } else if (t[0] === 'pop') {
      if (t.length !== 1) {
        errors.push({ line: lineNo, message: '"pop" takes no argument.' });
      } else if (size === 0) {
        errors.push({ line: lineNo, message: 'pop on an empty heap: push something first.' });
      } else {
        size--;
        ops.push({ kind: 'pop' });
      }
    } else {
      errors.push({ line: lineNo, message: 'Each line must be "push x" or "pop".' });
    }
  });
  if (errors.length > 0) return { ok: false as const, errors };
  return { ok: true as const, value: { ops, max } };
}

function trace(input: HeapInput): Step<HeapView>[] {
  const { ops, max } = input;
  const mLess = (a: number, b: number): boolean => (max ? a < b : a > b);
  const orderTh = max ? 'std::less (max-heap)' : 'std::greater (min-heap)';

  // The slots array keeps one size for the whole trace so the drawing does not move.
  let live = 0;
  let peak = 1;
  for (const op of ops) {
    live += op.kind === 'push' ? 1 : -1;
    peak = Math.max(peak, live);
  }

  const data: (number | null)[] = Array<number | null>(peak).fill(null);
  let size = 0;
  let cap = 1; // mCap: the constructor gives 1, ensureCapacity doubles it (or jumps to the size asked for)
  let gap: number | null = null;
  let tmp: number | null = null;
  const steps: Step<HeapView>[] = [];

  const emit = (
    line: number[],
    narration: string,
    opText: string,
    extra: Step<HeapView>['vars'] = {},
    compare: [number, number] | null = null,
  ) =>
    steps.push({
      line,
      narration,
      vars: {
        ...extra,
        mSize: size,
        mCap: cap,
        // The gap (an empty slot) draws as a dash; idx and the parent p / child c point at their cells.
        mData: arrayVar(data.slice(0, size), {
          marks: Object.fromEntries((['idx', 'p', 'c'] as const).map((k) => [k, typeof extra[k] === 'number' ? extra[k] : null])),
        }),
        tmp,
      },
      view: { slots: [...data], size, gap, tmp, compare, op: opText },
    });

  emit(
    [L.decl, L.ctor],
    `เริ่มจากฮีปว่าง mSize = 0 mCap = 1 (constructor จองอาเรย์ไว้ 1 ช่อง) ใช้ Comp = ${orderTh} ${max ? 'ตัวที่ใหญ่สุดสำคัญที่สุดและอยู่ที่ราก' : 'ตัวที่เล็กสุดสำคัญที่สุดและอยู่ที่ราก'} การเทียบทุกครั้งผ่าน mLess(a, b) ซึ่งจริงเมื่อ a สำคัญน้อยกว่า b`,
    'start',
  );

  for (const op of ops) {
    if (op.kind === 'push') {
      const opText = `push ${op.x}`;
      const need = size + 1;
      const grew = need > cap;
      const oldCap = cap;
      if (grew) cap = Math.max(need, 2 * cap);
      data[size] = op.x;
      size++;
      emit(
        [L.mainPush, L.mainPushCall, L.ensure, L.pushStore, L.pushSize],
        `${opText}: ensureCapacity(${need}) ${grew ? `เห็นว่า ${need} มากกว่า mCap = ${oldCap} จึง expand เป็น mCap = ${cap}` : `เห็นว่า ${need} ไม่เกิน mCap = ${cap} อาเรย์พอแล้ว`} แล้วใส่ ${op.x} ไว้ท้ายอาเรย์ที่ดัชนี ${size - 1} (mSize เป็น ${size}) ยังเป็นต้นไม้เต็มทุกชั้นอยู่ แต่ ${op.x} อาจสำคัญกว่าพ่อ จึงต้องลอยขึ้นด้วย fixUp`,
        opText,
        { x: op.x },
      );

      // fixUp(size - 1): tmp holds the value, the gap climbs.
      let idx = size - 1;
      tmp = data[idx] as number;
      data[idx] = null;
      gap = idx;
      emit(
        [L.pushCall, L.upTmp],
        `fixUp(${idx}): เก็บ ${tmp} ไว้ใน tmp แล้วช่องที่ดัชนี ${idx} กลายเป็นช่องว่าง ไม่ต้องแลกที่กันไปมา เดี๋ยวดึงพ่อลงมาเรื่อย ๆ แล้วค่อยวาง tmp ลงช่องว่างครั้งเดียวตอนท้าย`,
        opText,
        { idx },
      );
      for (;;) {
        if (idx === 0) {
          data[idx] = tmp;
          const placed = tmp;
          tmp = null;
          gap = null;
          emit(
            [L.upWhile, L.upWrite],
            `idx = 0 ถึงรากแล้ว ลอยขึ้นต่อไม่ได้ วาง tmp = ${placed} ลงที่ราก (ดัชนี 0)`,
            opText,
            { idx },
          );
          break;
        }
        const p = (idx - 1) >> 1;
        const parent = data[p] as number;
        const stop = mLess(tmp as number, parent);
        emit(
          [L.upWhile, L.upParent, L.upIf],
          `พ่อของดัชนี ${idx} คือดัชนี ${p} (ค่า ${parent}) mLess(tmp, พ่อ) = mLess(${tmp}, ${parent}) เป็น${stop ? `จริง: tmp สำคัญน้อยกว่าพ่อ จึงหยุดลอยขึ้น` : 'เท็จ: tmp สำคัญไม่น้อยกว่าพ่อ จึงต้องลอยขึ้นต่อ'}`,
          opText,
          { idx, p, 'mLess(tmp, mData[p])': stop },
          [p, idx],
        );
        if (stop) {
          data[idx] = tmp;
          const placed = tmp;
          tmp = null;
          gap = null;
          emit(
            [L.upBreak, L.upWrite],
            `พ่อสำคัญกว่าแล้ว หยุด วาง tmp = ${placed} ลงช่องว่างที่ดัชนี ${idx} จบ fixUp`,
            opText,
            { idx },
          );
          break;
        }
        data[idx] = parent;
        data[p] = null;
        gap = p;
        emit(
          [L.upPull, L.upMove],
          `ดึงพ่อ (${parent}) ลงมาที่ดัชนี ${idx} ช่องว่างจึงขยับขึ้นไปที่ดัชนี ${p} ปุ่มนี้ลอยขึ้นไปอีกชั้น`,
          opText,
          { idx, p },
        );
        idx = p;
      }
    } else {
      const opText = 'pop';
      const top = data[0] as number;
      const last = data[size - 1] as number;
      data[0] = last;
      data[size - 1] = null;
      size--;
      if (size === 0) {
        data[0] = null;
        emit(
          [L.mainPopCall, L.popGuard, L.popMove, L.popSize, L.popCall],
          `pop: ราก (${top}) ออกไป และมันเป็นตัวสุดท้ายด้วย mSize เหลือ 0 ฮีปว่าง ไม่มีปุ่มให้จมลง`,
          opText,
          { popped: top },
        );
        continue;
      }
      emit(
        [L.mainPopCall, L.popGuard, L.popMove, L.popSize],
        `pop: mSize ไม่ใช่ 0 จึงไม่ throw ราก (${top}) ออกไป ย้ายตัวท้ายสุด (${last}) มาวางที่ราก แล้วลด mSize เหลือ ${size} รากใหม่อาจไม่ใช่ตัวที่สำคัญที่สุด ต้องจมลงด้วย fixDown`,
        opText,
        { popped: top },
      );

      let idx = 0;
      tmp = data[0] as number;
      data[0] = null;
      gap = 0;
      emit(
        [L.popCall, L.downTmp],
        `fixDown(0): เก็บ ${tmp} ไว้ใน tmp แล้วรากกลายเป็นช่องว่าง เดี๋ยวดึงลูกที่สำคัญกว่าขึ้นมาทีละชั้น แล้วค่อยวาง tmp ลงช่องว่างครั้งเดียวตอนท้าย`,
        opText,
        { idx },
      );
      for (;;) {
        let c = 2 * idx + 1;
        if (c >= size) {
          data[idx] = tmp;
          const placed = tmp;
          tmp = null;
          gap = null;
          emit(
            [L.downWhile, L.downWrite],
            `ดัชนี ${idx} ไม่มีลูกในฮีป (c = ${c} ไม่น้อยกว่า mSize = ${size}) เป็นใบแล้ว จมลงต่อไม่ได้ วาง tmp = ${placed} ลงที่ดัชนี ${idx}`,
            opText,
            { idx, c },
          );
          break;
        }
        if (c + 1 < size) {
          const rightMore = mLess(data[c] as number, data[c + 1] as number);
          if (rightMore) c++;
          emit(
            rightMore ? [L.downWhile, L.downPick, L.downInc] : [L.downWhile, L.downPick],
            `เลือกลูกที่สำคัญกว่าของดัชนี ${idx}: ลูกซ้าย (${data[c - (rightMore ? 1 : 0)]}) กับลูกขวา (${data[c - (rightMore ? 1 : 0) + 1]}) mLess(ซ้าย, ขวา) เป็น${rightMore ? 'จริง ลูกขวาสำคัญกว่า c++ จึงเลือกลูกขวา (ดัชนี ' + c + ')' : 'เท็จ ลูกซ้ายสำคัญไม่น้อยกว่า จึงเลือกลูกซ้าย (ดัชนี ' + c + ')'}`,
            opText,
            { idx, c },
            [c - (rightMore ? 1 : 0), c - (rightMore ? 1 : 0) + 1],
          );
        } else {
          emit(
            [L.downWhile, L.downPick],
            `ดัชนี ${idx} มีลูกซ้ายตัวเดียว (ดัชนี ${c}, ลูกขวาไม่อยู่ในฮีป) จึงเลือกลูกซ้ายเลย`,
            opText,
            { idx, c },
          );
        }
        const child = data[c] as number;
        const stop = mLess(child, tmp as number);
        emit(
          [L.downIf],
          `mLess(ลูก, tmp) = mLess(${child}, ${tmp}) เป็น${stop ? 'จริง: ลูกสำคัญน้อยกว่า tmp จึงหยุดจมลง' : 'เท็จ: ลูกสำคัญไม่น้อยกว่า tmp จึงต้องจมลงต่อ'}`,
          opText,
          { idx, c, 'mLess(mData[c], tmp)': stop },
          [c, idx],
        );
        if (stop) {
          data[idx] = tmp;
          const placed = tmp;
          tmp = null;
          gap = null;
          emit(
            [L.downBreak, L.downWrite],
            `ลูกสำคัญน้อยกว่า tmp แล้ว หยุด วาง tmp = ${placed} ลงช่องว่างที่ดัชนี ${idx} จบ fixDown`,
            opText,
            { idx },
          );
          break;
        }
        data[idx] = child;
        data[c] = null;
        gap = c;
        emit(
          [L.downPull, L.downMove],
          `ดึงลูก (${child}) ขึ้นมาที่ดัชนี ${idx} ช่องว่างจึงขยับลงไปที่ดัชนี ${c} ปุ่มนี้จมลงอีกชั้น`,
          opText,
          { idx, c },
        );
        idx = c;
      }
    }
  }
  return steps;
}

const binaryHeap: AlgorithmModule<HeapInput, HeapView> = {
  code,
  codeFor: (options) => buildCode(options.order !== 'min'),
  inputFormat:
    'One operation per line: "push x" (integer x from -999 to 999) or "pop". At most 40 operations, the heap never holds more than 31 elements, and pop needs a non-empty heap.',
  options: [
    {
      key: 'order',
      label: 'Order',
      choices: [
        { value: 'max', label: 'Max-heap (std::less)' },
        { value: 'min', label: 'Min-heap (std::greater)' },
      ],
      defaultValue: 'max',
    },
  ],
  examples: [
    { name: 'Max-heap: push, then pop twice', input: 'push 30\npush 50\npush 10\npush 40\npush 20\npush 35\npop\npop' },
    { name: 'Min-heap: smallest floats up', input: 'push 7\npush 2\npush 9\npush 4\npush 1\npop\npop', options: { order: 'min' } },
    { name: 'Pop to empty, then push again', input: 'push 5\npush 8\npop\npop\npush 3\npush 6\npush 1\npop' },
  ],
  parse,
  trace,
  Renderer: TreeRenderer,
};

export default binaryHeap;
