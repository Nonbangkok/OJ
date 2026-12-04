import dynamicArray from '../../../../features/visualizer/algorithms/data-structures/dynamicArray';
import type { DynamicArrayInput } from '../../../../features/visualizer/algorithms/data-structures/dynamicArray';
import type { BufferView } from '../../../../features/visualizer/renderers/data-structures/BufferRenderer';
import type { Step } from '../../../../features/visualizer/types';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';

const errorsOf = (text: string) => {
  const r = dynamicArray.parse(text, {});
  return 'errors' in r ? r.errors : [];
};
const valueOf = (text: string): DynamicArrayInput => {
  const r = dynamicArray.parse(text, {});
  if (!('value' in r)) throw new Error('parse failed');
  return r.value;
};
const codeLines = dynamicArray.code.split('\n');
const textOf = (s: Step<BufferView>) => s.line.map((l) => codeLines[l - 1]).join('\n');
const fact = (s: Step<BufferView>, label: string) => s.view.facts.find((f) => f.label === label)?.value as number;

/** An independent model: a plain JS array plus the capacity rule of the lesson, written from scratch. */
function reference(ops: DynamicArrayInput['ops']) {
  const items: number[] = [];
  let cap = 1;
  let expands = 0;
  let copied = 0;
  const grow = (need: number) => {
    if (need > cap) {
      copied += items.length;
      cap = need > 2 * cap ? need : 2 * cap;
      expands++;
    }
  };
  for (const op of ops) {
    if (op.kind === 'push') {
      grow(items.length + 1);
      items.push(op.x);
    } else if (op.kind === 'resize') {
      grow(op.n);
      while (items.length < op.n) items.push(0);
      items.length = op.n;
    } else items.length = 0;
  }
  return { items, cap, expands, copied };
}

function randomOps(rnd: () => number): DynamicArrayInput['ops'] {
  const ops: DynamicArrayInput['ops'] = [];
  let size = 0;
  let cap = 1;
  const count = 1 + Math.floor(rnd() * 25);
  for (let i = 0; i < count; i++) {
    const r = rnd();
    if (r < 0.08) {
      ops.push({ kind: 'clear' });
      size = 0;
    } else if (r < 0.2) {
      const n = Math.floor(rnd() * 17);
      const next = n > cap ? Math.max(n, 2 * cap) : cap;
      if (next > 16) continue;
      ops.push({ kind: 'resize', n });
      cap = next;
      size = n;
    } else {
      const next = size + 1 > cap ? Math.max(size + 1, 2 * cap) : cap;
      if (next > 16) continue;
      ops.push({ kind: 'push', x: Math.floor(rnd() * 1999) - 999 });
      cap = next;
      size++;
    }
  }
  return ops;
}

