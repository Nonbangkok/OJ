import type { AlgorithmModule, ParseError, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { byLine, parseIntStrict, splitLines, tokens } from '../../parseUtil';
import BufferRenderer, { MAX_CAP, type BufferPanel, type BufferView } from '../../renderers/data-structures/BufferRenderer';
import {
  cellsOf, ENSURE_CODE, ensureCapacitySteps, findEnsureLines, grownCap, marksAt, standardVars, withTraceSize, type Emit, type Vec,
} from './vecSim';

export type { BufferView };

export interface ShiftingInput {
  /** The vector's contents before the first operation (built by push_back, so its capacity is the next power of two). */
  init: number[];
  ops: ({ kind: 'insert'; pos: number; x: number } | { kind: 'erase'; pos: number } | { kind: 'remove'; bad: number })[];
}

const LIMITS = { ops: 15, init: 12, value: { min: -999, max: 999 } };

// Copied from CP-Author: insert from hp_vec05_insert/solution.h and erase from hp_vec04_erase/solution.h (whole
// bodies, guards and comments included), push_back from hp_vec03_pop_front/meta.json "declarations", expand and
// ensureCapacity from dynamic-array.md / vector.h, and the erase-many loop (two pointers r and w) from
// shifting-elements.md. The `namespace CP { class vector { ... } }` frame, the declarations of insert and erase,
// the remove_all function that wraps the lesson's loop, and main are a wrapper added here.
// The `// Your code here` lines are template markers copied from solution.h.
/** A backtick, which cannot appear raw inside the template literal below (hp_vec05_insert's comment quotes `value`). */
const BT = '`';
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

  void insert(size_t pos, const T &value);
  void erase(size_t pos);

  // จาก shifting-elements.md (โค้ดลบหลายตัวด้วย r กับ w) ห่อเป็นฟังก์ชัน remove_all
  void remove_all(const T &bad)
  {
    size_t w = 0;
    for (size_t r = 0; r < mSize; r++)
    {
      if (!(mData[r] == bad))
        mData[w++] = mData[r];
    }
    mSize = w;
  }
};
}  // namespace CP

// จาก hp_vec05_insert/solution.h
template <typename T>
void CP::vector<T>::insert(size_t pos, const T &value)
{
  // Your code here
  if (pos > mSize)
  {
    return;
  }
  // Copy the value first: ${BT}value${BT} may be a reference to an element of this
  // very vector, and the shift below would then move it out from under us.
  T hold = value;
  ensureCapacity(mSize + 1);
  for (size_t i = mSize; i > pos; i--)
  {
    mData[i] = mData[i - 1];
  }
  mData[pos] = hold;
  mSize++;
}

// จาก hp_vec04_erase/solution.h
template <typename T>
void CP::vector<T>::erase(size_t pos)
{
  // Your code here
  if (pos >= mSize)
  {
    return;
  }
  for (size_t i = pos + 1; i < mSize; i++)
  {
    mData[i - 1] = mData[i];
  }
  mSize--;
}

