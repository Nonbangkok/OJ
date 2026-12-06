import arrayStack from '../../../../features/visualizer/algorithms/data-structures/arrayStack';
import type { StackInput } from '../../../../features/visualizer/algorithms/data-structures/arrayStack';
import type { BufferView } from '../../../../features/visualizer/renderers/data-structures/BufferRenderer';
import type { Step } from '../../../../features/visualizer/types';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';

const errorsOf = (text: string) => {
  const r = arrayStack.parse(text, {});
  return 'errors' in r ? r.errors : [];
};
const valueOf = (text: string): StackInput => {
  const r = arrayStack.parse(text, {});
  if (!('value' in r)) throw new Error('parse failed');
  return r.value;
};
const codeLines = arrayStack.code.split('\n');
const textOf = (s: Step<BufferView>) => s.line.map((l) => codeLines[l - 1]).join('\n');
const fact = (s: Step<BufferView>, label: string) => s.view.facts.find((f) => f.label === label)?.value as number;
const live = (s: Step<BufferView>) => s.view.panels[0].cells.slice(0, fact(s, 'mSize')).map((c) => c.value);
const markOf = (s: Step<BufferView>, name: string) => s.view.panels[0].marks?.find((m) => m.name === name)?.index;

function randomOps(rnd: () => number): StackInput['ops'] {
  const ops: StackInput['ops'] = [];
  let size = 0;
  let cap = 1;
  const count = 1 + Math.floor(rnd() * 30);
  for (let i = 0; i < count; i++) {
    const r = rnd();
    if (r < 0.45 || size === 0) {
      const next = size + 1 > cap ? 2 * cap : cap;
      if (next > 16) continue;
      ops.push({ kind: 'push', x: Math.floor(rnd() * 1999) - 999 });
      cap = next;
      size++;
    } else if (r < 0.75) {
      ops.push({ kind: 'pop' });
      size--;
    } else if (r < 0.88) {
      ops.push({ kind: 'top' });
    } else {
      ops.push({ kind: 'at', k: Math.floor(rnd() * size) });
    }
  }
  return ops;
}

