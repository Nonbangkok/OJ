import monotonicStack from '../../../../features/visualizer/algorithms/strings/monotonicStack';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';

const codeLines = monotonicStack.code.split('\n');
const textOf = (line: number[]) => line.map((l) => codeLines[l - 1]).join('\n');
const ok = (text: string) => {
  const r = monotonicStack.parse(text, {});
  if (!('value' in r)) throw new Error(JSON.stringify(r));
  return r.value;
};

/** Independent reference: the O(n^2) walk right the lesson describes. */
const refNge = (a: number[]) => a.map((v, i) => {
  for (let j = i + 1; j < a.length; j++) if (a[j] > v) return a[j];
  return -1;
});

describe('monotonic stack module', () => {
  it('parses every example', () => {
    expect(monotonicStack.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of monotonicStack.examples) expect(monotonicStack.parse(ex.input, {}).ok).toBe(true);
  });

  it('accepts CRLF, trailing spaces and blank lines', () => {
    expect(ok('3 \r\n1 2 3  \r\n\r\n')).toEqual({ a: [1, 2, 3] });
  });

  it('names the line of each violation', () => {
    const line = (t: string) => {
      const r = monotonicStack.parse(t, {});
      return 'errors' in r ? r.errors[0].line : -1;
    };
    expect(line('')).toBe(1);
    expect(line('17\n' + Array(17).fill(1).join(' '))).toBe(1);
    expect(line('3\n1 2')).toBe(2);
    expect(line('3\n1 2 100')).toBe(2);
    expect(line('3\n1 x 3')).toBe(2);
    expect(line('2\n1 2\n3')).toBe(3);
  });

  it('final nge matches a reference on random inputs', () => {
    const rnd = mulberry32(5);
    for (let c = 0; c < 300; c++) {
      const n = 1 + Math.floor(rnd() * 16);
      const a = Array.from({ length: n }, () => Math.floor(rnd() * 11) - 5);
      const steps = monotonicStack.trace({ a });
      const last = steps[steps.length - 1];
      expect(last.view.answers?.values.map((v) => (v === null ? -1 : v))).toEqual(refNge(a));
      expect(last.vars.nge).toEqual(expect.objectContaining({ items: refNge(a) }));
      // The stack never grows out of order: values are non-increasing bottom to top.
      for (const s of steps) {
        const vals = s.view.struct.map((idx) => a[idx]);
        for (let q = 1; q < vals.length; q++) expect(vals[q - 1]).toBeGreaterThanOrEqual(vals[q]);
      }
    }
  });

  it('lights the statement each step depicts', () => {
    const steps = monotonicStack.trace(ok('6\n4 2 1 3 5 3'));
    const pops = steps.filter((s) => s.view.popped.length > 0);
    expect(pops.length).toBe(4);
    for (const s of pops) {
      const t = textOf(s.line);
      expect(t).toContain('nge[st.back()] = a[i];');
      expect(t).toContain('st.pop_back();');
      expect(t).toContain('a[st.back()] < a[i]');
    }
    const pushes = steps.filter((s) => textOf(s.line).includes('st.push_back(i);'));
    expect(pushes.length).toBe(6);
    expect(textOf(steps[0].line)).toContain('vector<int> nge(n, -1);');
    expect(textOf(steps[steps.length - 1].line)).toContain('cout << nge[i]');
    expect(steps.every((s) => s.line.every((l) => l >= 1 && l <= codeLines.length))).toBe(true);
  });

  it('follows the lesson hand trace: pops 1 and 2 on a[3] = 3', () => {
    const steps = monotonicStack.trace(ok('6\n4 2 1 3 5 3'));
    const popped = steps.filter((s) => s.view.popped.length > 0).map((s) => s.view.popped[0]);
    expect(popped).toEqual([2, 1, 3, 0]);
    const final = steps[steps.length - 1];
    expect(final.view.answers?.values).toEqual([5, 3, 3, 5, null, null]);
  });

  it('stays under MAX_STEPS at the limit', () => {
    for (const a of [Array.from({ length: 16 }, (_, i) => i), Array.from({ length: 16 }, (_, i) => 16 - i), Array(16).fill(0)]) {
      expect(monotonicStack.trace({ a }).length).toBeLessThan(VISUALIZER.MAX_STEPS);
    }
  });
});