int main()
{
  CP::vector<int> v;
  int n;
  cin >> n;
  for (int k = 0; k < n; k++)
  {
    int x;
    cin >> x;
    v.push_back(x);
  }
  string op;
  while (cin >> op)
  {
    if (op == "insert")
    {
      size_t pos;
      int x;
      cin >> pos >> x;
      v.insert(pos, x);
    }
    else if (op == "erase")
    {
      size_t pos;
      cin >> pos;
      v.erase(pos);
    }
    else
    {
      int bad;
      cin >> bad;
      v.remove_all(bad);
    }
  }
}`;

const at = lineFinder(code, 'shifting elements');
const L = (() => {
  const ensure = findEnsureLines(at);
  const insertFn = at('void CP::vector<T>::insert(size_t pos, const T &value)');
  const eraseFn = at('void CP::vector<T>::erase(size_t pos)');
  const removeFn = at('void remove_all(const T &bad)');
  const mainFn = at('int main()');
  return {
    ...ensure,
    mainBuild: at('for (int k = 0; k < n; k++)', mainFn),
    mainBuildCall: at('v.push_back(x);', mainFn),
    insGuard: at('if (pos > mSize)', insertFn),
    insValue: at('T hold = value;', insertFn),
    insEnsure: at('ensureCapacity(mSize + 1);', insertFn),
    insFor: at('for (size_t i = mSize; i > pos; i--)', insertFn),
    insShift: at('mData[i] = mData[i - 1];', insertFn),
    insWrite: at('mData[pos] = hold;', insertFn),
    insSize: at('mSize++;', insertFn),
    eraseGuard: at('if (pos >= mSize)', eraseFn),
    eraseFor: at('for (size_t i = pos + 1; i < mSize; i++)', eraseFn),
    eraseShift: at('mData[i - 1] = mData[i];', eraseFn),
    eraseSize: at('mSize--;', eraseFn),
    rmW: at('size_t w = 0;', removeFn),
    rmFor: at('for (size_t r = 0; r < mSize; r++)', removeFn),
    rmIf: at('if (!(mData[r] == bad))', removeFn),
    rmKeep: at('mData[w++] = mData[r];', removeFn),
    rmSize: at('mSize = w;', removeFn),
    mainInsert: at('if (op == "insert")', mainFn),
    mainInsertCall: at('v.insert(pos, x);', mainFn),
    mainErase: at('else if (op == "erase")', mainFn),
    mainEraseCall: at('v.erase(pos);', mainFn),
    mainRemoveCall: at('v.remove_all(bad);', mainFn),
  };
})();

function parse(text: string) {
  const lines = splitLines(text);
  if (lines.length === 0) {
    return { ok: false as const, errors: [{ line: 1, message: `Expected the starting vector: 1 to ${LIMITS.init} integers.` }] };
  }
  const errors: ParseError[] = [];
  const first = tokens(lines[0]);
  const init = first.map((t) => parseIntStrict(t, LIMITS.value));
  if (first.length < 1 || first.length > LIMITS.init || init.some((v) => v === null)) {
    errors.push({
      line: 1,
      message: `Must be 1 to ${LIMITS.init} integers from ${LIMITS.value.min} to ${LIMITS.value.max}, separated by spaces.`,
    });
  }
  const ops: ShiftingInput['ops'] = [];
  let size = first.length;
  let cap = 1;
  while (cap < size) cap *= 2;
  lines.slice(1).forEach((line, k) => {
    const lineNo = k + 2;
    if (k >= LIMITS.ops) {
      if (k === LIMITS.ops) errors.push({ line: lineNo, message: `At most ${LIMITS.ops} operations are allowed.` });
      return;
    }
    const t = tokens(line);
    const num = (token: string, min: number, max: number) => parseIntStrict(token, { min, max });
    if (t.length === 0) {
      errors.push({ line: lineNo, message: 'Blank line: write "insert pos x", "erase pos" or "remove x".' });
    } else if (t[0] === 'insert') {
      const pos = t.length === 3 ? num(t[1], 0, size) : null;
      const x = t.length === 3 ? num(t[2], LIMITS.value.min, LIMITS.value.max) : null;
      if (pos === null || x === null) {
        errors.push({ line: lineNo, message: `"insert pos x" needs pos from 0 to ${size} (the current size) and an integer x from ${LIMITS.value.min} to ${LIMITS.value.max}.` });
      } else if (grownCap(cap, size + 1) > MAX_CAP) {
        errors.push({ line: lineNo, message: `This would grow the capacity to ${grownCap(cap, size + 1)}; at most ${MAX_CAP} slots fit on screen.` });
      } else {
        cap = grownCap(cap, size + 1);
        size++;
        ops.push({ kind: 'insert', pos, x });
      }
    } else if (t[0] === 'erase') {
      const pos = t.length === 2 && size > 0 ? num(t[1], 0, size - 1) : null;
      if (pos === null) {
        errors.push({ line: lineNo, message: size === 0 ? 'The vector is empty: nothing to erase.' : `"erase pos" needs pos from 0 to ${size - 1} (the current size minus 1).` });
      } else {
        size--;
        ops.push({ kind: 'erase', pos });
      }
    } else if (t[0] === 'remove') {
      const bad = t.length === 2 ? num(t[1], LIMITS.value.min, LIMITS.value.max) : null;
      if (bad === null) {
        errors.push({ line: lineNo, message: `"remove x" needs one integer x from ${LIMITS.value.min} to ${LIMITS.value.max}.` });
      } else {
        // The size after a remove depends on the contents, so replay the values.
        ops.push({ kind: 'remove', bad });
        const values = replay(init as number[], ops);
        size = values.length;
      }
    } else {
      errors.push({ line: lineNo, message: 'Each operation line must be "insert pos x", "erase pos" or "remove x".' });
    }
  });
  if (errors.length > 0) return { ok: false as const, errors: byLine(errors) };
  return { ok: true as const, value: { init: init as number[], ops } };
}

/** The contents after the operations (used by parse to keep `erase pos` and `insert pos x` in range). */
function replay(init: number[], ops: ShiftingInput['ops']): number[] {
  const a = [...init];
  for (const op of ops) {
    if (op.kind === 'insert') a.splice(op.pos, 0, op.x);
    else if (op.kind === 'erase') a.splice(op.pos, 1);
    else {
      let w = 0;
      for (const v of a) if (v !== op.bad) a[w++] = v;
      a.length = w;
    }
  }
  return a;
}

function trace({ init, ops }: ShiftingInput): Step<BufferView>[] {
  let cap = 1;
  while (cap < init.length) cap *= 2;
  const vec: Vec = { data: [...init, ...Array<number | null>(cap - init.length).fill(null)], size: init.length, cap };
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
  const main = (states: Record<number, 'write' | 'read'> = {}, marks: Record<string, number | null> = {}): BufferPanel => ({
    name: 'mData',
    cells: cellsOf(vec.data, vec.size, states),
    marks: marksAt(vec.data.length, marks),
  });

  emit(
    [L.mainBuild, L.mainBuildCall],
    `เริ่มจาก vector ที่ push_back มาแล้ว ${vec.size} ตัว จึงจุได้ ${vec.cap} ช่อง (mCap โตเป็นสองเท่าตอนเต็ม) ช่องที่เหลือเป็นเส้นประ`,
    [main()],
  );

  for (const op of ops) {
    if (op.kind === 'insert') {
      const { pos, x } = op;
      opText = `insert ${pos} ${x}`;
      emit([L.mainInsert, L.mainInsertCall], `${opText}: แทรก ${x} ที่ดัชนี ${pos} ตัวที่อยู่ตั้งแต่ดัชนี ${pos} เป็นต้นไปต้องขยับไปทางขวา (ตอนนี้ mSize = ${vec.size})`, [main({}, { pos })], { pos, x });
      emit(
        [L.insGuard],
        `if (pos > mSize): pos = ${pos} ไม่เกิน mSize (${vec.size}) ตำแหน่งนี้ใช้ได้ จึงไม่ return`,
        [main({}, { pos })],
        { pos, value: x, 'pos > mSize': false },
      );
      held = { label: 'hold', value: x };
      emit(
        [L.insValue],
        `T hold = value copy ${x} เก็บไว้ในตัวแปร hold ก่อน เพราะ value อาจเป็น reference ไปที่ช่องในอาเรย์เดียวกัน การเลื่อนจะย้ายมันหนีไป`,
        [main({}, { pos })],
        { pos, value: x, hold: x },
      );
      emit([L.insEnsure], `ensureCapacity(mSize + 1) = ensureCapacity(${vec.size + 1}) ขอที่ให้ตัวเพิ่มก่อนเลื่อน`, [main({}, { pos })], { pos, value: x, hold: x });
      ensureCapacitySteps(vec, vec.size + 1, L, emit, marksAt(vec.data.length, { pos }));
      if (vec.size === pos) {
        emit(
          [L.insFor],
          `i = mSize = ${vec.size} และ pos = ${pos} เงื่อนไข i > pos เป็นเท็จตั้งแต่แรก แทรกท้ายสุดจึงไม่ต้องเลื่อนตัวไหนเลย`,
          [main({}, { pos, i: vec.size })],
          { pos, value: x, hold: x, i: vec.size },
        );
      }
      for (let i = vec.size; i > pos; i--) {
        vec.data[i] = vec.data[i - 1];
        emit(
          [L.insFor, L.insShift],
          `i = ${i}: mData[${i}] = mData[${i - 1}] เลื่อน ${vec.data[i]} ไปทางขวาหนึ่งช่อง เดินจากขวาไปซ้ายเพื่อไม่เขียนทับตัวที่ยังไม่ได้ย้าย (ช่อง ${i - 1} ยังมีค่าเดิมค้างอยู่ รอถูกเขียนทับ)`,
          [main({ [i - 1]: 'read', [i]: 'write' }, { pos, i })],
          { pos, value: x, hold: x, i },
        );
      }
      vec.data[pos] = x;
      emit(
        [L.insWrite],
        `mData[pos] = hold: ช่อง ${pos} ว่างให้แล้ว (ค่าเดิมถูกเลื่อนไปหมด) เขียน ${x} ลงไป`,
        [main({ [pos]: 'write' }, { pos })],
        { pos, value: x, hold: x },
      );
      vec.size++;
      held = null;
      emit([L.insSize], `mSize++ เป็น ${vec.size} ช่อง ${vec.size - 1} กลายเป็นข้อมูลจริง แทรกเสร็จ`, [main({}, { pos })], { pos });
    } else if (op.kind === 'erase') {
      const { pos } = op;
      opText = `erase ${pos}`;
      emit([L.mainErase, L.mainEraseCall], `${opText}: ลบตัวที่ดัชนี ${pos} (ค่า ${vec.data[pos]}) ทุกตัวทางขวาต้องขยับมาซ้ายหนึ่งช่องเพื่ออุดรู`, [main({}, { pos })], { pos });
      emit(
        [L.eraseGuard],
        `if (pos >= mSize): pos = ${pos} น้อยกว่า mSize (${vec.size}) ตำแหน่งนี้มีข้อมูลจริง จึงไม่ return`,
        [main({}, { pos })],
        { pos, 'pos >= mSize': false },
      );
      if (pos + 1 >= vec.size) {
        emit(
          [L.eraseFor],
          `i = pos + 1 = ${pos + 1} ไม่น้อยกว่า mSize (${vec.size}) ลูปไม่ทำงาน เพราะตัวที่ลบเป็นตัวท้ายสุด ไม่มีใครต้องขยับ`,
          [main({}, { pos, i: pos + 1 })],
          { pos, i: pos + 1 },
        );
      }
      for (let i = pos + 1; i < vec.size; i++) {
        vec.data[i - 1] = vec.data[i];
        emit(
          [L.eraseFor, L.eraseShift],
          `i = ${i}: mData[${i - 1}] = mData[${i}] ขยับ ${vec.data[i - 1]} มาทางซ้ายหนึ่งช่อง ลูปเริ่มที่ i = pos + 1 แล้วเดินจากซ้ายไปขวาเพื่อไม่เขียนทับตัวที่ยังไม่ได้ย้าย`,
          [main({ [i]: 'read', [i - 1]: 'write' }, { pos, i })],
          { pos, i },
        );
      }
      vec.size--;
      emit(
        [L.eraseSize],
        `mSize-- เหลือ ${vec.size} ช่องท้ายสุด (ดัชนี ${vec.size}) ไม่นับเป็นข้อมูลแล้ว แต่ค่าเก่ายังค้างอยู่ในอาเรย์ (วาดจางเป็นเส้นประ)`,
        [main({}, { pos })],
        { pos },
      );
    } else {
      const { bad } = op;
      opText = `remove ${bad}`;
      emit([L.mainRemoveCall], `${opText}: ลบทุกตัวที่เท่ากับ ${bad} ในรอบเดียวด้วยสองพอยน์เตอร์ r อ่านทุกตัว w ชี้ช่องถัดไปที่จะเขียน`, [main()], { bad });
      let w = 0;
      emit([L.rmW], 'w = 0 ช่องแรกที่จะเขียนคือดัชนี 0', [main({}, { w })], { bad, w });
      const size = vec.size;
      for (let r = 0; r < size; r++) {
        const value = vec.data[r] as number;
        const keep = value !== bad;
        emit(
          [L.rmFor, L.rmIf],
          keep
            ? `r = ${r}: mData[r] = ${value} ไม่เท่ากับ ${bad} จึงเก็บไว้`
            : `r = ${r}: mData[r] = ${value} เท่ากับ ${bad} ข้ามตัวนี้ไป (w ไม่ขยับ ช่อง ${w} จะถูกตัวถัดไปมาเขียนทับ)`,
          [main({ [r]: 'read' }, { r, w })],
          { bad, r, w, 'mData[r] == bad': !keep },
        );
        if (keep) {
          vec.data[w] = value;
          const at = w;
          w++;
          emit(
            [L.rmKeep],
            `mData[w++] = mData[r]: เขียน ${value} ลงช่อง ${at} แล้ว w เป็น ${w}${at === r ? ' (ช่องเดียวกับ r จึงไม่มีอะไรเปลี่ยน)' : ''}`,
            [main({ [at]: 'write', ...(at === r ? {} : { [r]: 'read' }) }, { r, w })],
            { bad, r, w },
          );
        }
      }
      vec.size = w;
      emit(
        [L.rmSize],
        `mSize = w เป็น ${w} ตัวที่เก็บไว้เรียงติดกันตั้งแต่ดัชนี 0 ถึง ${Math.max(w - 1, 0)} ส่วนท้ายที่เหลือเป็นค่าค้างที่ไม่นับแล้ว ทุกตัวถูกอ่านครั้งเดียวและเขียนไม่เกินครั้งเดียว จึงเป็น O(n)`,
        [main()],
        { bad, w },
      );
    }
  }
  return withTraceSize(steps);
}

const shiftingElements: AlgorithmModule<ShiftingInput, BufferView> = {
  code,
  inputFormat:
    'Line 1: the starting vector, 1 to 12 integers (-999 to 999) separated by spaces. Then up to 15 operations, one per line: "insert pos x" (pos from 0 to the current size), "erase pos" (pos below the current size) or "remove x" (delete every element equal to x). The capacity may not grow past 16 slots.',
  options: [],
  examples: [
    { name: 'Insert and erase in the middle', input: '10 20 30 40 50\ninsert 1 99\nerase 3' },
    { name: 'A full array expands before it shifts', input: '4 8 15 16\ninsert 0 7\nerase 4' },
    { name: 'Remove every 3 with two pointers', input: '3 1 3 3 2 5 3\nremove 3' },
  ],
  parse,
  trace,
  Renderer: BufferRenderer,
};

export default shiftingElements;
