import nearestSmaller from '../../../../features/visualizer/algorithms/strings/nearestSmaller';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';

const codeLines = nearestSmaller.code.split('\n');
const textOf = (line: number[]) => line.map((l) => codeLines[l - 1]).join('\n');
const ok = (text: string) => {
  const r = nearestSmaller.parse(text, {});
  if (!('value' in r)) throw new Error(JSON.stringify(r));
  return r.value;
};

/** Independent reference: scan outward for the first strictly smaller value; -1 / n are the walls. */
const refL = (a: number[]) => a.map((v, i) => { for (let j = i - 1; j >= 0; j--) if (a[j] < v) return j; return -1; });
const refR = (a: number[]) => a.map((v, i) => { for (let j = i + 1; j < a.length; j++) if (a[j] < v) return j; return a.length; });

describe('nearest smaller (both sides) module', () => {
  it('parses every example', () => {
    expect(nearestSmaller.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of nearestSmaller.examples) expect(nearestSmaller.parse(ex.input, {}).ok).toBe(true);
  });

  it('accepts CRLF and trailing blanks; names the line of each violation', () => {
    expect(ok('3 \r\n1 2 3  \r\n\r\n')).toEqual({ a: [1, 2, 3] });
    const line = (t: string) => {
      const r = nearestSmaller.parse(t, {});
      return 'errors' in r ? r.errors[0].line : -1;
    };
    expect(line('')).toBe(1);
    expect(line('13\n' + Array(13).fill(1).join(' '))).toBe(1);
    expect(line('3\n1 2')).toBe(2);
    expect(line('3\n1 2 100')).toBe(2);
    expect(line('2\n1 2\n3')).toBe(3);
  });

  it('L and R match a brute-force reference on random inputs', () => {
    const rnd = mulberry32(61);
    for (let c = 0; c < 300; c++) {
      const n = 1 + Math.floor(rnd() * 12);
      const a = Array.from({ length: n }, () => Math.floor(rnd() * 7) - 3);
      const steps = nearestSmaller.trace({ a });
      const last = steps[steps.length - 1];
      expect(last.view.answers?.values).toEqual(refL(a));
      expect(last.view.moreAnswers?.[0].values).toEqual(refR(a));
      expect(last.vars.L).toEqual(expect.objectContaining({ items: refL(a) }));
      expect(last.vars.R).toEqual(expect.objectContaining({ items: refR(a) }));
      expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
      for (const s of steps) {
        const vals = s.view.struct.map((idx) => a[idx]);
        for (let q = 1; q < vals.length; q++) expect(vals[q - 1]).toBeLessThan(vals[q]);
      }
    }
  });

  it('lights the statement each step depicts, in both passes', () => {
    const steps = nearestSmaller.trace(ok('6\n4 2 7 5 1 6'));
    const has = (needle: string) => steps.filter((s) => textOf(s.line).includes(needle));
    expect(has('L[i] = st.empty() ? -1 : st.back();').length).toBe(6);
    expect(has('R[i] = st.empty() ? n : st.back();').length).toBe(6);
    expect(has('st.push_back(i);').length).toBe(12);
    expect(has('st.clear();').length).toBe(1);
    const pops = steps.filter((s) => s.view.popped.length > 0);
    expect(pops.length).toBeGreaterThan(0);
    for (const s of pops) expect(textOf(s.line)).toContain('a[st.back()] >= a[i]');
    expect(textOf(steps[steps.length - 1].line)).toContain('cout << R[i]');
  });

  it('empties the stack between the passes and walks right to left in the second', () => {
    const steps = nearestSmaller.trace(ok('4\n3 1 2 1'));
    const clear = steps.find((s) => textOf(s.line).includes('st.clear();'));
    expect(clear?.view.struct).toEqual([]);
    const second = steps.filter((s) => textOf(s.line).includes('R[i] = st.empty()')).map((s) => s.view.current);
    expect(second).toEqual([3, 2, 1, 0]);
  });

  it('stays under MAX_STEPS at the limit', () => {
    for (const a of [Array.from({ length: 12 }, (_, i) => i), Array.from({ length: 12 }, (_, i) => 12 - i), Array(12).fill(0)]) {
      expect(nearestSmaller.trace({ a }).length).toBeLessThan(VISUALIZER.MAX_STEPS);
    }
  });
});
