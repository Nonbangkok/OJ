import type { AlgorithmModule, Options, ParseError, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { arrayVar } from '../../varShapes';
import { byLine, parseIntStrict, splitLines, tokens } from '../../parseUtil';
import TreeRenderer, { type HeapView } from '../../renderers/TreeRenderer';

export type { HeapView };

export interface HeapOpsInput {
  /** The array as read, before build() makes it a heap. */
  init: number[];
  /** `update i x`, applied one after another once the heap is built. */
  ops: { i: number; x: number }[];
  /** true = max-heap (std::less), false = min-heap (std::greater). */
  max: boolean;
}

const LIMITS = { n: 31, ops: 10, x: { min: -999, max: 999 } };

// Copied verbatim from CP-Author/header-problems/lib/priority_queue.h: the fields, expand, ensureCapacity, fixUp,
// fixDown and the default constructor (the copy constructor, destructor, operator=, empty / size / top / push / pop
// are left out). The build-heap loop comes from CP-Author/lessons/data-structures/05-heap/heap-operations.md (its
// code block and comment, wrapped as build()), and update() from hp_pq07_update/solution.h (guard, store, and the
// if / else that runs only one of fixUp and fixDown); the `// Your code here` line inside update is a template
// marker copied from solution.h. Wrapper, not from the library: `public:` in place of `protected:` (so main can
// load the array), the declaration of update, the function around the lesson's loop in build(), the `// จาก`
// comments and main. The Comp argument in main is the only line the `order` option changes.
const codeTemplate = String.raw`#include <bits/stdc++.h>
using namespace std;

namespace CP {
template <typename T, typename Comp = std::less<T>>
class priority_queue
{
public:  // wrapper: the library declares these protected; opened so main can load the array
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

  // จาก lib/priority_queue.h (default constructor)
  priority_queue(const Comp &c = Comp())
      : mData(new T[1]()), mCap(1), mSize(0), mLess(c) {}

  // สร้างฮีปจากอาเรย์ใด ๆ ที่มี mSize ตัว (ใช้ fixDown ที่มีอยู่แล้ว)
  void build()
  {
    for (size_t i = mSize / 2; i-- > 0; )
      fixDown(i);
  }

  void update(size_t i, const T &value);
};
}  // namespace CP

// จาก hp_pq07_update/solution.h
template <typename T, typename Comp>
void CP::priority_queue<T, Comp>::update(size_t i, const T &value)
{
  // Your code here
  if (i >= mSize)
    throw std::out_of_range("index out of range");

  mData[i] = value;
  if (i > 0 && mLess(mData[(i - 1) / 2], mData[i]))
    fixUp(i);
  else
    fixDown(i);
}

int main() {
  @@COMP@@
  int n;
  cin >> n;
  pq.ensureCapacity(n);
  for (int k = 0; k < n; k++)
    cin >> pq.mData[k];
  pq.mSize = n;
  pq.build();
  size_t i;
  int x;
  string op;
  while (cin >> op >> i >> x) {
    pq.update(i, x);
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
const lineOf = lineFinder(code, 'heap operations');

const L = (() => {
  const fixUp = lineOf('void fixUp(size_t idx)');
  const fixDown = lineOf('void fixDown(size_t idx)');
  const build = lineOf('void build()');
  const update = lineOf('void CP::priority_queue<T, Comp>::update(size_t i, const T &value)');
  const mainFn = lineOf('int main()');
  return {
    upTmp: lineOf('T tmp = mData[idx];', fixUp),
    upWhile: lineOf('while (idx > 0)', fixUp),
    upParent: lineOf('size_t p = (idx - 1) / 2;', fixUp),
    upIf: lineOf('if (mLess(tmp, mData[p]))', fixUp),
    upBreak: lineOf('break;', fixUp),
    upPull: lineOf('mData[idx] = mData[p];', fixUp),
    upMove: lineOf('idx = p;', fixUp),
    upWrite: lineOf('mData[idx] = tmp;', fixUp),
    downTmp: lineOf('T tmp = mData[idx];', fixDown),
    downWhile: lineOf('while ((c = 2 * idx + 1) < mSize)', fixDown),
    downPick: lineOf('if (c + 1 < mSize && mLess(mData[c], mData[c + 1]))', fixDown),
    downInc: lineOf('c++;', fixDown),
    downIf: lineOf('if (mLess(mData[c], tmp))', fixDown),
    downBreak: lineOf('break;', fixDown),
    downPull: lineOf('mData[idx] = mData[c];', fixDown),
    downMove: lineOf('idx = c;', fixDown),
    downWrite: lineOf('mData[idx] = tmp;', fixDown),
    buildFor: lineOf('for (size_t i = mSize / 2; i-- > 0; )', build),
    buildCall: lineOf('fixDown(i);', build),
    updateGuard: lineOf('if (i >= mSize)', update),
    updateStore: lineOf('mData[i] = value;', update),
    updateIf: lineOf('if (i > 0 && mLess(mData[(i - 1) / 2], mData[i]))', update),
    updateUp: lineOf('fixUp(i);', update),
    updateElse: lineOf('else', update),
    updateDown: lineOf('fixDown(i);', update),
    mainSize: lineOf('pq.mSize = n;', mainFn),
    mainBuild: lineOf('pq.build();', mainFn),
    mainUpdateLoop: lineOf('while (cin >> op >> i >> x)', mainFn),
    mainUpdate: lineOf('pq.update(i, x);', mainFn),
  };
})();

function parse(text: string, options: Options) {
  const max = options.order !== 'min';
  const lines = splitLines(text);
  if (lines.length === 0) {
    return { ok: false as const, errors: [{ line: 1, message: `Line 1 is the array to heapify: 1 to ${LIMITS.n} integers.` }] };
  }
  const errors: ParseError[] = [];
  const first = tokens(lines[0]);
  const init = first.map((t) => parseIntStrict(t, LIMITS.x));
  if (first.length < 1 || first.length > LIMITS.n || init.some((v) => v === null)) {
    errors.push({ line: 1, message: `Line 1 must be 1 to ${LIMITS.n} integers from ${LIMITS.x.min} to ${LIMITS.x.max}, separated by spaces.` });
  }
  const ops: HeapOpsInput['ops'] = [];
  lines.slice(1).forEach((line, k) => {
    const lineNo = k + 2;
    if (k >= LIMITS.ops) {
      if (k === LIMITS.ops) errors.push({ line: lineNo, message: `At most ${LIMITS.ops} updates are allowed.` });
      return;
    }
    const t = tokens(line);
    if (t.length === 0) {
      errors.push({ line: lineNo, message: 'Blank line: write "update i x".' });
      return;
    }
    const i = t[0] === 'update' && t.length === 3 ? parseIntStrict(t[1], { min: 0, max: first.length - 1 }) : null;
    const x = t[0] === 'update' && t.length === 3 ? parseIntStrict(t[2], LIMITS.x) : null;
    if (i === null || x === null) {
      errors.push({ line: lineNo, message: `Each line after the first must be "update i x" with i from 0 to ${first.length - 1} and x from ${LIMITS.x.min} to ${LIMITS.x.max}.` });
    } else {
      ops.push({ i, x });
    }
  });
  if (errors.length > 0) return { ok: false as const, errors: byLine(errors) };
  return { ok: true as const, value: { init: init as number[], ops, max } };
}

function trace(input: HeapOpsInput): Step<HeapView>[] {
  const { init, ops, max } = input;
  const mLess = (a: number, b: number): boolean => (max ? a < b : a > b);
  const orderTh = max ? 'std::less (max-heap)' : 'std::greater (min-heap)';
  const size = init.length;
  const data: (number | null)[] = [...init];
  let gap: number | null = null;
  let tmp: number | null = null;
  let opText = 'build';
  const steps: Step<HeapView>[] = [];

  const emit = (
    line: number[],
    narration: string,
    extra: Step<HeapView>['vars'] = {},
    compare: [number, number] | null = null,
  ) =>
    steps.push({
      line,
      narration,
      vars: {
        ...extra,
        mSize: size,
        mData: arrayVar(data, {
          marks: Object.fromEntries((['idx', 'p', 'c'] as const).map((k) => [k, typeof extra[k] === 'number' ? extra[k] : null])),
        }),
        tmp,
      },
      view: { slots: [...data], size, gap, tmp, compare, op: opText },
    });

  /** fixUp(start), entered from `call` (the line that calls it). */
  function fixUp(start: number, call: number | number[]) {
    let idx = start;
    tmp = data[idx] as number;
    data[idx] = null;
    gap = idx;
    emit(
      [...[call].flat(), L.upTmp],
      `fixUp(${idx}): เก็บ ${tmp} ไว้ใน tmp แล้วช่องที่ดัชนี ${idx} กลายเป็นช่องว่าง เดี๋ยวดึงพ่อลงมาเรื่อย ๆ แล้ววาง tmp ลงช่องว่างครั้งเดียวตอนท้าย`,
      { idx },
    );
    for (;;) {
      if (idx === 0) {
        data[idx] = tmp;
        const placed = tmp;
        tmp = null;
        gap = null;
        emit([L.upWhile, L.upWrite], `idx = 0 ถึงรากแล้ว ลอยขึ้นต่อไม่ได้ วาง tmp = ${placed} ลงที่ราก (ดัชนี 0)`, { idx });
        return;
      }
      const p = (idx - 1) >> 1;
      const parent = data[p] as number;
      const stop = mLess(tmp as number, parent);
      emit(
        [L.upWhile, L.upParent, L.upIf],
        `พ่อของดัชนี ${idx} คือดัชนี ${p} (ค่า ${parent}) mLess(tmp, พ่อ) = mLess(${tmp}, ${parent}) เป็น${stop ? 'จริง: tmp สำคัญน้อยกว่าพ่อ จึงหยุดลอยขึ้น' : 'เท็จ: tmp สำคัญไม่น้อยกว่าพ่อ จึงต้องลอยขึ้นต่อ'}`,
        { idx, p, 'mLess(tmp, mData[p])': stop },
        [p, idx],
      );
      if (stop) {
        data[idx] = tmp;
        const placed = tmp;
        tmp = null;
        gap = null;
        emit([L.upBreak, L.upWrite], `พ่อสำคัญกว่าแล้ว หยุด วาง tmp = ${placed} ลงช่องว่างที่ดัชนี ${idx} จบ fixUp`, { idx });
        return;
      }
      data[idx] = parent;
      data[p] = null;
      gap = p;
      emit([L.upPull, L.upMove], `ดึงพ่อ (${parent}) ลงมาที่ดัชนี ${idx} ช่องว่างจึงขยับขึ้นไปที่ดัชนี ${p} ค่านี้ลอยขึ้นไปอีกชั้น`, { idx, p });
      idx = p;
    }
  }

  /** fixDown(start), entered from `call`. */
  function fixDown(start: number, call: number | number[], extra: Step<HeapView>['vars'] = {}) {
    let idx = start;
    tmp = data[idx] as number;
    data[idx] = null;
    gap = idx;
    emit(
      [...[call].flat(), L.downTmp],
      `fixDown(${idx}): เก็บ ${tmp} ไว้ใน tmp แล้วช่องที่ดัชนี ${idx} กลายเป็นช่องว่าง เดี๋ยวดึงลูกที่สำคัญกว่าขึ้นมาทีละชั้น แล้ววาง tmp ลงช่องว่างครั้งเดียวตอนท้าย`,
      { ...extra, idx },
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
          { ...extra, idx, c },
        );
        return;
      }
      if (c + 1 < size) {
        const rightMore = mLess(data[c] as number, data[c + 1] as number);
        const left = c;
        if (rightMore) c++;
        emit(
          rightMore ? [L.downWhile, L.downPick, L.downInc] : [L.downWhile, L.downPick],
          `เลือกลูกที่สำคัญกว่าของดัชนี ${idx}: ลูกซ้าย (${data[left]}) กับลูกขวา (${data[left + 1]}) mLess(ซ้าย, ขวา) เป็น${rightMore ? `จริง ลูกขวาสำคัญกว่า c++ จึงเลือกลูกขวา (ดัชนี ${c})` : `เท็จ ลูกซ้ายสำคัญไม่น้อยกว่า จึงเลือกลูกซ้าย (ดัชนี ${c})`}`,
          { ...extra, idx, c },
          [left, left + 1],
        );
      } else {
        emit(
          [L.downWhile, L.downPick],
          `ดัชนี ${idx} มีลูกซ้ายตัวเดียว (ดัชนี ${c}, ลูกขวาไม่อยู่ในฮีป) จึงเลือกลูกซ้ายเลย`,
          { ...extra, idx, c },
        );
      }
      const child = data[c] as number;
      const stop = mLess(child, tmp as number);
      emit(
        [L.downIf],
        `mLess(ลูก, tmp) = mLess(${child}, ${tmp}) เป็น${stop ? 'จริง: ลูกสำคัญน้อยกว่า tmp จึงหยุดจมลง' : 'เท็จ: ลูกสำคัญไม่น้อยกว่า tmp จึงต้องจมลงต่อ'}`,
        { ...extra, idx, c, 'mLess(mData[c], tmp)': stop },
        [c, idx],
      );
      if (stop) {
        data[idx] = tmp;
        const placed = tmp;
        tmp = null;
        gap = null;
        emit([L.downBreak, L.downWrite], `ลูกสำคัญน้อยกว่า tmp แล้ว หยุด วาง tmp = ${placed} ลงช่องว่างที่ดัชนี ${idx} จบ fixDown`, { ...extra, idx });
        return;
      }
      data[idx] = child;
      data[c] = null;
      gap = c;
      emit([L.downPull, L.downMove], `ดึงลูก (${child}) ขึ้นมาที่ดัชนี ${idx} ช่องว่างจึงขยับลงไปที่ดัชนี ${c} ค่านี้จมลงอีกชั้น`, { ...extra, idx, c });
      idx = c;
    }
  }

  emit(
    [L.mainSize],
    `อ่านอาเรย์เข้ามา ${size} ตัวตรง ๆ ใส่ mData แล้วตั้ง mSize = ${size} ใช้ Comp = ${orderTh} ตอนนี้ยังไม่ใช่ฮีป แค่เรียงตามที่รับมา (ดูเป็นต้นไม้ดัชนี i มีลูกที่ 2i + 1 กับ 2i + 2)`,
  );
  emit(
    [L.mainBuild],
    `เรียก pq.build() สร้างฮีปทั้งอาเรย์จากล่างขึ้นบน ใบ (ดัชนี ${Math.floor(size / 2)} ถึง ${size - 1}) เป็นฮีปขนาดหนึ่งอยู่แล้ว เลยเริ่มที่โหนดสุดท้ายที่มีลูก`,
  );
  if (size < 2) {
    emit([L.buildFor], `mSize / 2 = ${Math.floor(size / 2)} ไม่มีโหนดที่มีลูก ลูปไม่ทำงานเลย อาเรย์ขนาด 1 เป็นฮีปอยู่แล้ว`);
  }
  for (let i = Math.floor(size / 2) - 1; i >= 0; i--) {
    emit(
      [L.buildFor],
      `i = ${i}: โหนดนี้มีลูก (ดัชนี ${2 * i + 1}${2 * i + 2 < size ? ` และ ${2 * i + 2}` : ''}) ซึ่งเป็นฮีปที่ถูกต้องแล้วทั้งคู่ เพราะทำจากล่างขึ้นมา fixDown(${i}) ครั้งเดียวก็พอ`,
      { i },
      [i, i],
    );
    fixDown(i, L.buildCall, { i });
  }
  if (size >= 2) {
    emit([L.buildFor], `i-- > 0 เป็นเท็จ ลูปจบ ทุกโหนดตั้งแต่ราก (ดัชนี 0) ลงไปเป็นฮีปแล้ว ใช้เวลารวม O(n) เพราะโหนดส่วนใหญ่อยู่ชั้นล่างที่จมได้ไม่กี่ขั้น`);
  }

  for (const { i, x } of ops) {
    opText = `update ${i} ${x}`;
    emit([L.mainUpdateLoop, L.mainUpdate], `${opText}: เปลี่ยน mData[${i}] จาก ${data[i]} เป็น ${x} แล้วซ่อมฮีป`, { i, x });
    emit(
      [L.updateGuard],
      `if (i >= mSize): i = ${i} น้อยกว่า mSize (${size}) ดัชนีนี้อยู่ในฮีป จึงไม่ throw`,
      { i, x, 'i >= mSize': false },
    );
    const old = data[i] as number;
    data[i] = x;
    emit(
      [L.updateStore],
      `mData[${i}] = value: เปลี่ยน ${old} เป็น ${x} ตอนนี้ฮีปอาจเสียที่ช่องนี้แบบใดแบบหนึ่ง คือสำคัญเกินพ่อ หรือสำคัญน้อยกว่าลูก ไม่มีทางเป็นทั้งสองแบบ`,
      { i, x },
    );
    const climb = i > 0 && mLess(data[(i - 1) >> 1] as number, x);
    emit(
      [L.updateIf],
      i === 0
        ? `i = 0 เป็นราก ไม่มีพ่อ (i > 0 เป็นเท็จ) จึงไม่ต้องลอยขึ้น ไปที่ else เรียก fixDown`
        : `mLess(พ่อ, ค่าใหม่) = mLess(${data[(i - 1) >> 1]}, ${x}) เป็น${climb ? 'จริง: ค่าใหม่สำคัญกว่าพ่อ (เทียบแบบ strict) ต้องลอยขึ้น เรียก fixUp(i) ตัวเดียว' : 'เท็จ: ค่าใหม่ไม่ได้สำคัญกว่าพ่อ (เท่ากันก็ไม่ต้องขยับ) จึงไปที่ else เรียก fixDown(i)'}`,
      { i, x, 'mLess(parent, mData[i])': climb },
      i === 0 ? [0, 0] : [(i - 1) >> 1, i],
    );
    if (climb) fixUp(i, L.updateUp);
    else fixDown(i, [L.updateElse, L.updateDown]);
  }
  return steps;
}

const heapOperations: AlgorithmModule<HeapOpsInput, HeapView> = {
  code,
  codeFor: (options) => buildCode(options.order !== 'min'),
  inputFormat:
    'Line 1: the array to heapify, 1 to 31 integers (-999 to 999) separated by spaces. Then up to 10 lines "update i x" that set mData[i] = x on the built heap (i from 0 to n - 1) and repair it.',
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
    { name: 'Build a max-heap from an array', input: '3 9 2 8 5 7 1' },
    { name: 'Build a min-heap', input: '9 7 8 5 6 1 3 2 4', options: { order: 'min' } },
    { name: 'Update a key up, then down', input: '5 3 8 1 9 2 7\nupdate 5 20\nupdate 0 -1' },
  ],
  parse,
  trace,
  Renderer: TreeRenderer,
};

export default heapOperations;
