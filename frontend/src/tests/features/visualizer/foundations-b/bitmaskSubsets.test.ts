import bitmaskSubsets, { type BitmaskInput } from '../../../../features/visualizer/algorithms/foundations-b/bitmaskSubsets';
import { bitsGeometry } from '../../../../features/visualizer/renderers/foundations-b/BitsRenderer';
import type { Options } from '../../../../features/visualizer/types';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';

const opts = (method: string): Options => ({ method });
const codeLines = bitmaskSubsets.code.split('\n');
const litText = (line: number[]) => line.map((l) => codeLines[l - 1]).join('\n');
const ok = (text: string, method = 'both'): BitmaskInput => {
  const r = bitmaskSubsets.parse(text, opts(method));
  if (!('value' in r)) throw new Error(JSON.stringify('errors' in r ? r.errors : r));
  return r.value;
};

// Independent reference: recurse over items instead of looping over masks.
const countSubsets = (w: number[], target: number): number => {
  const go = (i: number, sum: number): number => (i === w.length ? (sum === target ? 1 : 0) : go(i + 1, sum + w[i]) + go(i + 1, sum));
  return go(0, 0);
};

describe('bitmask subsets module', () => {
  it('parses every example (and has at least two)', () => {
    expect(bitmaskSubsets.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of bitmaskSubsets.examples) expect(bitmaskSubsets.parse(ex.input, ex.options ?? opts('direct')).ok).toBe(true);
  });

  it('the default example is interesting within about 15-45 steps', () => {
    const ex = bitmaskSubsets.examples[0];
    const steps = bitmaskSubsets.trace(ok(ex.input, ex.options?.method ?? 'direct'));
    expect(steps.length).toBeGreaterThanOrEqual(15);
    expect(steps.length).toBeLessThanOrEqual(45);
  });

  it('accepts CRLF, trailing spaces and blank lines', () => {
    expect(bitmaskSubsets.parse('3 8 \r\n3 5 8  \r\n\r\n', opts('direct'))).toEqual({ ok: true, value: { n: 3, target: 8, w: [3, 5, 8], method: 'direct' } });
  });

  it('rejects out-of-range input on the right line', () => {
    const line = (text: string) => {
      const r = bitmaskSubsets.parse(text, opts('both'));
      return 'errors' in r ? r.errors[0].line : -1;
    };
    expect(line('')).toBe(1);
    expect(line('6 5\n1 2 3 4 5 6')).toBe(1);
    expect(line('0 5')).toBe(1);
    expect(line('3 1000\n1 2 3')).toBe(1);
    expect(line('3\n1 2 3')).toBe(1);
    expect(line('3 5')).toBe(2);
    expect(line('3 5\n1 2')).toBe(2);
    expect(line('3 5\n1 2 100')).toBe(2);
    expect(line('3 5\n1 2 x')).toBe(2);
    expect(line('3 5\n1 2 3\n4')).toBe(3);
  });

  it('both counts match a reference on random inputs, in every method', () => {
    const rnd = mulberry32(5);
    for (let c = 0; c < 150; c++) {
      const n = 1 + Math.floor(rnd() * 5);
      const w = Array.from({ length: n }, () => Math.floor(rnd() * 12));
      const target = Math.floor(rnd() * 25);
      const expected = countSubsets(w, target);
      for (const method of ['direct', 'incremental', 'both'] as const) {
        const steps = bitmaskSubsets.trace({ n, target, w, method });
        const last = steps[steps.length - 1];
        if (method !== 'incremental') {
          const direct = [...steps].reverse().find((s) => 'count' in s.vars);
          expect(direct?.vars.count).toBe(expected);
        }
        if (method !== 'direct') expect(last.vars.count2).toBe(expected);
        expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
      }
    }
  });

  it('the mask row always shows the mask variable, and the note lists the subset it stands for', () => {
    const w = [3, 5, 8];
    const steps = bitmaskSubsets.trace({ n: 3, target: 8, w, method: 'both' });
    for (const s of steps) {
      if (typeof s.vars.mask !== 'number') continue;
      const row = s.view.rows[0];
      expect(row.label).toBe('mask');
      expect(row.bits.reduce((v, b, i) => v + b * 2 ** i, 0)).toBe(s.vars.mask);
      const members = w.map((x, i) => ((s.vars.mask as number) >> i) & 1 ? `w[${i}]=${x}` : null).filter(Boolean);
      expect(s.view.note).toBe(`subset = {${members.join(', ')}}`);
    }
  });

  it('direct method: the bit loop tests every bit, adds only set bits, and sums match', () => {
    const w = [3, 5, 8];
    const steps = bitmaskSubsets.trace({ n: 3, target: 8, w, method: 'direct' });
    const bitSteps = steps.filter((s) => litText(s.line).includes('if ((mask >> i) & 1) sum += w[i];'));
    expect(bitSteps).toHaveLength(8 * 3);
    for (const s of bitSteps) {
      const i = s.vars.i as number;
      const on = ((s.vars.mask as number) >> i) & 1;
      expect(s.view.focus).toBe(i);
      expect(s.narration.includes('จึงบวก') === (on === 1)).toBe(true);
    }
    const cmp = steps.filter((s) => litText(s.line).includes('if (sum == target) count++;'));
    expect(cmp).toHaveLength(8);
    expect(cmp.filter((s) => s.view.boxes[2].changed)).toHaveLength(2);
  });

  it('incremental method: low bit and mask & (mask - 1) drive sumOf', () => {
    const steps = bitmaskSubsets.trace({ n: 3, target: 8, w: [3, 5, 8], method: 'incremental' });
    const calc = steps.filter((s) => litText(s.line).includes('sumOf[mask] = sumOf[mask & (mask - 1)] + w[low];'));
    expect(calc).toHaveLength(7);
    const s6 = calc[5]; // mask = 6 = 110: low bit 1, mask & (mask - 1) = 4
    expect(s6.vars.mask).toBe(6);
    expect(s6.vars.low).toBe(1);
    expect(s6.view.rows[1].label).toBe('prev');
    expect(s6.view.rows[1].value).toBe('4');
    expect(s6.view.rows[0].highlight).toEqual([1]);
    const sumOf = s6.vars.sumOf as unknown as { items: (number | null)[] };
    expect(sumOf.items.slice(0, 7)).toEqual([0, 3, 5, 8, 8, 11, 13]);
  });

  it('lights the statement each step depicts', () => {
    const steps = bitmaskSubsets.trace({ n: 3, target: 8, w: [3, 5, 8], method: 'both' });
    const needles = [
      'cin >> n >> target;',
      'long long count = 0;',
      'long long sum = 0;',
      'if ((mask >> i) & 1) sum += w[i];',
      'if (sum == target) count++;',
      'vector<long long> sumOf(1 << n, 0);',
      'long long count2 = (target == 0);',
      'int low = __builtin_ctz(mask);',
      'if (sumOf[mask] == target) count2++;',
      'cout << count',
    ];
    for (const needle of needles) expect(steps.some((s) => litText(s.line).includes(needle))).toBe(true);
    for (const s of steps) {
      expect(s.line.length).toBeGreaterThan(0);
      for (const l of s.line) {
        expect(l).toBeGreaterThanOrEqual(1);
        expect(l).toBeLessThanOrEqual(codeLines.length);
      }
    }
  });

  it('stays under MAX_STEPS at the limits and draws inside the box', () => {
    const steps = bitmaskSubsets.trace({ n: 5, target: 999, w: [99, 98, 97, 96, 95], method: 'both' });
    expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
    for (const s of steps) {
      const g = bitsGeometry(s.view);
      expect(s.view.width).toBe(5);
      expect(g.cellX(0) + 24).toBeLessThanOrEqual(g.W);
      expect(g.boxX(s.view.boxes.length - 1) + 100).toBeLessThanOrEqual(g.W);
      if (s.view.note) expect(g.noteY + 10).toBeLessThanOrEqual(g.H);
    }
  });
});