describe('array stack module', () => {
  it('parses every example', () => {
    expect(arrayStack.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of arrayStack.examples) expect(errorsOf(ex.input)).toEqual([]);
  });

  it('keeps the default example inside 15-60 steps', () => {
    const n = arrayStack.trace(valueOf(arrayStack.examples[0].input)).length;
    expect(n).toBeGreaterThanOrEqual(15);
    expect(n).toBeLessThanOrEqual(60);
  });

  it('parses CRLF, trailing blanks and spaces', () => {
    expect(valueOf('push 5 \r\npush -3\r\ntop\r\nat 1\r\npop\r\n\r\n').ops).toEqual([
      { kind: 'push', x: 5 }, { kind: 'push', x: -3 }, { kind: 'top' }, { kind: 'at', k: 1 }, { kind: 'pop' },
    ]);
  });

  it('rejects bad ops on their line', () => {
    expect(errorsOf('')).toEqual([expect.objectContaining({ line: 1 })]);
    expect(errorsOf('push 1\nshove 2').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('push').map((e) => e.line)).toEqual([1]);
    expect(errorsOf('push 1 2').map((e) => e.line)).toEqual([1]);
    expect(errorsOf('push 1000').map((e) => e.line)).toEqual([1]);
    expect(errorsOf('push 1\npop 1').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('push 1\n\npush 2').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('push 1\nat').map((e) => e.line)).toEqual([2]);
  });

  it('rejects pop, top and at on an empty stack, and at k >= mSize', () => {
    expect(errorsOf('pop').map((e) => e.line)).toEqual([1]);
    expect(errorsOf('top').map((e) => e.line)).toEqual([1]);
    expect(errorsOf('push 1\npop\npop').map((e) => e.line)).toEqual([3]);
    expect(errorsOf('push 1\npush 2\nat 1').map((e) => e.line)).toEqual([]);
    expect(errorsOf('push 1\npush 2\nat 2').map((e) => e.line)).toEqual([3]);
    expect(errorsOf('push 1\nat -1').map((e) => e.line)).toEqual([2]);
  });

  it('allows 30 operations and 16 elements, and rejects one more on its line', () => {
    const pushes = (n: number) => Array.from({ length: n }, (_, i) => `push ${i}`);
    expect(arrayStack.parse(pushes(16).join('\n'), {}).ok).toBe(true);
    expect(errorsOf(pushes(17).join('\n')).map((e) => e.line)).toEqual([17]);
    const ops = (n: number) => Array.from({ length: n }, (_, i) => (i % 2 === 0 ? 'push 1' : 'pop'));
    expect(arrayStack.parse(ops(30).join('\n'), {}).ok).toBe(true);
    expect(errorsOf(ops(31).join('\n')).map((e) => e.line)).toEqual([31]);
    // popping does not hand the capacity back, but it does make room in the same slots
    expect(errorsOf([...pushes(16), 'pop', 'push 1'].join('\n')).map((e) => e.line)).toEqual([]);
  });

  it('matches a JS array used as a stack on 300 seeded random runs, and the top is always mData[mSize - 1]', () => {
    const rnd = mulberry32(31);
    for (let t = 0; t < 300; t++) {
      const ops = randomOps(rnd);
      const steps = arrayStack.trace({ ops });
      expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
      const ref: number[] = [];
      let tops = 0;
      for (const op of ops) {
        if (op.kind === 'push') ref.push(op.x);
        else if (op.kind === 'pop') ref.pop();
        else tops++;
      }
      const last = steps[steps.length - 1];
      expect(live(last)).toEqual(ref);
      const topSteps = steps.filter((s) => textOf(s).includes('return mData[mSize - 1];'));
      expect(topSteps.length).toBe(ops.filter((o) => o.kind === 'top').length);
      expect(tops).toBe(ops.filter((o) => o.kind === 'top' || o.kind === 'at').length);
      for (const s of steps) {
        expect(fact(s, 'mSize')).toBeLessThanOrEqual(fact(s, 'mCap'));
        if (fact(s, 'mSize') > 0 && !textOf(s).includes('expand') && markOf(s, 'top') !== undefined) {
          expect(markOf(s, 'top')).toBe(fact(s, 'mSize') - 1);
        }
      }
    }
  });

  it('lights the statement each kind of step depicts', () => {
    const steps = arrayStack.trace(valueOf('push 7\npush 3\ntop\nat 1\npop'));
    const has = (needle: string) => steps.filter((s) => textOf(s).includes(needle));
    expect(has('s.push(x);')).toHaveLength(2);
    expect(has('ensureCapacity(mSize + 1);')).toHaveLength(2);
    expect(has('mData[mSize] = element;')).toHaveLength(2);
    expect(has('mSize++;')).toHaveLength(2);
    expect(has('s.top()')).toHaveLength(1);
    expect(has('return mData[mSize - 1];')).toHaveLength(1);
    expect(has('s.at(k)')).toHaveLength(1);
    expect(has('return mData[mSize - 1 - k];')).toHaveLength(1);
    expect(has('s.pop();')).toHaveLength(1);
    expect(has('if (mSize > 0)')).toHaveLength(1);
    expect(has('mSize--;')).toHaveLength(1);
  });

  it('push writes at index mSize, pop only lowers mSize and leaves the value behind', () => {
    const steps = arrayStack.trace(valueOf('push 7\npush 3\npop'));
    const store = steps.filter((s) => textOf(s).includes('mData[mSize] = element;'));
    expect(store.map((s) => s.view.panels[0].cells.findIndex((c) => c.state === 'write'))).toEqual([0, 1]);
    const pop = steps.find((s) => textOf(s).includes('mSize--;')) as Step<BufferView>;
    expect(fact(pop, 'mSize')).toBe(1);
    expect(pop.view.panels[0].cells[1]).toEqual({ value: 3, state: 'spare' });
    expect(markOf(pop, 'top')).toBe(0);
  });

  it('at(k) reads k below the top', () => {
    const steps = arrayStack.trace(valueOf('push 7\npush 3\npush 9\nat 2'));
    const read = steps.find((s) => textOf(s).includes('return mData[mSize - 1 - k];')) as Step<BufferView>;
    expect(read.view.panels[0].cells[0].state).toBe('read');
    expect(read.vars.k).toBe(2);
  });

  it('a full stack expands before the write, doubling the capacity', () => {
    const steps = arrayStack.trace(valueOf('push 1\npush 2\npush 3'));
    expect(steps.filter((s) => textOf(s).includes('arr[i] = mData[i];'))).toHaveLength(3); // 1 then 2 elements
    expect(fact(steps[steps.length - 1], 'mCap')).toBe(4);
  });

  it('keeps the worst case under MAX_STEPS', () => {
    const lines = [...Array.from({ length: 16 }, (_, i) => `push ${i}`)];
    while (lines.length < 30) lines.push(lines.length % 2 ? 'push 5' : 'pop');
    expect(arrayStack.trace(valueOf(lines.join('\n'))).length).toBeLessThan(VISUALIZER.MAX_STEPS);
  });
});
