import merge, { type MergeInput } from '../../../../features/visualizer/algorithms/foundations/twoPointersMerge';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';

const errorsOf = (text: string) => {
  const r = merge.parse(text, {});
  return 'errors' in r ? r.errors : [];
};
const valueOf = (text: string): MergeInput => {
  const r = merge.parse(text, {});
  if (!('value' in r)) throw new Error('parse failed');
  return r.value;
};
const codeLines = merge.code.split('\n');
const litText = (line: number[]) => line.map((l) => codeLines[l - 1]).join('\n');

describe('two pointers (merge two sorted arrays) module', () => {
  it('parses every example', () => {
    expect(merge.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of merge.examples) expect(errorsOf(ex.input)).toEqual([]);
  });

  it('parses a CRLF paste with trailing spaces and blank lines', () => {
    expect(valueOf('2 3 \r\n1 4 \r\n2 3 9\r\n\r\n')).toEqual({ A: [1, 4], B: [2, 3, 9] });
  });

  it('rejects limits on the line they come from', () => {
    expect(errorsOf('')[0].line).toBe(1);
    expect(errorsOf('2')[0].line).toBe(1);
    expect(errorsOf('0 2\n\n1 2')[0].line).toBe(1);
    expect(errorsOf('7 1\n1 2 3 4 5 6 7\n1')[0].line).toBe(1);
    expect(errorsOf('2 2')[0].line).toBe(2);
    expect(errorsOf('2 2\n1')[0].line).toBe(2);
    expect(errorsOf('2 2\n1 2')[0].line).toBe(3);
    expect(errorsOf('2 2\n1 2\n3')[0].line).toBe(3);
    expect(errorsOf('2 2\n1 2\n3 100')[0].line).toBe(3);
    expect(errorsOf('1 1\n1\n2\n3')[0].line).toBe(4);
  });

  it('offers a sort fix for an unsorted row', () => {
    const r = merge.parse('3 2\n5 1 3\n2 4', {});
    expect('errors' in r && r.errors[0].line).toBe(2);
    expect('errors' in r && r.fix?.text).toBe('3 2\n1 3 5\n2 4');
    const both = merge.parse('2 2\n3 1\n4 2', {});
    expect('errors' in both && both.errors.map((e) => e.line)).toEqual([2, 3]);
  });

  it('produces the sorted concatenation, with ties taken from A first, on random inputs', () => {
    const rnd = mulberry32(17);
    for (let c = 0; c < 400; c++) {
      const A = Array.from({ length: 1 + Math.floor(rnd() * 6) }, () => Math.floor(rnd() * 8)).sort((p, q) => p - q);
      const B = Array.from({ length: 1 + Math.floor(rnd() * 6) }, () => Math.floor(rnd() * 8)).sort((p, q) => p - q);
      const steps = merge.trace({ A, B });
      const last = steps[steps.length - 1];
      expect(last.view.out.values).toEqual([...A, ...B].sort((p, q) => p - q));
      expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
      // reference for the tie rule: a stable merge labels A's copy before B's
      const labelled = [...A.map((v) => ({ v, from: 0 })), ...B.map((v) => ({ v, from: 1 }))].sort((p, q) => p.v - q.v || p.from - q.from);
      expect(steps.flatMap((s) => (s.view.taken ? [s.view.taken] : []))).toEqual(labelled.map((x) => (x.from === 0 ? 'A' : 'B')));
    }
  });

  it('lights the statement each step depicts, including the <= tie and the drains', () => {
    const steps = merge.trace({ A: [1, 5, 7], B: [5, 9] });
    const has = (needle: string) => steps.filter((s) => litText(s.line).includes(needle));
    expect(has('size_t i = 0, j = 0;').length).toBe(1);
    expect(has('if (A[i] <= B[j]) out.push_back(A[i++]);').length).toBe(4); // 1 (A), 5 (tie, A), 5 (B), 7 (A)
    expect(has('else out.push_back(B[j++]);').length).toBe(1);
    expect(has('while (i < A.size()) out.push_back(A[i++]);').length).toBe(1); // A is empty: one step that says so
    expect(has('while (j < B.size()) out.push_back(B[j++]);').length).toBe(1); // 9 is drained
    expect(has('return out;').length).toBe(1);
    const tie = steps.find((s) => s.narration.includes('เท่ากัน'));
    expect(tie?.view.taken).toBe('A');
    expect(litText(tie?.line ?? [])).not.toContain('else out.push_back(B[j++]);');
    for (const s of steps) for (const l of s.line) expect(l >= 1 && l <= codeLines.length).toBe(true);
  });

  it('drains the side that is left when the other runs out, and shows an empty drain too', () => {
    const steps = merge.trace({ A: [1, 2], B: [8, 9, 10] });
    const drainB = steps.filter((s) => litText(s.line).includes('while (j < B.size())'));
    expect(drainB.length).toBe(3);
    const drainA = steps.filter((s) => litText(s.line).includes('while (i < A.size())'));
    expect(drainA.length).toBe(1);
    expect(drainA[0].narration).toContain('ไม่เหลือ');
  });

  it('stays small at the limits', () => {
    const six = [1, 2, 3, 4, 5, 6];
    expect(merge.trace({ A: six, B: six }).length).toBeLessThan(40);
  });
});
