import mergeSort from '../../../../features/visualizer/algorithms/intermediate/mergeSort';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';

const codeLines = mergeSort.code.split('\n');
const lit = (line: number[]) => line.map((l) => codeLines[l - 1]).join('\n');
const parse = (text: string) => mergeSort.parse(text, {});

describe('merge sort module', () => {
  it('parses every example', () => {
    expect(mergeSort.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of mergeSort.examples) expect(parse(ex.input).ok).toBe(true);
  });

  it('parses a CRLF paste with trailing blanks', () => {
    expect(parse('5 2 4  \r\n\r\n')).toEqual({ ok: true, value: { a: [5, 2, 4] } });
  });

  it('rejects bad input on line 1', () => {
    const err = (text: string) => {
      const r = parse(text);
      return 'errors' in r ? r.errors.map((e) => e.line) : [];
    };
    expect(err('')).toEqual([0]);
    expect(err('1 2 3 4 5 6 7 8 9 10 11 12 13')).toEqual([1]);
    expect(err('1 x 3')).toEqual([1]);
    expect(err('1 100')).toEqual([1]);
    expect(err('1 2\n3 4')).toEqual([2]);
  });

  it('sorts the lesson example and ends with one run covering everything', () => {
    const steps = mergeSort.trace({ a: [5, 2, 4, 6, 1, 3] });
    const last = steps[steps.length - 1];
    expect(last.view.a).toEqual([1, 2, 3, 4, 5, 6]);
    expect(last.view.runs).toEqual([[0, 6]]);
  });

  it('matches a reference sort on random inputs, with sound lines, pointers and runs', () => {
    const rnd = mulberry32(11);
    for (let c = 0; c < 300; c++) {
      const n = 1 + Math.floor(rnd() * 12);
      const a = Array.from({ length: n }, () => Math.floor(rnd() * 21) - 10);
      const steps = mergeSort.trace({ a });
      expect(steps[steps.length - 1].view.a).toEqual([...a].sort((p, q) => p - q));
      expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
      for (const st of steps) {
        expect(st.line.length).toBeGreaterThan(0);
        for (const l of st.line) {
          expect(l).toBeGreaterThanOrEqual(1);
          expect(l).toBeLessThanOrEqual(codeLines.length);
        }
        const v = st.view;
        // Every finished run is sorted in a, and the call stack nests.
        for (const [l, r] of v.runs) expect(v.a.slice(l, r)).toEqual([...v.a.slice(l, r)].sort((p, q) => p - q));
        for (let d = 1; d < v.stack.length; d++) {
          expect(v.stack[d][0]).toBeGreaterThanOrEqual(v.stack[d - 1][0]);
          expect(v.stack[d][1]).toBeLessThanOrEqual(v.stack[d - 1][1]);
        }
        expect(v.stack.length).toBeLessThanOrEqual(v.maxDepth);
      }
    }
  });

  it('lights the statement each kind of step depicts', () => {
    const steps = mergeSort.trace({ a: [3, 1, 2, 3, 0] });
    for (const st of steps) {
      const text = lit(st.line);
      if (st.narration.startsWith('เรียก')) expect(text).toContain('void mergeSort(int l, int r)');
      if (st.narration.startsWith('base case')) expect(text).toContain('if (r - l <= 1) return;');
      if (st.narration.startsWith('แบ่งครึ่ง')) expect(text).toContain('int m = (l + r) / 2;');
      if (st.narration.startsWith('เริ่ม merge')) expect(text).toContain('int i = l, j = m, k = l;');
      if (st.narration.startsWith('หยิบซ้าย')) expect(text).toContain('buf[k++] = a[i++]');
      if (st.narration.startsWith('หยิบขวา')) expect(text).toContain('buf[k++] = a[j++]');
      if (st.narration.startsWith('ซ้ายเหลือ')) expect(text).toContain('while (i < m) buf[k++] = a[i++];');
      if (st.narration.startsWith('ขวาเหลือ')) expect(text).toContain('while (j < r) buf[k++] = a[j++];');
      if (st.narration.startsWith('คัดลอก')) expect(text).toContain('a[t] = buf[t];');
    }
    const kinds = ['เรียก', 'base case', 'แบ่งครึ่ง', 'เริ่ม merge', 'หยิบซ้าย', 'หยิบขวา', 'คัดลอก'];
    for (const k of kinds) expect(steps.some((s) => s.narration.startsWith(k))).toBe(true);
  });

  it('takes the left element on a tie (stable)', () => {
    const steps = mergeSort.trace({ a: [2, 2] });
    const take = steps.find((s) => s.narration.startsWith('หยิบ'));
    expect(take?.narration.startsWith('หยิบซ้าย')).toBe(true);
  });

  it('keeps the trace under MAX_STEPS at the limit (12 values, worst case)', () => {
    const a = Array.from({ length: 12 }, (_, i) => (i % 2 === 0 ? 99 - i : -99 + i));
    expect(mergeSort.trace({ a }).length).toBeLessThan(VISUALIZER.MAX_STEPS);
  });
});
