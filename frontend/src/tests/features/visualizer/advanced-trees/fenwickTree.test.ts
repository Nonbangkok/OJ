import fenwick from '../../../../features/visualizer/algorithms/advanced-trees/fenwickTree';
import type { FenwickInput } from '../../../../features/visualizer/algorithms/advanced-trees/fenwickTree';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';

const defaults = Object.fromEntries(fenwick.options.map((o) => [o.key, o.defaultValue]));
const errorsOf = (text: string, options = defaults) => {
  const r = fenwick.parse(text, options);
  return 'errors' in r ? r.errors : [];
};
const valueOf = (text: string, options = defaults): FenwickInput => {
  const r = fenwick.parse(text, options);
  if (!('value' in r)) throw new Error(`parse failed: ${JSON.stringify(errorsOf(text, options))}`);
  return r.value;
};
const codeLines = fenwick.code.split('\n');
const litText = (line: number[]) => line.map((l) => codeLines[l - 1].trim());
/** True when one of the lit lines starts with `text` (lines may carry a trailing comment). */
const startsWith = (line: number[], text: string) => litText(line).some((l) => l.startsWith(text));

describe('fenwick tree module', () => {
  it('parses every example, with both build options', () => {
    expect(fenwick.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of fenwick.examples) {
      expect(errorsOf(ex.input, { ...defaults, ...ex.options })).toEqual([]);
      for (const build of ['built', 'steps']) expect(errorsOf(ex.input, { ...defaults, build })).toEqual([]);
    }
  });

  it('parses a pasted sample with CRLF, trailing spaces and blank lines', () => {
    expect(valueOf('3 2 \r\n1 2 3 \r\n2 1 3\r\n1 2 -5\r\n\r\n')).toEqual({
      n: 3, a: [1, 2, 3], build: 'built', ops: [{ kind: 'sum', l: 1, r: 3 }, { kind: 'add', i: 2, d: -5 }],
    });
  });

  it('rejects limits on the right line', () => {
    expect(errorsOf('').map((e) => e.line)).toEqual([1]);
    expect(errorsOf('17 1\n' + '1 '.repeat(17).trim() + '\n2 1 1').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('0 1').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('3 11').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('3 1\n1 2\n2 1 3').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('3 1\n1 2 100\n2 1 3').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('3 1\n1 2 3\n2 2 1').map((e) => e.line)).toEqual([3]);
    expect(errorsOf('3 1\n1 2 3\n2 0 2').map((e) => e.line)).toEqual([3]);
    expect(errorsOf('3 1\n1 2 3\n2 1 4').map((e) => e.line)).toEqual([3]);
    expect(errorsOf('3 1\n1 2 3\n1 4 5').map((e) => e.line)).toEqual([3]);
    expect(errorsOf('3 1\n1 2 3\n1 2 100').map((e) => e.line)).toEqual([3]);
    expect(errorsOf('3 1\n1 2 3\n3 1 1').map((e) => e.line)).toEqual([3]);
    expect(errorsOf('3 1\n1 2 3\n2 1').map((e) => e.line)).toEqual([3]);
    expect(errorsOf('3 2\n1 2 3\n2 1 1').map((e) => e.line)).toEqual([4]);
    expect(errorsOf('3 1\n1 2 3\n2 1 1\n2 1 1').map((e) => e.line)).toEqual([4]);
    expect(fenwick.parse('3 1\n1 2 3\n2 1 1', defaults).ok).toBe(true);
  });

  it('matches an independent Fenwick and brute force on random inputs, in both build modes', () => {
    const rand = mulberry32(2026);
    const pick = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
    for (let round = 0; round < 120; round++) {
      const n = pick(1, 16);
      const q = pick(1, 10);
      const a = Array.from({ length: n }, () => pick(-99, 99));
      const ops: string[] = [];
      for (let k = 0; k < q; k++) {
        if (rand() < 0.5) ops.push(`1 ${pick(1, n)} ${pick(-99, 99)}`);
        else {
          const l = pick(1, n);
          ops.push(`2 ${l} ${pick(l, n)}`);
        }
      }
      const text = `${n} ${q}\n${a.join(' ')}\n${ops.join('\n')}`;

      // Reference: plain array, and a Fenwick written here.
      const ref = [0, ...a];
      const expected: number[] = [];
      for (const op of ops) {
        const [type, x, y] = op.split(' ').map(Number);
        if (type === 1) ref[x] += y;
        else expected.push(ref.slice(x, y + 1).reduce((s, v) => s + v, 0));
      }
      const bit = Array<number>(n + 1).fill(0);
      ref.slice(1).forEach(() => undefined);
      const finalA = ref;
      for (let i = 1; i <= n; i++) for (let j = i; j <= n; j += j & -j) bit[j] += a[i - 1];
      for (const op of ops) {
        const [type, x, y] = op.split(' ').map(Number);
        if (type === 1) for (let j = x; j <= n; j += j & -j) bit[j] += y;
      }

      for (const build of ['built', 'steps']) {
        const steps = fenwick.trace(valueOf(text, { ...defaults, build }));
        const last = steps[steps.length - 1].view;
        expect(last.t).toEqual(bit.slice(1));
        expect(last.a).toEqual(finalA.slice(1));
        // Every query ends in a step whose lines hold the return of rangeSum; its sum is the answer.
        const answers = steps
          .filter((s) => startsWith(s.line, 'return prefix(r) - prefix(l - 1);') && startsWith(s.line, 'cout << fw.rangeSum'))
          .map((s) => s.view.sum);
        expect(answers).toEqual(expected);
        // Definition of a Fenwick cell: t[i] covers (i - lowbit(i), i].
        for (let i = 1; i <= n; i++) {
          const lo = i - (i & -i);
          expect(last.t[i - 1]).toBe(finalA.slice(lo + 1, i + 1).reduce((s, v) => s + v, 0));
        }
      }
    }
  });

  it('lights the statement each step depicts', () => {
    const steps = fenwick.trace(valueOf('8 4\n5 2 9 1 4 7 3 6\n2 1 7\n1 3 5\n2 2 7\n2 3 3', { ...defaults, build: 'steps' }));
    const has = (text: string) => steps.some((s) => startsWith(s.line, text));
    expect(has('Fenwick fw(n);')).toBe(true);
    expect(has('fw.add(i, x);')).toBe(true);
    expect(has('fw.add(i, d);')).toBe(true);
    expect(has('for (; i <= n; i += i & -i) t[i] += delta;')).toBe(true);
    expect(has('long long s = 0;')).toBe(true);
    expect(has('for (; i > 0; i -= i & -i) s += t[i];')).toBe(true);
    expect(has('return s;')).toBe(true);
    expect(has('return prefix(r) - prefix(l - 1);')).toBe(true);
    expect(has("cout << fw.rangeSum(l, r) << '\\n';")).toBe(true);
    // The add loop lights its for line once per visited cell: 3 -> 4 -> 8 for the update of a[3].
    const update = steps.filter((s) => s.narration.startsWith('1 3 5')).length;
    expect(update).toBeGreaterThan(0);
    const built = fenwick.trace(valueOf('8 4\n5 2 9 1 4 7 3 6\n2 1 7\n1 3 5\n2 2 7\n2 3 3'));
    const iterations = built.filter((s) => s.view.cur !== null && s.view.dir === 'up' && s.view.target === 3).map((s) => s.view.cur);
    expect(iterations).toEqual([3, 4, 8]);
  });

  it('walks prefix(7) down 7 -> 6 -> 4 and shows each lowbit', () => {
    const steps = fenwick.trace(valueOf('8 1\n5 2 9 1 4 7 3 6\n2 1 7'));
    const down = steps.filter((s) => s.view.dir === 'down' && s.view.cur !== null && s.view.visited.every((v) => v.sign !== '-'));
    expect(down.map((s) => s.view.cur)).toEqual([7, 6, 4]);
    expect(down.map((s) => s.view.lowbit)).toEqual([1, 2, 4]);
    expect(down.map((s) => s.view.next)).toEqual([6, 4, 0]);
    expect(down[down.length - 1].view.sum).toBe(31);
  });

  it('stays under MAX_STEPS at the limits', () => {
    const n = 16;
    const a = Array<number>(n).fill(99).join(' ');
    const ops = Array.from({ length: 10 }, (_, k) => (k % 2 === 0 ? `1 1 -99` : `2 1 ${n - 1}`)).join('\n');
    const worst = fenwick.trace(valueOf(`${n} 10\n${a}\n${ops}`, { ...defaults, build: 'steps' }));
    expect(worst.length).toBeLessThan(VISUALIZER.MAX_STEPS);
    const allQueries = Array.from({ length: 10 }, () => `2 1 ${n - 1}`).join('\n');
    expect(fenwick.trace(valueOf(`${n} 10\n${a}\n${allQueries}`, { ...defaults, build: 'steps' })).length).toBeLessThan(VISUALIZER.MAX_STEPS);
  });

  it('keeps the first example interesting but short, with the default (built) option', () => {
    const steps = fenwick.trace(valueOf(fenwick.examples[0].input, { ...defaults, ...fenwick.examples[0].options }));
    expect(steps.length).toBeGreaterThanOrEqual(15);
    expect(steps.length).toBeLessThanOrEqual(40);
  });

  it('keeps every step an independent snapshot', () => {
    const steps = fenwick.trace(valueOf(fenwick.examples[0].input, defaults));
    const first = JSON.stringify(steps[0].view);
    fenwick.trace(valueOf(fenwick.examples[0].input, defaults));
    expect(JSON.stringify(steps[0].view)).toBe(first);
    expect(steps[0].view.t).not.toBe(steps[steps.length - 1].view.t);
  });
});
