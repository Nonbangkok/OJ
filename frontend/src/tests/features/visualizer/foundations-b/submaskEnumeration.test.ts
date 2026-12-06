import submaskEnumeration from '../../../../features/visualizer/algorithms/foundations-b/submaskEnumeration';
import { bitsGeometry } from '../../../../features/visualizer/renderers/foundations-b/BitsRenderer';
import { VISUALIZER } from '../../../../config/constants';

const codeLines = submaskEnumeration.code.split('\n');
const litText = (line: number[]) => line.map((l) => codeLines[l - 1]).join('\n');
const ok = (text: string) => {
  const r = submaskEnumeration.parse(text, {});
  if (!('value' in r)) throw new Error(JSON.stringify('errors' in r ? r.errors : r));
  return r.value;
};

describe('submask enumeration module', () => {
  it('parses every example (and has at least two)', () => {
    expect(submaskEnumeration.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of submaskEnumeration.examples) expect(submaskEnumeration.parse(ex.input, {}).ok).toBe(true);
  });

  it('the default example (mask 1011) is interesting within about 15-40 steps', () => {
    const steps = submaskEnumeration.trace(ok(submaskEnumeration.examples[0].input));
    expect(steps.length).toBeGreaterThanOrEqual(15);
    expect(steps.length).toBeLessThanOrEqual(40);
  });

  it('accepts CRLF and rejects bad masks on line 1 and extra lines on line 2', () => {
    expect(submaskEnumeration.parse('11 \r\n\r\n', {})).toEqual({ ok: true, value: { mask: 11 } });
    const line = (t: string) => {
      const r = submaskEnumeration.parse(t, {});
      return 'errors' in r ? r.errors[0].line : -1;
    };
    expect(line('')).toBe(1);
    expect(line('16')).toBe(1);
    expect(line('-1')).toBe(1);
    expect(line('1 2')).toBe(1);
    expect(line('x')).toBe(1);
    expect(line('5\n6')).toBe(2);
  });

  it('prints every submask exactly once, from large to small, for every mask (reference: filter 0..mask)', () => {
    for (let mask = 0; mask <= 15; mask++) {
      const steps = submaskEnumeration.trace({ mask });
      const printed = steps.filter((s) => litText(s.line).includes('cout << bitset<4>(s)')).map((s) => s.vars.s);
      const expected: number[] = [];
      for (let s = mask; s >= 0; s--) if ((s & mask) === s) expected.push(s);
      expect(printed).toEqual(expected);
      expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
    }
  });

  it('the update step shows s - 1 and then & mask', () => {
    const steps = submaskEnumeration.trace({ mask: 11 });
    const upd = steps.filter((s) => litText(s.line).includes('s = (s - 1) & mask') && s.view.rows.length === 3);
    expect(upd).toHaveLength(7);
    const first = upd[0]; // s = 1011 -> s - 1 = 1010 -> & 1011 = 1010
    expect(first.view.rows.map((r) => r.label)).toEqual(['mask', 's - 1', 's']);
    expect(first.view.rows.map((r) => r.value)).toEqual(['11', '10', '10']);
    const fourth = upd[3]; // s = 1000 -> s - 1 = 0111 -> & 1011 = 0011
    expect(fourth.view.rows.map((r) => r.value)).toEqual(['11', '7', '3']);
    expect(fourth.view.note).toContain('s = 3');
  });

  it('lights the statement each step depicts', () => {
    const steps = submaskEnumeration.trace({ mask: 5 });
    expect(steps.some((s) => litText(s.line).includes('int mask;'))).toBe(true);
    expect(steps.some((s) => litText(s.line).includes('if (s == 0) break;'))).toBe(true);
    expect(steps.some((s) => litText(s.line).includes('for (int s = mask; ; s = (s - 1) & mask)'))).toBe(true);
    for (const s of steps) {
      expect(s.line.length).toBeGreaterThan(0);
      for (const l of s.line) {
        expect(l).toBeGreaterThanOrEqual(1);
        expect(l).toBeLessThanOrEqual(codeLines.length);
      }
    }
  });

  it('draws inside the box at the largest mask', () => {
    for (const s of submaskEnumeration.trace({ mask: 15 })) {
      const g = bitsGeometry(s.view);
      expect(s.view.width).toBe(4);
      expect(g.cellX(0) + 24).toBeLessThanOrEqual(g.W);
      if (s.view.note) expect(g.noteY + 10).toBeLessThanOrEqual(g.H);
    }
  });
});
