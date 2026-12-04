import heapOperations from '../../../../features/visualizer/algorithms/data-structures/heapOperations';
import type { HeapOpsInput } from '../../../../features/visualizer/algorithms/data-structures/heapOperations';
import type { HeapView } from '../../../../features/visualizer/renderers/TreeRenderer';
import type { Step } from '../../../../features/visualizer/types';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';

const maxO: Record<string, string> = { order: 'max' };
const minO: Record<string, string> = { order: 'min' };
const errorsOf = (text: string, options = maxO) => {
  const r = heapOperations.parse(text, options);
  return 'errors' in r ? r.errors : [];
};
const valueOf = (text: string, options = maxO): HeapOpsInput => {
  const r = heapOperations.parse(text, options);
  if (!('value' in r)) throw new Error('parse failed');
  return r.value;
};
const defaults = Object.fromEntries(heapOperations.options.map((o) => [o.key, o.defaultValue]));
const lines = (max: boolean) => (heapOperations.codeFor as (o: Record<string, string>) => string)(max ? maxO : minO).split('\n');

const textOf = (codeLines: string[], s: Step<HeapView>) => s.line.map((l) => codeLines[l - 1]).join('\n');
const sorted = (a: number[]) => [...a].sort((x, y) => x - y);
const isHeap = (v: (number | null)[], max: boolean) => {
  for (let c = 1; c < v.length; c++) {
    const p = (c - 1) >> 1;
    if (max ? (v[p] as number) < (v[c] as number) : (v[p] as number) > (v[c] as number)) return false;
  }
  return true;
};
/** The held multiset of a step: the slots plus tmp (the gap hides one value inside tmp). */
const held = (s: Step<HeapView>) => [...s.view.slots.filter((v): v is number => v !== null), ...(s.view.tmp === null ? [] : [s.view.tmp])];

function randomInput(rnd: () => number): HeapOpsInput {
  const n = 1 + Math.floor(rnd() * 31);
  const init = Array.from({ length: n }, () => Math.floor(rnd() * 1999) - 999);
  const ops = Array.from({ length: Math.floor(rnd() * 6) }, () => ({ i: Math.floor(rnd() * n), x: Math.floor(rnd() * 1999) - 999 }));
  return { init, ops, max: rnd() < 0.5 };
}

