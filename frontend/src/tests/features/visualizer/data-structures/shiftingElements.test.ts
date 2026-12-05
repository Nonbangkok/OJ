import shiftingElements from '../../../../features/visualizer/algorithms/data-structures/shiftingElements';
import type { ShiftingInput } from '../../../../features/visualizer/algorithms/data-structures/shiftingElements';
import type { BufferView } from '../../../../features/visualizer/renderers/data-structures/BufferRenderer';
import type { Step } from '../../../../features/visualizer/types';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';

const errorsOf = (text: string) => {
  const r = shiftingElements.parse(text, {});
  return 'errors' in r ? r.errors : [];
};
const valueOf = (text: string): ShiftingInput => {
  const r = shiftingElements.parse(text, {});
  if (!('value' in r)) throw new Error('parse failed');
  return r.value;
};
const codeLines = shiftingElements.code.split('\n');
const textOf = (s: Step<BufferView>) => s.line.map((l) => codeLines[l - 1]).join('\n');
const fact = (s: Step<BufferView>, label: string) => s.view.facts.find((f) => f.label === label)?.value as number;
const live = (s: Step<BufferView>) => s.view.panels[0].cells.slice(0, fact(s, 'mSize')).map((c) => c.value);

/** Independent model: a plain JS array. */
function reference(init: number[], ops: ShiftingInput['ops']): number[] {
  const a = [...init];
  for (const op of ops) {
    if (op.kind === 'insert') a.splice(op.pos, 0, op.x);
    else if (op.kind === 'erase') a.splice(op.pos, 1);
    else for (let i = a.length - 1; i >= 0; i--) if (a[i] === op.bad) a.splice(i, 1);
  }
  return a;
}

function randomInput(rnd: () => number): ShiftingInput {
  const n = 1 + Math.floor(rnd() * 8);
  const init = Array.from({ length: n }, () => Math.floor(rnd() * 9) - 4);
  const ops: ShiftingInput['ops'] = [];
  let size = n;
  let cap = 1;
  while (cap < n) cap *= 2;
  const count = Math.floor(rnd() * 12);
  for (let i = 0; i < count; i++) {
    const r = rnd();
    if (r < 0.4 && size < 16 && (size + 1 <= cap || 2 * cap <= 16)) {
      ops.push({ kind: 'insert', pos: Math.floor(rnd() * (size + 1)), x: Math.floor(rnd() * 9) - 4 });
      if (size + 1 > cap) cap *= 2;
      size++;
    } else if (r < 0.75 && size > 0) {
      ops.push({ kind: 'erase', pos: Math.floor(rnd() * size) });
      size--;
    } else {
      const bad = Math.floor(rnd() * 9) - 4;
      ops.push({ kind: 'remove', bad });
      // the model tells the new size
      size = reference(init, ops).length;
    }
  }
  return { init, ops };
}

