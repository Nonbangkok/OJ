import type { AlgorithmModule, ParseError, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { byLine, parseIntStrict, splitLines, tokens } from '../../parseUtil';
import BufferRenderer, { MAX_CAP, type BufferPanel, type BufferView } from '../../renderers/data-structures/BufferRenderer';
import { arrayVar } from '../../varShapes';
import {
  cellsOf, ENSURE_CODE, ensureCapacitySteps, findEnsureLines, grownCap, marksAt, newVec, standardVars, withTraceSize, type Emit, type Vec,
} from './vecSim';

export type { BufferView };

export interface DynamicArrayInput {
  ops: ({ kind: 'push'; x: number } | { kind: 'resize'; n: number } | { kind: 'clear' })[];
}

const LIMITS = { ops: 30, x: { min: -999, max: 999 }, n: { min: 0, max: MAX_CAP } };

// Copied from CP-Author/lessons/data-structures/02-vector/dynamic-array.md (expand, ensureCapacity) and
// CP-Author/header-problems/lib/vector.h (the fields, the default constructor, resize, clear), trimmed to what a run
// of push / resize / clear touches (no copy constructor, destructor, iterators or rangeCheck). push_back is not in
// the library: its body is copied verbatim from hp_vec03_pop_front/meta.json "declarations" (the stock push_back,
// parameter `element`). The `namespace CP { class vector { ... } }` frame and main are a wrapper added here.
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

namespace CP {
template <typename T>
class vector
{
protected:
  T *mData;
  size_t mCap;
  size_t mSize;

${ENSURE_CODE}

public:
  vector() : mData(new T[1]()), mCap(1), mSize(0) {}

  // จาก hp_vec03_pop_front/meta.json (declarations)
  void push_back(const T &element)
  {
    ensureCapacity(mSize + 1);
    mData[mSize] = element;
    mSize++;
  }

  void resize(size_t n)
  {
    ensureCapacity(n);
    if (n > mSize)
    {
      T init = T();
      for (size_t i = mSize; i < n; i++)
        mData[i] = init;
    }
    mSize = n;
  }

  void clear() { mSize = 0; }
};
}  // namespace CP

int main()
{
  CP::vector<int> v;
  string op;
  while (cin >> op)
  {
    if (op == "push")
    {
      int x;
      cin >> x;
      v.push_back(x);
    }
    else if (op == "resize")
    {
      size_t n;
      cin >> n;
      v.resize(n);
    }
    else
    {
      v.clear();
    }
  }
}`;

const at = lineFinder(code, 'dynamic array');
const L = (() => {
  const ensure = findEnsureLines(at);
  const pushFn = at('void push_back(const T &element)');
  const resizeFn = at('void resize(size_t n)');
  const mainFn = at('int main()');
  return {
    ...ensure,
    ctor: at('vector() : mData(new T[1]()), mCap(1), mSize(0) {}'),
    decl: at('CP::vector<int> v;', mainFn),
    pbEnsure: at('ensureCapacity(mSize + 1);', pushFn),
    pbStore: at('mData[mSize] = element;', pushFn),
    pbSize: at('mSize++;', pushFn),
    rsEnsure: at('ensureCapacity(n);', resizeFn),
    rsIf: at('if (n > mSize)', resizeFn),
    rsInit: at('T init = T();', resizeFn),
    rsFor: at('for (size_t i = mSize; i < n; i++)', resizeFn),
    rsAssign: at('mData[i] = init;', resizeFn),
    rsSize: at('mSize = n;', resizeFn),
    clearBody: at('void clear() { mSize = 0; }'),
    mainPush: at('if (op == "push")', mainFn),
    mainPushCall: at('v.push_back(x);', mainFn),
    mainResize: at('else if (op == "resize")', mainFn),
    mainResizeCall: at('v.resize(n);', mainFn),
    mainClearCall: at('v.clear();', mainFn),
  };
})();

function parse(text: string) {
  const lines = splitLines(text);
  if (lines.length === 0) {
    return { ok: false as const, errors: [{ line: 1, message: 'Enter at least one operation: "push x", "resize n" or "clear", one per line.' }] };
  }
  const errors: ParseError[] = [];
  const ops: DynamicArrayInput['ops'] = [];
  let size = 0;
  let cap = 1;
  const grow = (lineNo: number, need: number): boolean => {
    const next = grownCap(cap, need);
    if (next > MAX_CAP) {
      errors.push({ line: lineNo, message: `This would grow the capacity to ${next}; at most ${MAX_CAP} slots fit on screen.` });
      return false;
    }
    cap = next;
    return true;
  };
  lines.forEach((line, i) => {
    const lineNo = i + 1;
    if (lineNo > LIMITS.ops) {
      if (lineNo === LIMITS.ops + 1) errors.push({ line: lineNo, message: `At most ${LIMITS.ops} operations are allowed.` });
      return;
    }
    const t = tokens(line);
    if (t.length === 0) {
      errors.push({ line: lineNo, message: 'Blank line: write "push x", "resize n" or "clear".' });
    } else if (t[0] === 'push') {
      const x = t.length === 2 ? parseIntStrict(t[1], LIMITS.x) : null;
      if (x === null) errors.push({ line: lineNo, message: `"push x" needs one integer x between ${LIMITS.x.min} and ${LIMITS.x.max}.` });
      else if (grow(lineNo, size + 1)) {
        size++;
        ops.push({ kind: 'push', x });
      }
    } else if (t[0] === 'resize') {
      const n = t.length === 2 ? parseIntStrict(t[1], LIMITS.n) : null;
      if (n === null) errors.push({ line: lineNo, message: `"resize n" needs one integer n between ${LIMITS.n.min} and ${LIMITS.n.max}.` });
      else if (grow(lineNo, n)) {
        size = n;
        ops.push({ kind: 'resize', n });
      }
    } else if (t[0] === 'clear') {
      if (t.length !== 1) errors.push({ line: lineNo, message: '"clear" takes no argument.' });
      else {
        size = 0;
        ops.push({ kind: 'clear' });
      }
    } else {
      errors.push({ line: lineNo, message: 'Each line must be "push x", "resize n" or "clear".' });
    }
  });
  if (errors.length > 0) return { ok: false as const, errors: byLine(errors) };
  return { ok: true as const, value: { ops } };
}

function trace({ ops }: DynamicArrayInput): Step<BufferView>[] {
  const vec: Vec = newVec();
  const steps: Step<BufferView>[] = [];
  let opText = 'start';
  let held: BufferView['held'] = null;

  const emit: Emit = (line, narration, panels, vars = {}) =>
    steps.push({
      line,
      narration,
      vars: { ...standardVars(vec, panels), ...vars },
      view: {
        layout: 'grid',
        panels: panels.map((p) => ({ ...p, cells: p.cells.map((c) => ({ ...c })), marks: p.marks?.map((m) => ({ ...m })) })),
        facts: [{ label: 'mSize', value: vec.size }, { label: 'mCap', value: vec.cap }],
        held: held && { ...held },
        op: opText,
      },
    });
  const sizeMark = () => marksAt(vec.data.length, { mSize: vec.size });
  const main = (states: Record<number, 'write' | 'read'> = {}, extra: Record<string, number | null> = {}): BufferPanel => ({
    name: 'mData',
    cells: cellsOf(vec.data, vec.size, states),
    marks: [...sizeMark(), ...marksAt(vec.data.length, extra)],
  });

  emit(
    [L.decl, L.ctor],
    'เริ่มจาก vector ว่าง: constructor จองอาเรย์ 1 ช่อง (mCap = 1) ยังไม่ใช้ช่องไหนเลย (mSize = 0) ช่องที่ยังไม่ใช้วาดเป็นเส้นประ',
    [main()],
  );

  for (const op of ops) {
    if (op.kind === 'push') {
      opText = `push ${op.x}`;
      emit(
        [L.mainPush, L.mainPushCall],
        `${opText}: main เรียก v.push_back(${op.x}) ตอนนี้ใช้อยู่ ${vec.size} ช่อง จุได้ ${vec.cap} ช่อง`,
        [main()],
        { x: op.x },
      );
      emit(
        [L.pbEnsure],
        `ก่อนเขียนต้องมีที่ก่อนเสมอ เรียก ensureCapacity(mSize + 1) = ensureCapacity(${vec.size + 1})`,
        [main()],
        { x: op.x },
      );
      ensureCapacitySteps(vec, vec.size + 1, L, emit, sizeMark());
      vec.data[vec.size] = op.x;
      emit(
        [L.pbStore],
        `mData[mSize] = element: เขียน ${op.x} ลงช่อง ${vec.size} ซึ่งเป็นช่องว่างช่องแรก (ตอนนี้ mSize ยังเป็น ${vec.size})`,
        [main({ [vec.size]: 'write' })],
        { x: op.x },
      );
      vec.size++;
      emit(
        [L.pbSize],
        `mSize++ เป็น ${vec.size} ช่อง ${vec.size - 1} กลายเป็นข้อมูลจริง${vec.size === vec.cap ? ' อาเรย์เต็มพอดี (mSize = mCap) push ครั้งหน้าต้องขยาย' : ` ยังเหลือที่ว่างอีก ${vec.cap - vec.size} ช่อง`}`,
        [main()],
        { x: op.x },
      );
    } else if (op.kind === 'resize') {
      opText = `resize ${op.n}`;
      emit([L.mainResize, L.mainResizeCall], `${opText}: main เรียก v.resize(${op.n})`, [main()], { n: op.n });
      emit([L.rsEnsure], `resize เรียก ensureCapacity(n) = ensureCapacity(${op.n}) ก่อน เพื่อให้มีที่ครบ n ช่อง`, [main()], { n: op.n });
      ensureCapacitySteps(vec, op.n, L, emit, sizeMark());
      const grows = op.n > vec.size;
      emit(
        [L.rsIf],
        grows
          ? `n (${op.n}) มากกว่า mSize (${vec.size}) ต้องเติมช่อง ${vec.size} ถึง ${op.n - 1} ด้วยค่าเริ่มต้น`
          : `n (${op.n}) ไม่มากกว่า mSize (${vec.size}) ไม่ต้องเติมอะไร แค่ปรับ mSize`,
        [main()],
        { n: op.n, 'n > mSize': grows },
      );
      if (grows) {
        held = { label: 'init', value: 0 };
        emit([L.rsInit], 'T init = T() ค่าเริ่มต้นของ int คือ 0 เก็บไว้ในตัวแปร init', [main()], { n: op.n, init: 0 });
        for (let i = vec.size; i < op.n; i++) {
          vec.data[i] = 0;
          emit(
            [L.rsFor, L.rsAssign],
            `i = ${i}: mData[${i}] = init เขียน 0 ลงช่อง ${i} (mSize ยังไม่ขยับ ช่องนี้จะนับเป็นข้อมูลจริงตอน mSize = n)`,
            [main({ [i]: 'write' }, { i })],
            { n: op.n, i, init: 0 },
          );
        }
      }
      const oldSize = vec.size;
      vec.size = op.n;
      held = null;
      emit(
        [L.rsSize],
        `mSize = n เป็น ${op.n}${op.n > oldSize ? ` ช่อง ${oldSize} ถึง ${op.n - 1} เป็นข้อมูลจริงแล้ว` : op.n < oldSize ? ` ตัวที่ดัชนี ${op.n} ขึ้นไปไม่นับแล้ว แต่ค่ายังค้างในอาเรย์` : ' ไม่เปลี่ยน'}`,
        [main()],
        { n: op.n },
      );
    } else {
      opText = 'clear';
      emit([L.mainClearCall], 'clear: main เรียก v.clear()', [main()]);
      vec.size = 0;
      emit(
        [L.clearBody],
        `mSize = 0 แค่นี้จริง ๆ อาเรย์ไม่ถูกคืนหน่วยความจำ mCap ยังเป็น ${vec.cap} และค่าเก่ายังค้างอยู่ (วาดจางเป็นเส้นประ) push ครั้งหน้าจะเขียนทับเอง`,
        [main()],
      );
    }
  }
  return withTraceSize(steps);
}

const dynamicArray: AlgorithmModule<DynamicArrayInput, BufferView> = {
  code,
  inputFormat:
    'One operation per line: "push x" (integer x from -999 to 999), "resize n" (n from 0 to 16) or "clear". At most 30 operations, and the capacity may not grow past 16 slots (it doubles, so 16 pushes fit).',
  options: [],
  examples: [
    { name: 'Push, then clear and reuse', input: 'push 7\npush 3\npush 9\npush 4\nclear\npush 5' },
    { name: 'Nine pushes: 1, 2, 4, 8, 16', input: 'push 4\npush 8\npush 15\npush 16\npush 23\npush 42\npush 7\npush 1\npush 9' },
    { name: 'resize asks for an exact size', input: 'push 5\nresize 6\npush 8\nresize 2' },
  ],
  parse,
  trace,
  Renderer: BufferRenderer,
};

export default dynamicArray;