describe('heap operations module', () => {
  it('parses every example, covering both orders and an update', () => {
    expect(heapOperations.examples.length).toBeGreaterThanOrEqual(2);
    let sawMin = false;
    let sawUpdate = false;
    for (const ex of heapOperations.examples) {
      const options = { ...defaults, ...ex.options };
      expect(errorsOf(ex.input, options)).toEqual([]);
      if (options.order === 'min') sawMin = true;
      if (valueOf(ex.input, options).ops.length > 0) sawUpdate = true;
    }
    expect(sawMin).toBe(true);
    expect(sawUpdate).toBe(true);
  });

  it('keeps the default example inside 15-60 steps', () => {
    const n = heapOperations.trace(valueOf(heapOperations.examples[0].input)).length;
    expect(n).toBeGreaterThanOrEqual(15);
    expect(n).toBeLessThanOrEqual(60);
  });

  it('parses CRLF and trailing blanks, in both orders', () => {
    expect(valueOf('3 9 2 \r\nupdate 1 5\r\n\r\n')).toEqual({ init: [3, 9, 2], ops: [{ i: 1, x: 5 }], max: true });
    expect(valueOf('1', minO).max).toBe(false);
  });

  it('rejects a bad array on line 1', () => {
    expect(errorsOf('')).toEqual([expect.objectContaining({ line: 1 })]);
    expect(errorsOf('1 x 3').map((e) => e.line)).toEqual([1]);
    expect(errorsOf('1000').map((e) => e.line)).toEqual([1]);
    expect(errorsOf('1.5').map((e) => e.line)).toEqual([1]);
    const many = (n: number) => Array.from({ length: n }, (_, i) => i).join(' ');
    expect(heapOperations.parse(many(31), maxO).ok).toBe(true);
    expect(errorsOf(many(32)).map((e) => e.line)).toEqual([1]);
  });

  it('rejects bad updates on their line, and index out of range', () => {
    expect(errorsOf('1 2 3\nupdate 1').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('1 2 3\nupdate 3 5').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('1 2 3\nupdate 2 5').map((e) => e.line)).toEqual([]);
    expect(errorsOf('1 2 3\nupdate -1 5').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('1 2 3\nupdate 1 1000').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('1 2 3\nset 1 5').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('1 2 3\n\nupdate 1 5').map((e) => e.line)).toEqual([2]);
  });

  it('allows 10 updates and rejects the 11th on its line', () => {
    const ups = (n: number) => ['1 2 3', ...Array.from({ length: n }, () => 'update 0 1')];
    expect(heapOperations.parse(ups(10).join('\n'), maxO).ok).toBe(true);
    expect(errorsOf(ups(11).join('\n')).map((e) => e.line)).toEqual([12]);
  });

  it('codeFor changes only the Comp line, with the same line count', () => {
    const codeFor = heapOperations.codeFor as (o: Record<string, string>) => string;
    const mx = codeFor(maxO);
    const mn = codeFor(minO);
    expect(mx.split('\n').length).toBe(heapOperations.code.split('\n').length);
    expect(mn.split('\n').length).toBe(mx.split('\n').length);
    expect(mx).toContain('std::less<int>');
    expect(mn).toContain('std::greater<int>');
    expect(mx.split('\n').filter((l, i) => l !== mn.split('\n')[i])).toHaveLength(1);
    expect(mx).toContain('for (size_t i = mSize / 2; i-- > 0; )');
    expect(mx).toContain('fixDown(i);');
  });

  it('never swaps: sifting pulls neighbours into a gap and writes tmp once at the end', () => {
    expect(heapOperations.code).not.toMatch(/swap/);
  });

  it('build-heap calls fixDown on floor(n / 2) nodes, last parent first, and ends as a valid heap holding the same values', () => {
    const rnd = mulberry32(21);
    for (let t = 0; t < 300; t++) {
      const input = { ...randomInput(rnd), ops: [] };
      const steps = heapOperations.trace(input);
      expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
      const cl = lines(input.max);
      const lifted = steps.filter((s) => s.view.gap !== null && textOf(cl, s).includes('T tmp = mData[idx];'));
      expect(lifted.map((s) => s.view.gap)).toEqual(Array.from({ length: Math.floor(input.init.length / 2) }, (_, k) => Math.floor(input.init.length / 2) - 1 - k));
      const last = steps[steps.length - 1];
      expect(isHeap(last.view.slots, input.max)).toBe(true);
      expect(sorted(last.view.slots as number[])).toEqual(sorted(input.init));
      for (const s of steps) expect(sorted(held(s))).toEqual(sorted(input.init));
    }
  });

  it('after each update the array is a heap again with exactly the new value replacing the old', () => {
    const rnd = mulberry32(77);
    for (let t = 0; t < 300; t++) {
      const input = randomInput(rnd);
      if (input.ops.length === 0) continue;
      const steps = heapOperations.trace(input);
      const cl = lines(input.max);
      const marks = steps.map((s, i) => [i, textOf(cl, s)] as const).filter(([, text]) => text.includes('mData[i] = value;'));
      expect(marks).toHaveLength(input.ops.length);
      input.ops.forEach((op, k) => {
        const stored = marks[k][0];
        const end = k + 1 < marks.length ? marks[k + 1][0] : steps.length;
        // every step between the write and the next update keeps the multiset (slots plus tmp)
        for (let j = stored; j < end; j++) expect(sorted(held(steps[j]))).toEqual(sorted(held(steps[stored])));
        // the new value is in, the old one is gone
        const before = steps[stored - 1];
        const expected = held(before);
        expected.splice(expected.indexOf(before.view.slots[op.i] as number), 1, op.x);
        expect(sorted(held(steps[stored]))).toEqual(sorted(expected));
        const done = steps[end - 1];
        expect(isHeap(done.view.slots, input.max)).toBe(true);
      });
    }
  });

  it('lights the statement each kind of step depicts', () => {
    const input = valueOf('3 9 2 8 5 7 1\nupdate 4 20');
    const cl = lines(true);
    const steps = heapOperations.trace(input);
    const has = (needle: string) => steps.filter((s) => textOf(cl, s).includes(needle));
    expect(has('pq.build();').length).toBe(1);
    expect(has('for (size_t i = mSize / 2; i-- > 0; )').length).toBeGreaterThanOrEqual(4); // 3 nodes + the exit test
    expect(has('mData[i] = value;')).toHaveLength(1);
    expect(has('fixUp(i);').length).toBeGreaterThanOrEqual(1);
    expect(has('if (mLess(mData[c], tmp))').length).toBeGreaterThan(0);
    expect(has('mData[idx] = mData[c];').length).toBeGreaterThan(0);
    expect(has('mData[idx] = tmp;').length).toBeGreaterThan(0);
  });

  it('update to a more important value floats up, to a less important one sinks down', () => {
    const cl = lines(true);
    const up = heapOperations.trace(valueOf('50 30 40 10 20 35 25\nupdate 3 99'));
    expect(up.some((s) => textOf(cl, s).includes('mData[idx] = mData[p];'))).toBe(true);
    const down = heapOperations.trace(valueOf('50 30 40 10 20 35 25\nupdate 0 1'));
    expect(down.some((s) => textOf(cl, s).includes('mData[idx] = mData[c];'))).toBe(true);
    expect(isHeap(down[down.length - 1].view.slots, true)).toBe(true);
    expect(sorted(down[down.length - 1].view.slots as number[])).toEqual([1, 10, 20, 25, 30, 35, 40]);
  });

  it('runs exactly one of fixUp and fixDown per update, chosen by the strict parent comparison', () => {
    const rnd = mulberry32(5);
    for (let t = 0; t < 200; t++) {
      const input = randomInput(rnd);
      if (input.ops.length === 0) continue;
      const cl = lines(input.max);
      const steps = heapOperations.trace(input);
      const count = (needle: string) => steps.filter((s) => textOf(cl, s).includes(needle)).length;
      expect(count('mData[i] = value;')).toBe(input.ops.length);
      expect(count('fixUp(i);') + count('else')).toBe(input.ops.length);
      expect(count('if (i > 0 && mLess(mData[(i - 1) / 2], mData[i]))')).toBe(input.ops.length);
    }
  });

  it('keeps the worst case under MAX_STEPS', () => {
    const rising = Array.from({ length: 31 }, (_, i) => i).join(' ');
    const ups = Array.from({ length: 10 }, (_, i) => `update ${i % 2 === 0 ? 0 : 30} ${i % 2 === 0 ? -999 : 999}`);
    expect(heapOperations.trace(valueOf([rising, ...ups].join('\n'))).length).toBeLessThan(VISUALIZER.MAX_STEPS);
  });
});