describe('dynamic array module', () => {
  it('parses every example', () => {
    expect(dynamicArray.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of dynamicArray.examples) expect(errorsOf(ex.input)).toEqual([]);
  });

  it('keeps the default example inside 15-60 steps', () => {
    const n = dynamicArray.trace(valueOf(dynamicArray.examples[0].input)).length;
    expect(n).toBeGreaterThanOrEqual(15);
    expect(n).toBeLessThanOrEqual(60);
  });

  it('parses CRLF, trailing blanks and spaces', () => {
    expect(valueOf('push 5 \r\npush -3\r\nclear\r\nresize 4\r\n\r\n').ops).toEqual([
      { kind: 'push', x: 5 }, { kind: 'push', x: -3 }, { kind: 'clear' }, { kind: 'resize', n: 4 },
    ]);
  });

  it('rejects bad ops on their own line', () => {
    expect(errorsOf('')).toEqual([expect.objectContaining({ line: 1 })]);
    expect(errorsOf('push 1\npush_back 2').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('push').map((e) => e.line)).toEqual([1]);
    expect(errorsOf('push 1 2').map((e) => e.line)).toEqual([1]);
    expect(errorsOf('push 1000').map((e) => e.line)).toEqual([1]);
    expect(errorsOf('push 1.5').map((e) => e.line)).toEqual([1]);
    expect(errorsOf('clear 1').map((e) => e.line)).toEqual([1]);
    expect(errorsOf('resize').map((e) => e.line)).toEqual([1]);
    expect(errorsOf('resize -1').map((e) => e.line)).toEqual([1]);
    expect(errorsOf('resize 17').map((e) => e.line)).toEqual([1]);
    expect(errorsOf('push 1\n\npush 2').map((e) => e.line)).toEqual([2]);
  });

  it('allows 30 operations and rejects the 31st on its line', () => {
    const ops = (n: number) => Array.from({ length: n }, (_, i) => (i % 2 === 0 ? 'push 1' : 'clear'));
    expect(dynamicArray.parse(ops(30).join('\n'), {}).ok).toBe(true);
    expect(errorsOf(ops(31).join('\n')).map((e) => e.line)).toEqual([31]);
  });

  it('rejects growth past 16 slots on the op that causes it, and accepts exactly 16', () => {
    const pushes = (n: number) => Array.from({ length: n }, (_, i) => `push ${i}`);
    expect(dynamicArray.parse(pushes(16).join('\n'), {}).ok).toBe(true);
    expect(errorsOf(pushes(17).join('\n')).map((e) => e.line)).toEqual([17]);
    // resize 9 from capacity 1 makes capacity exactly 9; one more element would double it to 18
    expect(errorsOf('resize 9').map((e) => e.line)).toEqual([]);
    expect(errorsOf('resize 9\npush 1').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('resize 9\nresize 10').map((e) => e.line)).toEqual([2]);
    // clear does not give capacity back
    expect(errorsOf([...pushes(9), 'clear', 'resize 16'].join('\n')).map((e) => e.line)).toEqual([]);
  });

  it('matches an independent reference on 300 seeded random runs, and every step keeps 0 <= size <= cap', () => {
    const rnd = mulberry32(8);
    for (let t = 0; t < 300; t++) {
      const ops = randomOps(rnd);
      if (ops.length === 0) continue;
      const steps = dynamicArray.trace({ ops });
      expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
      const ref = reference(ops);
      const last = steps[steps.length - 1];
      expect(fact(last, 'mSize')).toBe(ref.items.length);
      expect(fact(last, 'mCap')).toBe(ref.cap);
      const live = last.view.panels[0].cells.slice(0, ref.items.length).map((c) => c.value);
      expect(live).toEqual(ref.items);
      expect(last.view.panels[0].cells).toHaveLength(ref.cap);
      const expandCopies = steps.filter((s) => textOf(s).includes('arr[i] = mData[i];')).length;
      expect(expandCopies).toBe(ref.copied);
      expect(steps.filter((s) => textOf(s).includes('delete[] mData;')).length).toBe(ref.expands);
      for (const s of steps) {
        expect(fact(s, 'mSize')).toBeGreaterThanOrEqual(0);
        expect(fact(s, 'mSize')).toBeLessThanOrEqual(fact(s, 'mCap'));
      }
    }
  });

  it('lights the statement each kind of step depicts', () => {
    const steps = dynamicArray.trace(valueOf('push 7\npush 3\npush 9\nresize 6\nclear'));
    const has = (needle: string) => steps.filter((s) => textOf(s).includes(needle));
    expect(has('v.push_back(x);').length).toBe(3);
    expect(has('ensureCapacity(mSize + 1);').length).toBe(3);
    expect(has('size_t s = (capacity > 2 * mCap) ? capacity : 2 * mCap;').length).toBe(3);
    expect(has('T *arr = new T[capacity]();').length).toBe(3);
    expect(has('delete[] mData;').length).toBe(3);
    expect(has('mData = arr;').length).toBe(3);
    expect(has('mCap = capacity;').length).toBe(3);
    expect(has('mData[mSize] = element;').length).toBe(3);
    expect(has('mSize++;').length).toBe(3);
    expect(has('v.resize(n);').length).toBe(1);
    expect(has('T init = T();').length).toBe(1);
    expect(has('mData[i] = init;').length).toBe(3);
    expect(has('mSize = n;').length).toBe(1);
    expect(has('v.clear();').length).toBe(1);
    expect(has('mSize = 0;').length).toBe(1);
  });

  it('draws the copy: old cell read, new cell written, then the old array is freed', () => {
    const steps = dynamicArray.trace(valueOf('push 7\npush 3\npush 9'));
    const copy = steps.filter((s) => textOf(s).includes('arr[i] = mData[i];'));
    expect(copy).toHaveLength(3); // 1 element at cap 1 -> 2, then 2 elements at cap 2 -> 4
    const first = copy[0].view.panels;
    expect(first.map((p) => p.name)).toEqual(['mData', 'arr']);
    expect(first[0].cells[0].state).toBe('read');
    expect(first[1].cells[0].state).toBe('write');
    expect(first[1].cells[0].value).toBe(7);
    expect(first[1].cells).toHaveLength(2);
    const freed = steps.find((s) => textOf(s).includes('delete[] mData;')) as Step<BufferView>;
    expect(freed.view.panels[0].note).toMatch(/delete/);
    // the capacity only changes at the mCap line
    const capLine = steps.find((s) => textOf(s).includes('mCap = capacity;')) as Step<BufferView>;
    const before = steps[steps.indexOf(capLine) - 1];
    expect(fact(before, 'mCap')).toBe(1);
    expect(fact(capLine, 'mCap')).toBe(2);
  });

  it('clear keeps the capacity and leaves the old values as faded spare cells', () => {
    const steps = dynamicArray.trace(valueOf('push 7\npush 3\nclear'));
    const last = steps[steps.length - 1];
    expect(fact(last, 'mSize')).toBe(0);
    expect(fact(last, 'mCap')).toBe(2);
    expect(last.view.panels[0].cells.map((c) => [c.value, c.state])).toEqual([[7, 'spare'], [3, 'spare']]);
  });

  it('keeps the worst case under MAX_STEPS', () => {
    // alternating clear / resize 16 keeps rewriting 16 cells; the longest single op list is 30 lines
    const lines = ['push 1', 'push 2', 'push 3', 'push 4', 'push 5', 'push 6', 'push 7', 'push 8', 'push 9'];
    while (lines.length < 30) lines.push(lines.length % 2 ? 'clear' : 'resize 16');
    const input = valueOf(lines.join('\n'));
    expect(dynamicArray.trace(input).length).toBeLessThan(VISUALIZER.MAX_STEPS);
  });
});