describe('shifting elements module', () => {
  it('parses every example', () => {
    expect(shiftingElements.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of shiftingElements.examples) expect(errorsOf(ex.input)).toEqual([]);
  });

  it('keeps the default example inside 15-60 steps', () => {
    const n = shiftingElements.trace(valueOf(shiftingElements.examples[0].input)).length;
    expect(n).toBeGreaterThanOrEqual(15);
    expect(n).toBeLessThanOrEqual(60);
  });

  it('parses CRLF and trailing blanks', () => {
    expect(valueOf('1 2 3 \r\ninsert 1 9\r\nerase 0 \r\nremove 3\r\n\r\n')).toEqual({
      init: [1, 2, 3],
      ops: [{ kind: 'insert', pos: 1, x: 9 }, { kind: 'erase', pos: 0 }, { kind: 'remove', bad: 3 }],
    });
  });

  it('rejects a bad initial array on line 1', () => {
    expect(errorsOf('')).toEqual([expect.objectContaining({ line: 1 })]);
    expect(errorsOf('1 x 3').map((e) => e.line)).toEqual([1]);
    expect(errorsOf('1000').map((e) => e.line)).toEqual([1]);
    expect(errorsOf('1 2 3 4 5 6 7 8 9 10 11 12 13').map((e) => e.line)).toEqual([1]);
    expect(shiftingElements.parse('1 2 3 4 5 6 7 8 9 10 11 12', {}).ok).toBe(true);
  });

  it('rejects bad ops and out-of-range positions on their line', () => {
    const base = '5 6 7';
    expect(errorsOf(`${base}\nsplice 1 2`).map((e) => e.line)).toEqual([2]);
    expect(errorsOf(`${base}\ninsert 1`).map((e) => e.line)).toEqual([2]);
    expect(errorsOf(`${base}\ninsert 4 1`).map((e) => e.line)).toEqual([2]);
    expect(errorsOf(`${base}\ninsert 3 1`).map((e) => e.line)).toEqual([]);
    expect(errorsOf(`${base}\ninsert -1 1`).map((e) => e.line)).toEqual([2]);
    expect(errorsOf(`${base}\ninsert 0 1000`).map((e) => e.line)).toEqual([2]);
    expect(errorsOf(`${base}\nerase 3`).map((e) => e.line)).toEqual([2]);
    expect(errorsOf(`${base}\nerase`).map((e) => e.line)).toEqual([2]);
    expect(errorsOf(`${base}\nremove`).map((e) => e.line)).toEqual([2]);
    expect(errorsOf(`${base}\nremove 1 2`).map((e) => e.line)).toEqual([2]);
    expect(errorsOf(`${base}\n\nerase 0`).map((e) => e.line)).toEqual([2]);
  });

  it('tracks the shrinking size: erase and remove can empty the array, then nothing can be erased', () => {
    expect(errorsOf('5\nerase 0\nerase 0').map((e) => e.line)).toEqual([3]);
    expect(errorsOf('5 5\nremove 5\nerase 0').map((e) => e.line)).toEqual([3]);
    expect(errorsOf('5 5\nremove 5\ninsert 0 1').map((e) => e.line)).toEqual([]);
  });

  it('limits the array to 16 slots and the run to 15 operations', () => {
    const grow = (n: number) => ['1', ...Array.from({ length: n }, () => 'insert 0 1')];
    // 1 element (cap 1) -> 16 elements needs capacity 16: exactly fits
    expect(shiftingElements.parse(grow(15).join('\n'), {}).ok).toBe(true);
    expect(errorsOf(grow(16).join('\n')).map((e) => e.line)).toEqual([17]);
    const ops = (n: number) => ['1 2 3', ...Array.from({ length: n }, (_, i) => (i % 2 === 0 ? 'erase 0' : 'insert 0 1'))];
    expect(shiftingElements.parse(ops(15).join('\n'), {}).ok).toBe(true);
    expect(errorsOf(ops(16).join('\n')).map((e) => e.line)).toEqual([17]);
  });

  it('matches a plain-array reference on 300 seeded random runs', () => {
    const rnd = mulberry32(88);
    for (let t = 0; t < 300; t++) {
      const input = randomInput(rnd);
      const steps = shiftingElements.trace(input);
      expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
      const last = steps[steps.length - 1];
      expect(live(last)).toEqual(reference(input.init, input.ops));
      for (const s of steps) {
        expect(fact(s, 'mSize')).toBeLessThanOrEqual(fact(s, 'mCap'));
        expect(s.view.panels.length).toBeGreaterThan(0);
      }
    }
  });

  it('insert shifts from the right end to the left, one cell per step, then writes the saved value', () => {
    const steps = shiftingElements.trace(valueOf('10 20 30 40\ninsert 1 99'));
    const shifts = steps.filter((s) => textOf(s).includes('mData[i] = mData[i - 1];'));
    expect(shifts).toHaveLength(3); // i = 4, 3, 2 (cap 4 was full: the expand ran before)
    const targets = shifts.map((s) => s.view.panels[0].cells.findIndex((c) => c.state === 'write'));
    expect(targets).toEqual([4, 3, 2]);
    shifts.forEach((s, k) => {
      expect(s.view.panels[0].cells[targets[k] - 1].state).toBe('read');
      expect(s.view.panels[0].marks).toEqual(expect.arrayContaining([{ name: 'i', index: targets[k] }, { name: 'pos', index: 1 }]));
      expect(s.view.panels[0].cells[targets[k]].value).toBe(s.view.panels[0].cells[targets[k] - 1].value);
    });
    const save = steps.find((s) => textOf(s).includes('T hold = value;')) as Step<BufferView>;
    expect(save.view.held).toEqual({ label: 'hold', value: 99 });
    const put = steps.find((s) => textOf(s).includes('mData[pos] = hold;')) as Step<BufferView>;
    expect(put.view.panels[0].cells[1]).toEqual({ value: 99, state: 'write' });
    const inc = steps.find((s) => textOf(s).includes('mSize++;')) as Step<BufferView>;
    expect(inc.view.held).toBeNull();
    expect(live(inc)).toEqual([10, 99, 20, 30, 40]);
  });

  it('insert at the end shifts nothing, and a full array expands first', () => {
    const steps = shiftingElements.trace(valueOf('1 2 3 4\ninsert 4 7'));
    expect(steps.some((s) => textOf(s).includes('mData[i] = mData[i - 1];'))).toBe(false);
    expect(steps.some((s) => textOf(s).includes('for (size_t i = mSize; i > pos; i--)'))).toBe(true);
    expect(steps.filter((s) => textOf(s).includes('arr[i] = mData[i];'))).toHaveLength(4); // cap 4 was full
  });

  it('erase shifts from the left to the right, then lowers mSize and leaves the last value as a stale copy', () => {
    const steps = shiftingElements.trace(valueOf('1 2 3 4 5\nerase 1'));
    const shifts = steps.filter((s) => textOf(s).includes('mData[i - 1] = mData[i];'));
    expect(shifts.map((s) => s.view.panels[0].cells.findIndex((c) => c.state === 'write'))).toEqual([1, 2, 3]);
    shifts.forEach((s) => {
      const w = s.view.panels[0].cells.findIndex((c) => c.state === 'write');
      expect(s.view.panels[0].cells[w + 1].state).toBe('read');
    });
    const dec = steps.find((s) => textOf(s).includes('mSize--;')) as Step<BufferView>;
    expect(live(dec)).toEqual([1, 3, 4, 5]);
    expect(dec.view.panels[0].cells[4]).toEqual({ value: 5, state: 'spare' });
  });

  it('remove keeps what is not bad with the two pointers r and w, writing at most once per element', () => {
    const steps = shiftingElements.trace(valueOf('3 1 3 3 2\nremove 3'));
    const writes = steps.filter((s) => textOf(s).includes('mData[w++] = mData[r];'));
    expect(writes).toHaveLength(2);
    const checks = steps.filter((s) => textOf(s).includes('if (!(mData[r] == bad))'));
    expect(checks).toHaveLength(5);
    expect(textOf(steps[steps.length - 1])).toContain('mSize = w;');
    expect(live(steps[steps.length - 1])).toEqual([1, 2]);
    // w never passes r
    for (const s of steps) {
      const marks = s.view.panels[0].marks ?? [];
      const r = marks.find((m) => m.name === 'r');
      const w = marks.find((m) => m.name === 'w');
      if (r && w) expect(w.index).toBeLessThanOrEqual(r.index + 1);
    }
  });

  it('keeps the worst case under MAX_STEPS', () => {
    const lines = ['1 2 3 4 5 6 7 8 9 10 11 12'];
    for (let i = 0; i < 15; i++) lines.push(i % 3 === 0 ? 'insert 0 5' : i % 3 === 1 ? 'erase 0' : 'remove 5');
    expect(shiftingElements.trace(valueOf(lines.join('\n'))).length).toBeLessThan(VISUALIZER.MAX_STEPS);
  });
});
