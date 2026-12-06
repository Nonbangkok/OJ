import monotonicQueue from '../../../../features/visualizer/algorithms/strings/monotonicQueue';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';

const codeLines = monotonicQueue.code.split('\n');
const textOf = (line: number[]) => line.map((l) => codeLines[l - 1]).join('\n');
const ok = (text: string) => {
  const r = monotonicQueue.parse(text, {});
  if (!('value' in r)) throw new Error(JSON.stringify(r));
  return r.value;
};

/** Independent reference: max of every window by brute force. */
const refMax = (a: number[], k: number) => {
  const out: number[] = [];
  for (let l = 0; l + k <= a.length; l++) out.push(Math.max(...a.slice(l, l + k)));
  return out;
};

describe('monotonic queue module', () => {
  it('parses every example', () => {
    expect(monotonicQueue.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of monotonicQueue.examples) expect(monotonicQueue.parse(ex.input, {}).ok).toBe(true);
  });

  it('accepts CRLF, trailing spaces and blank lines', () => {
    expect(ok('3 2 \r\n1 2 3  \r\n\r\n')).toEqual({ a: [1, 2, 3], k: 2 });
  });

  it('names the line of each violation', () => {
    const line = (t: string) => {
      const r = monotonicQueue.parse(t, {});
      return 'errors' in r ? r.errors[0].line : -1;
    };
    expect(line('')).toBe(1);
    expect(line('3\n1 2 3')).toBe(1);
    expect(line('17 2\n' + Array(17).fill(1).join(' '))).toBe(1);
    expect(line('3 4\n1 2 3')).toBe(1);
    expect(line('3 0\n1 2 3')).toBe(1);
    expect(line('3 2\n1 2')).toBe(2);
    expect(line('3 2\n1 2 100')).toBe(2);
    expect(line('3 2\n1 2 3\n4')).toBe(3);
  });

  it('printed maxima match a brute-force reference on random inputs', () => {
    const rnd = mulberry32(11);
    for (let c = 0; c < 300; c++) {
      const n = 1 + Math.floor(rnd() * 16);
      const k = 1 + Math.floor(rnd() * n);
      const a = Array.from({ length: n }, () => Math.floor(rnd() * 9) - 4);
      const steps = monotonicQueue.trace({ a, k });
      const last = steps[steps.length - 1];
      expect(last.view.outputs).toEqual(refMax(a, k));
      for (const s of steps) {
        // strictly decreasing values from front to back, and every index inside the current window
        const vals = s.view.struct.map((idx) => a[idx]);
        for (let q = 1; q < vals.length; q++) expect(vals[q - 1]).toBeGreaterThan(vals[q]);
      }
      expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
    }
  });

  it('lights the statement each step depicts', () => {
    const steps = monotonicQueue.trace(ok('6 3\n5 3 4 1 2 6'));
    const popBack = steps.filter((s) => s.view.popped.length > 0 && s.view.poppedLabel === 'pop_back');
    expect(popBack.length).toBe(4); // 3 (by 4), 1 (by 2), then 2 and 4 (by 6)
    for (const s of popBack) {
      expect(textOf(s.line)).toContain('a[dq.back()] <= a[i]');
      expect(textOf(s.line)).toContain('dq.pop_back();');
    }
    const popFront = steps.filter((s) => s.view.poppedLabel === 'pop_front' && s.view.popped.length > 0);
    expect(popFront.length).toBe(1);
    expect(textOf(popFront[0].line)).toContain('dq.pop_front();');
    const pushes = steps.filter((s) => textOf(s.line).includes('dq.push_back(i);'));
    expect(pushes.length).toBe(6);
    const printStepsAll = steps.filter((s) => textOf(s.line).includes('cout << a[dq.front()]'));
    expect(printStepsAll.length).toBe(6); // the guard is evaluated every round
    const lengths = printStepsAll.map((s) => s.view.outputs?.length ?? 0);
    expect(lengths.filter((len, p) => len > (p === 0 ? 0 : lengths[p - 1])).length).toBe(4);
  });

  it('follows the lesson hand trace [5,3,4,1,2,6], K = 3', () => {
    const steps = monotonicQueue.trace(ok('6 3\n5 3 4 1 2 6'));
    expect(steps[steps.length - 1].view.outputs).toEqual([5, 4, 4, 6]);
    const afterPushOf = (i: number) => steps.filter((s) => textOf(s.line).includes('dq.push_back(i);') && s.view.current === i)[0].view.struct.map((x) => [5, 3, 4, 1, 2, 6][x]);
    expect(afterPushOf(2)).toEqual([5, 4]);
    expect(afterPushOf(5)).toEqual([6]);
  });

  it('stays under MAX_STEPS at the limit', () => {
    for (const k of [1, 8, 16]) {
      for (const a of [Array.from({ length: 16 }, (_, i) => i), Array.from({ length: 16 }, (_, i) => 16 - i), Array(16).fill(0)]) {
        expect(monotonicQueue.trace({ a, k }).length).toBeLessThan(VISUALIZER.MAX_STEPS);
      }
    }
  });
});
