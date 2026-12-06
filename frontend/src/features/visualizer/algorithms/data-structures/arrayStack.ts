import type { AlgorithmModule, ParseError, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { byLine, parseIntStrict, splitLines, tokens } from '../../parseUtil';
import BufferRenderer, { MAX_CAP, type BufferPanel, type BufferView } from '../../renderers/data-structures/BufferRenderer';
import {
  cellsOf, ENSURE_CODE, ensureCapacitySteps, findEnsureLines, grownCap, marksAt, newVec, standardVars, withTraceSize, type Emit, type Vec,
} from './vecSim';

export type { BufferView };

export interface StackInput {
  ops: ({ kind: 'push'; x: number } | { kind: 'pop' } | { kind: 'top' } | { kind: 'at'; k: number })[];
}

const LIMITS = { ops: 30, x: { min: -999, max: 999 } };

// Copied from CP-Author/header-problems/lib/stack.h (the fields including aux, the default constructor, expand,
// ensureCapacity), trimmed to what a run touches (no copy constructor, destructor or empty / size). push and pop
// are copied verbatim from hp_stk01_top/meta.json "declarations", top from hp_stk01_top/solution.h and at from
// hp_stk03_at/solution.h (each marked above it). The `namespace CP { class stack { ... } }` frame, the
// declarations of top and at, and main are a wrapper added here.
// The `// Your code here` lines are template markers copied from solution.h.
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

namespace CP {
template <typename T>
class stack
{
protected:
  T *mData;
  size_t mCap;
  size_t mSize;
  int aux;

${ENSURE_CODE}

public:
  stack() : mData(new T[1]()), mCap(1), mSize(0), aux(0) {}

  // จาก hp_stk01_top/meta.json (declarations)
  void push(const T &element)
  {
    ensureCapacity(mSize + 1);
    mData[mSize] = element;
    mSize++;
  }

  // จาก hp_stk01_top/meta.json (declarations)
  void pop()
  {
    if (mSize > 0)
      mSize--;
  }

  const T &top() const;
  const T &at(size_t k) const;
};
}  // namespace CP

// จาก hp_stk01_top/solution.h
template <typename T>
const T &CP::stack<T>::top() const
{
  // Your code here
  return mData[mSize - 1];
}

// จาก hp_stk03_at/solution.h
template <typename T>
const T &CP::stack<T>::at(size_t k) const
{
  // Your code here
  return mData[mSize - 1 - k];
}

int main()
{
  CP::stack<int> s;
  string op;
  while (cin >> op)
  {
    if (op == "push")
    {
      int x;
      cin >> x;
      s.push(x);
    }
    else if (op == "pop")
    {
      s.pop();
    }
    else if (op == "top")
    {
      cout << s.top() << "\n";
    }
    else
    {
      size_t k;
      cin >> k;
      cout << s.at(k) << "\n";
    }
  }
}`;

const at = lineFinder(code, 'array stack');
const L = (() => {
  const ensure = findEnsureLines(at);
  const pushFn = at('void push(const T &element)');
  const popFn = at('void pop()');
  const topFn = at('const T &CP::stack<T>::top() const');
  const atFn = at('const T &CP::stack<T>::at(size_t k) const');
  const mainFn = at('int main()');
  return {
    ...ensure,
    ctor: at('stack() : mData(new T[1]()), mCap(1), mSize(0), aux(0) {}'),
    decl: at('CP::stack<int> s;', mainFn),
    pushEnsure: at('ensureCapacity(mSize + 1);', pushFn),
    pushStore: at('mData[mSize] = element;', pushFn),
    pushSize: at('mSize++;', pushFn),
    popIf: at('if (mSize > 0)', popFn),
    popBody: at('mSize--;', popFn),
    topBody: at('return mData[mSize - 1];', topFn),
    atBody: at('return mData[mSize - 1 - k];', atFn),
    mainPush: at('if (op == "push")', mainFn),
    mainPushCall: at('s.push(x);', mainFn),
    mainPop: at('else if (op == "pop")', mainFn),
    mainPopCall: at('s.pop();', mainFn),
    mainTop: at('else if (op == "top")', mainFn),
    mainTopCall: at('s.top()', mainFn),
    mainAtCall: at('s.at(k)', mainFn),
  };
})();

function parse(text: string) {
  const lines = splitLines(text);
  if (lines.length === 0) {
    return { ok: false as const, errors: [{ line: 1, message: 'Enter at least one operation: "push x", "pop", "top" or "at k", one per line.' }] };
  }
  const errors: ParseError[] = [];
  const ops: StackInput['ops'] = [];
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
      errors.push({ line: lineNo, message: 'Blank line: write "push x", "pop", "top" or "at k".' });
    } else if (t[0] === 'push') {
      const x = t.length === 2 ? parseIntStrict(t[1], LIMITS.x) : null;
      if (x === null) errors.push({ line: lineNo, message: `"push x" needs one integer x between ${LIMITS.x.min} and ${LIMITS.x.max}.` });
      else if (grownCap(cap, size + 1) > MAX_CAP) errors.push({ line: lineNo, message: `The stack can hold at most ${MAX_CAP} elements.` });
      else {
        cap = grownCap(cap, size + 1);
        size++;
        ops.push({ kind: 'push', x });
      }
    } else if (t[0] === 'pop' || t[0] === 'top') {
      if (t.length !== 1) errors.push({ line: lineNo, message: `"${t[0]}" takes no argument.` });
      else if (size === 0) errors.push({ line: lineNo, message: `${t[0]} on an empty stack: push something first.` });
      else {
        if (t[0] === 'pop') size--;
        ops.push({ kind: t[0] });
      }
    } else if (t[0] === 'at') {
      const k = t.length === 2 && size > 0 ? parseIntStrict(t[1], { min: 0, max: size - 1 }) : null;
      if (k === null) {
        errors.push({ line: lineNo, message: size === 0 ? 'at on an empty stack: push something first.' : `"at k" needs k from 0 to ${size - 1} (0 is the top).` });
      } else ops.push({ kind: 'at', k });
    } else {
      errors.push({ line: lineNo, message: 'Each line must be "push x", "pop", "top" or "at k".' });
    }
  });
  if (errors.length > 0) return { ok: false as const, errors: byLine(errors) };
  return { ok: true as const, value: { ops } };
}

function trace({ ops }: StackInput): Step<BufferView>[] {
  const vec: Vec = newVec();
  const steps: Step<BufferView>[] = [];
  let opText = 'start';

  const emit: Emit = (line, narration, panels, vars = {}) =>
    steps.push({
      line,
      narration,
      vars: { ...standardVars(vec, panels), aux: 0, ...vars },
      view: {
        layout: 'grid',
        panels: panels.map((p) => ({ ...p, cells: p.cells.map((c) => ({ ...c })), marks: p.marks?.map((m) => ({ ...m })) })),
        facts: [{ label: 'mSize', value: vec.size }, { label: 'mCap', value: vec.cap }],
        held: null,
        op: opText,
      },
    });
  /** top = mData[mSize - 1]; mSize points at the slot the next push writes. */
  const stackMarks = () => marksAt(vec.data.length, { top: vec.size > 0 ? vec.size - 1 : null, mSize: vec.size });
  const main = (states: Record<number, 'write' | 'read'> = {}, extra: Record<string, number | null> = {}): BufferPanel => ({
    name: 'mData',
    cells: cellsOf(vec.data, vec.size, states),
    marks: [...stackMarks(), ...marksAt(vec.data.length, extra)],
  });

  emit(
    [L.decl, L.ctor],
    'เริ่มจากสแตกว่าง: จองอาเรย์ 1 ช่อง (mCap = 1) mSize = 0 ตัวล่างสุดของสแตกจะอยู่ที่ mData[0] และ top อยู่ที่ mData[mSize - 1] เสมอ',
    [main()],
  );

  for (const op of ops) {
    if (op.kind === 'push') {
      opText = `push ${op.x}`;
      emit([L.mainPush, L.mainPushCall], `${opText}: เรียก s.push(${op.x}) ตอนนี้ mSize = ${vec.size}`, [main()], { x: op.x });
      emit([L.pushEnsure], `ขอที่ก่อนเขียนเสมอ ensureCapacity(mSize + 1) = ensureCapacity(${vec.size + 1})`, [main()], { x: op.x });
      ensureCapacitySteps(vec, vec.size + 1, L, emit, stackMarks());
      vec.data[vec.size] = op.x;
      emit(
        [L.pushStore],
        `mData[mSize] = element: เขียน ${op.x} ลงช่อง ${vec.size} ซึ่งอยู่เหนือ top เดิม ไม่ต้องเลื่อนตัวไหนเลย`,
        [main({ [vec.size]: 'write' })],
        { x: op.x },
      );
      vec.size++;
      emit([L.pushSize], `mSize++ เป็น ${vec.size} ตอนนี้ top คือ mData[${vec.size - 1}] = ${op.x}`, [main()], { x: op.x });
    } else if (op.kind === 'pop') {
      const top = vec.data[vec.size - 1];
      opText = 'pop';
      emit([L.mainPop, L.mainPopCall], `pop: เรียก s.pop() จะเอา top (ดัชนี ${vec.size - 1} ค่า ${top}) ออก`, [main()]);
      emit([L.popIf], `if (mSize > 0): mSize = ${vec.size} มากกว่า 0 สแตกไม่ว่าง จึงลด mSize ได้`, [main()], { 'mSize > 0': true });
      vec.size--;
      emit(
        [L.popBody],
        `mSize-- เป็น ${vec.size} แค่นี้จริง ๆ ช่อง ${vec.size} ไม่นับเป็นข้อมูลแล้ว แต่ค่า ${top} ยังค้างอยู่ในอาเรย์ (วาดจางเป็นเส้นประ) push ครั้งหน้าจะเขียนทับเอง${vec.size === 0 ? ' สแตกว่างแล้ว' : ` top ใหม่คือ mData[${vec.size - 1}] = ${vec.data[vec.size - 1]}`}`,
        [main()],
      );
    } else if (op.kind === 'top') {
      opText = 'top';
      emit([L.mainTop, L.mainTopCall], 'top: เรียก s.top() เพื่ออ่านตัวบนสุด', [main()]);
      emit(
        [L.topBody],
        `return mData[mSize - 1]: mSize - 1 = ${vec.size - 1} จึงได้ ${vec.data[vec.size - 1]} อ่านอย่างเดียว ไม่เปลี่ยนอะไรในสแตก`,
        [main({ [vec.size - 1]: 'read' })],
        { 'mSize - 1': vec.size - 1 },
      );
    } else {
      const index = vec.size - 1 - op.k;
      opText = `at ${op.k}`;
      emit([L.mainAtCall], `${opText}: เรียก s.at(${op.k}) เพื่ออ่านตัวที่ ${op.k} นับจาก top (0 คือ top เอง)`, [main()], { k: op.k });
      emit(
        [L.atBody],
        `return mData[mSize - 1 - k]: ${vec.size} - 1 - ${op.k} = ${index} จึงได้ ${vec.data[index]}`,
        [main({ [index]: 'read' }, { [`top-${op.k}`]: index })],
        { k: op.k, 'mSize - 1 - k': index },
      );
    }
  }
  return withTraceSize(steps);
}

const arrayStack: AlgorithmModule<StackInput, BufferView> = {
  code,
  inputFormat:
    'One operation per line: "push x" (integer x from -999 to 999), "pop", "top" or "at k" (the k-th from the top, 0 is the top). At most 30 operations, at most 16 elements, and pop / top / at need enough elements.',
  options: [],
  examples: [
    { name: 'Push, pop and read the top', input: 'push 7\npush 2\npush 9\ntop\npop\npush 4\nat 1' },
    { name: 'Growing: 1, 2, 4 slots', input: 'push 5\npush 6\npush 7\npush 8\npush 9' },
    { name: 'Pop leaves stale values behind', input: 'push 3\npush 1\npush 4\npop\npop\npush 5' },
  ],
  parse,
  trace,
  Renderer: BufferRenderer,
};

export default arrayStack;
