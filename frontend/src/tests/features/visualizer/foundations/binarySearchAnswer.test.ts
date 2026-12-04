import answerSearch, { type AnswerSearchInput } from '../../../../features/visualizer/algorithms/foundations/binarySearchAnswer';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';

const errorsOf = (text: string) => {
  const r = answerSearch.parse(text, {});
  return 'errors' in r ? r.errors : [];
};
const valueOf = (text: string): AnswerSearchInput => {
  const r = answerSearch.parse(text, {});
  if (!('value' in r)) throw new Error('parse failed');
  return r.value;
};
const codeLines = answerSearch.code.split('\n');
const litText = (line: number[]) => line.map((l) => codeLines[l - 1]).join('\n');

/** Independent oracle: the smallest T whose machines make m items, found by trying T = 0, 1, 2, ... */
const smallestT = (t: number[], m: number) => {
  for (let T = 0; ; T++) if (t.reduce((p, q) => p + Math.floor(T / q), 0) >= m) return T;
};

describe('binary search on the answer module', () => {
  it('parses every example', () => {
    expect(answerSearch.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of answerSearch.examples) expect(errorsOf(ex.input)).toEqual([]);
  });

  it('parses a CRLF paste with trailing spaces and blank lines', () => {
    expect(valueOf('3 10 \r\n2 3 7  \r\n\r\n')).toEqual({ t: [2, 3, 7], m: 10 });
  });

  it('rejects limits on the line they come from', () => {
    expect(errorsOf('')[0].line).toBe(1);
    expect(errorsOf('3')[0].line).toBe(1);
    expect(errorsOf('9 10\n1 2 3 4 5 6 7 8 9')[0].line).toBe(1);
    expect(errorsOf('0 10\n')[0].line).toBe(1);
    expect(errorsOf('2 0\n1 2')[0].line).toBe(1);
    expect(errorsOf('2 61\n1 2')[0].line).toBe(1);
    expect(errorsOf('2 5')[0].line).toBe(2);
    expect(errorsOf('3 5\n1 2')[0].line).toBe(2);
    expect(errorsOf('2 5\n1 0')[0].line).toBe(2);
    expect(errorsOf('2 5\n1 31')[0].line).toBe(2);
    expect(errorsOf('2 5\n1 2\n3')[0].line).toBe(3);
  });

  it('finds the same T as a linear scan on random inputs, and ok is monotone along the way', () => {
    const rnd = mulberry32(3);
    for (let c = 0; c < 300; c++) {
      const n = 1 + Math.floor(rnd() * 8);
      const t = Array.from({ length: n }, () => 1 + Math.floor(rnd() * 30));
      const m = 1 + Math.floor(rnd() * 60);
      const steps = answerSearch.trace({ t, m });
      const last = steps[steps.length - 1];
      expect(last.view.answer).toBe(smallestT(t, m));
      expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
      for (const p of last.view.history) expect(p.ok).toBe(t.reduce((s, q) => s + Math.floor(p.value / q), 0) >= m);
      // lo and hi only move inward; ok(lo) stays false and ok(hi) true (lo = 0 is never probed, hi starts at min t * m).
      const okAt = (T: number) => t.reduce((q, w) => q + Math.floor(T / w), 0) >= m;
      let lo = 0;
      let hi = Infinity;
      for (const s of steps.slice(1)) {
        expect(s.view.lo).toBeGreaterThanOrEqual(lo);
        expect(s.view.hi).toBeLessThanOrEqual(hi);
        if (s.view.lo > 0) expect(okAt(s.view.lo)).toBe(false);
        expect(okAt(s.view.hi)).toBe(true);
        lo = s.view.lo;
        hi = s.view.hi;
      }
    }
  });

  it("follows the lesson's walk-through: t = [2, 3, 7], M = 10 probes 10, 15, 12, 11 and answers 12", () => {
    const steps = answerSearch.trace({ t: [2, 3, 7], m: 10 });
    const last = steps[steps.length - 1];
    expect(last.view.history).toEqual([
      { value: 10, ok: false },
      { value: 15, ok: true },
      { value: 12, ok: true },
      { value: 11, ok: false },
    ]);
    expect(last.view.answer).toBe(12);
    // the lesson's arithmetic: 10/2 + 10/3 + 10/7 = 5 + 3 + 1 = 9 < 10
    const firstCall = steps.filter((s) => s.view.check && s.view.check.T === 10);
    const lastRow = firstCall[firstCall.length - 1].view.check;
    expect(lastRow?.rows.map((r) => r.made)).toEqual([5, 3, 1]);
    expect(lastRow?.total).toBe(9);
  });

  it('stops adding as soon as made >= m, like the code (rows after it are skipped)', () => {
    const steps = answerSearch.trace({ t: [1, 1, 5, 5], m: 4 });
    const early = steps.find((s) => s.view.check && s.view.check.verdict === true && s.view.check.rows.some((r) => r.state === 'skipped'));
    expect(early).toBeTruthy();
    expect(litText(early?.line ?? [])).toContain('if (made >= m) return true;');
  });

  it('lights the statement each step depicts', () => {
    const steps = answerSearch.trace({ t: [2, 3, 7], m: 10 });
    const count = (needle: string) => steps.filter((s) => litText(s.line).includes(needle)).length;
    expect(count('long long lo = 0;')).toBe(1);
    expect(count('long long hi = *min_element')).toBe(1);
    expect(count('long long mid = lo + (hi - lo) / 2;')).toBe(4);
    expect(count('long long made = 0;')).toBe(4);
    expect(count('made += T / ti;')).toBeGreaterThanOrEqual(10);
    expect(count('return false;')).toBe(2);
    expect(count('if (ok(mid)) hi = mid;')).toBe(8); // the ok() call step and the decision step
    expect(count('else lo = mid;')).toBe(2);
    expect(count("cout << hi")).toBe(1);
    for (const s of steps) {
      expect(s.line.length).toBeGreaterThan(0);
      for (const l of s.line) expect(l >= 1 && l <= codeLines.length).toBe(true);
    }
  });

  it('highlights the machine being read, even when several machines share the same t', () => {
    const steps = answerSearch.trace({ t: [3, 3, 3, 25], m: 30 });
    const reading = steps.filter((s) => litText(s.line).includes('made += T / ti;'));
    expect(reading.length).toBeGreaterThan(0);
    for (const s of reading) {
      const cur = s.view.check?.rows.findIndex((r) => r.state === 'current');
      const hl = (s.vars.t as { highlight?: number[] }).highlight;
      expect(hl).toEqual([cur]);
    }
  });

  it('lights the ok(mid) call line on the call step', () => {
    const steps = answerSearch.trace({ t: [2, 3, 7], m: 10 });
    const call = steps.find((s) => litText(s.line).includes('long long made = 0;'));
    expect(litText(call?.line ?? [])).toContain('if (ok(mid)) hi = mid;');
  });

  it('handles the smallest range (hi = lo + 1 at the start) without probing', () => {
    const steps = answerSearch.trace({ t: [1], m: 1 });
    expect(steps[steps.length - 1].view.answer).toBe(1);
    expect(steps[steps.length - 1].view.history).toEqual([]);
  });

  it('stays far below MAX_STEPS at the limits', () => {
    const steps = answerSearch.trace({ t: Array.from({ length: 8 }, () => 30), m: 60 });
    expect(steps.length).toBeLessThan(300);
    expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
  });
});
