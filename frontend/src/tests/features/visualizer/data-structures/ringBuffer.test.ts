import ringBuffer from '../../../../features/visualizer/algorithms/data-structures/ringBuffer';
import type { RingInput } from '../../../../features/visualizer/algorithms/data-structures/ringBuffer';
import type { BufferView } from '../../../../features/visualizer/renderers/data-structures/BufferRenderer';
import type { Step } from '../../../../features/visualizer/types';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';

const errorsOf = (text: string) => {
  const r = ringBuffer.parse(text, {});
  return 'errors' in r ? r.errors : [];
};
const valueOf = (text: string): RingInput => {
  const r = ringBuffer.parse(text, {});
  if (!('value' in r)) throw new Error('parse failed');
  return r.value;
};
const codeLines = ringBuffer.code.split('\n');
const textOf = (s: Step<BufferView>) => s.line.map((l) => codeLines[l - 1]).join('\n');
const fact = (s: Step<BufferView>, label: string) => s.view.facts.find((f) => f.label === label)?.value as number;
const cellsOf = (s: Step<BufferView>) => s.view.panels[0].cells;
/** The queue in order, read the way the lesson says: slot (mFront + i) % mCap. */
const order = (s: Step<BufferView>) => {
  const cap = fact(s, 'mCap');
  return Array.from({ length: fact(s, 'mSize') }, (_, i) => cellsOf(s)[(fact(s, 'mFront') + i) % cap].value);
};

function randomOps(rnd: () => number): RingInput['ops'] {
  const ops: RingInput['ops'] = [];
  let size = 0;
  let cap = 1;
  const count = 1 + Math.floor(rnd() * 30);
  for (let i = 0; i < count; i++) {
    if (size > 0 && (rnd() < 0.45)) {
      ops.push({ kind: 'pop' });
      size--;
    } else {
      const next = size + 1 > cap ? 2 * cap : cap;
      if (next > 16) continue;
      ops.push({ kind: 'push', x: Math.floor(rnd() * 1999) - 999 });
      cap = next;
      size++;
    }
  }
  return ops;
}

describe('ring buffer module', () => {
  it('parses every example', () => {
    expect(ringBuffer.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of ringBuffer.examples) expect(errorsOf(ex.input)).toEqual([]);
  });

  it('keeps the default example inside 15-60 steps', () => {
    const n = ringBuffer.trace(valueOf(ringBuffer.examples[0].input)).length;
    expect(n).toBeGreaterThanOrEqual(15);
    expect(n).toBeLessThanOrEqual(60);
  });

  it('wraps in the default example: a push lands below mFront, and the queue then expands from a wrapped state', () => {
    const steps = ringBuffer.trace(valueOf(ringBuffer.examples[0].input));
    const wrapped = steps.filter((s) => textOf(s).includes('mData[(mFront + mSize) % mCap] = element;')).filter((s) => cellsOf(s).findIndex((c) => c.state === 'write') < fact(s, 'mFront'));
    expect(wrapped.length).toBeGreaterThan(0);
    const expandSteps = steps.filter((s) => textOf(s).includes('arr[i] = mData[(mFront + i) % mCap];'));
    expect(expandSteps.length).toBeGreaterThan(0);
  });

  it('parses CRLF, trailing blanks and spaces', () => {
    expect(valueOf('push 5 \r\npush -3\r\npop\r\n\r\n').ops).toEqual([{ kind: 'push', x: 5 }, { kind: 'push', x: -3 }, { kind: 'pop' }]);
  });

  it('rejects bad ops on their line, and pop on an empty queue', () => {
    expect(errorsOf('')).toEqual([expect.objectContaining({ line: 1 })]);
    expect(errorsOf('push 1\nenqueue 2').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('push').map((e) => e.line)).toEqual([1]);
    expect(errorsOf('push 1 2').map((e) => e.line)).toEqual([1]);
    expect(errorsOf('push 1000').map((e) => e.line)).toEqual([1]);
    expect(errorsOf('push 1\npop 1').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('push 1\n\npush 2').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('pop').map((e) => e.line)).toEqual([1]);
    expect(errorsOf('push 1\npop\npop').map((e) => e.line)).toEqual([3]);
  });

  it('allows 30 operations and 16 elements, and rejects one more on its line', () => {
    const pushes = (n: number) => Array.from({ length: n }, (_, i) => `push ${i}`);
    expect(ringBuffer.parse(pushes(16).join('\n'), {}).ok).toBe(true);
    expect(errorsOf(pushes(17).join('\n')).map((e) => e.line)).toEqual([17]);
    const ops = (n: number) => Array.from({ length: n }, (_, i) => (i % 2 === 0 ? 'push 1' : 'pop'));
    expect(ringBuffer.parse(ops(30).join('\n'), {}).ok).toBe(true);
    expect(errorsOf(ops(31).join('\n')).map((e) => e.line)).toEqual([31]);
    expect(errorsOf([...pushes(16), 'pop', 'push 1'].join('\n')).map((e) => e.line)).toEqual([]);
  });

  it('matches a JS array queue on 300 seeded random runs, and mFront < mCap, mSize <= mCap on every step', () => {
    const rnd = mulberry32(404);
    for (let t = 0; t < 300; t++) {
      const ops = randomOps(rnd);
      const steps = ringBuffer.trace({ ops });
      expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
      const ref: number[] = [];
      for (const op of ops) {
        if (op.kind === 'push') ref.push(op.x);
        else ref.shift();
      }
      expect(order(steps[steps.length - 1])).toEqual(ref);
      for (const s of steps) {
        expect(fact(s, 'mSize')).toBeLessThanOrEqual(fact(s, 'mCap'));
        expect(fact(s, 'mFront')).toBeLessThan(fact(s, 'mCap'));
        // while the buffer is the one array on screen, the queue's order is preserved by every expand
      }
    }
  });

  it('push writes at (mFront + mSize) % mCap and pop moves mFront on by one around the ring', () => {
    const steps = ringBuffer.trace(valueOf('push 1\npush 2\npush 3\npop\npop\npush 4\npush 5'));
    // after 3 pushes cap is 4; two pops: mFront = 2
    const fronts = steps.filter((s) => textOf(s).includes('mFront = (mFront + 1) % mCap;'));
    expect(fronts.map((s) => fact(s, 'mFront'))).toEqual([1, 2]);
    const writes = steps.filter((s) => textOf(s).includes('mData[(mFront + mSize) % mCap] = element;'));
    expect(writes.map((s) => cellsOf(s).findIndex((c) => c.state === 'write'))).toEqual([0, 1, 2, 3, 0]);
  });

  it('the slots of the queue are exactly the used cells, and stale values stay as spare cells', () => {
    const steps = ringBuffer.trace(valueOf('push 1\npush 2\npush 3\npop\npop'));
    const last = steps[steps.length - 1];
    expect(cellsOf(last).map((c) => c.state)).toEqual(['spare', 'spare', 'used', 'spare']);
    expect(cellsOf(last).map((c) => c.value)).toEqual([1, 2, 3, null]);
  });

  it('expand copies in queue order and starts the new array at 0', () => {
    // cap 2 holding [6 at slot 1, 7 at slot 0]; push 8 expands to 4
    const steps = ringBuffer.trace(valueOf('push 5\npush 6\npop\npush 7\npush 8'));
    const copies = steps.filter((s) => textOf(s).includes('arr[i] = mData[(mFront + i) % mCap];'));
    expect(copies.length).toBe(1 + 2); // 1 element at cap 1 -> 2, then 2 elements at cap 2 -> 4
    const lastCopy = copies[copies.length - 1];
    expect(lastCopy.view.panels.map((p) => p.name)).toEqual(['mData', 'arr']);
    expect(lastCopy.view.panels[1].cells.map((c) => c.value).slice(0, 2)).toEqual([6, 7]);
    expect(lastCopy.view.panels[0].cells[fact(lastCopy, 'mFront') + 0]).toBeDefined();
    const front0 = steps.find((s) => textOf(s).includes('mFront = 0;') && fact(s, 'mCap') === 4) as Step<BufferView>;
    expect(fact(front0, 'mFront')).toBe(0);
    expect(order(front0)).toEqual([6, 7]);
  });

  it('lights the statement each kind of step depicts', () => {
    const steps = ringBuffer.trace(valueOf('push 5\npush 6\npop'));
    const has = (needle: string) => steps.filter((s) => textOf(s).includes(needle));
    expect(has('q.push(x);')).toHaveLength(2);
    expect(has('ensureCapacity(mSize + 1);')).toHaveLength(2);
    expect(has('mData[(mFront + mSize) % mCap] = element;')).toHaveLength(2);
    expect(has('mSize++;')).toHaveLength(2);
    expect(has('q.pop();')).toHaveLength(1);
    expect(has('mFront = (mFront + 1) % mCap;')).toHaveLength(1);
    expect(has('mSize--;')).toHaveLength(1);
    expect(has('T *arr = new T[capacity]();')).toHaveLength(1);
    expect(has('delete[] mData;')).toHaveLength(1);
    expect(has('mFront = 0;')).toHaveLength(1);
  });

  it('draws the queue as a ring', () => {
    const steps = ringBuffer.trace(valueOf('push 5'));
    expect(steps.every((s) => s.view.layout === 'ring')).toBe(true);
  });

  it('keeps the worst case under MAX_STEPS', () => {
    const lines = Array.from({ length: 16 }, (_, i) => `push ${i}`);
    while (lines.length < 30) lines.push(lines.length % 2 ? 'push 5' : 'pop');
    expect(ringBuffer.trace(valueOf(lines.join('\n'))).length).toBeLessThan(VISUALIZER.MAX_STEPS);
  });
});
