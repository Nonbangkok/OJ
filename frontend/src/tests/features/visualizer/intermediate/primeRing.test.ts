import primeRing from '../../../../features/visualizer/algorithms/intermediate/primeRing';
import { VISUALIZER } from '../../../../config/constants';

const codeLines = primeRing.code.split('\n');
const lit = (line: number[]) => line.map((l) => codeLines[l - 1]).join('\n');
const parse = (text: string) => primeRing.parse(text, {});

const prime = (x: number) => {
  if (x < 2) return false;
  for (let d = 2; d * d <= x; d++) if (x % d === 0) return false;
  return true;
};

/** Independent reference: enumerate every permutation of 2..n, then check the whole ring at the end. */
function referenceWays(n: number): number {
  const rest = Array.from({ length: n - 1 }, (_, i) => i + 2);
  let ways = 0;
  const go = (chosen: number[], left: number[]) => {
    if (left.length === 0) {
      const ring = [1, ...chosen];
      if (ring.every((v, i) => prime(v + ring[(i + 1) % n]))) ways++;
      return;
    }
    left.forEach((v, i) => go([...chosen, v], [...left.slice(0, i), ...left.slice(i + 1)]));
  };
  go([], rest);
  return ways;
}

describe('prime ring (state space search) module', () => {
  it('parses every example', () => {
    expect(primeRing.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of primeRing.examples) expect(parse(ex.input).ok).toBe(true);
  });

  it('parses a CRLF paste with trailing blanks', () => {
    expect(parse('6 \r\n\r\n')).toEqual({ ok: true, value: { n: 6 } });
  });

  it('rejects bad input on the right line', () => {
    const err = (text: string) => {
      const r = parse(text);
      return 'errors' in r ? r.errors.map((e) => e.line) : [];
    };
    expect(err('')).toEqual([0]);
    expect(err('1')).toEqual([1]);
    expect(err('9')).toEqual([1]);
    expect(err('x')).toEqual([1]);
    expect(err('4 5')).toEqual([1]);
    expect(err('4\n5')).toEqual([2]);
  });

  it('counts the same rings as the brute force for every n (N = 6 gives 2: 1 4 3 2 5 6 and 1 6 5 2 3 4)', () => {
    for (let n = 2; n <= 8; n++) {
      const steps = primeRing.trace({ n });
      expect(steps[steps.length - 1].vars.ways).toBe(referenceWays(n));
    }
    expect(referenceWays(6)).toBe(2);
  });

  it('keeps every step on a line of the code and the view consistent', () => {
    for (let n = 2; n <= 8; n++) {
      for (const st of primeRing.trace({ n })) {
        expect(st.line.length).toBeGreaterThan(0);
        for (const l of st.line) {
          expect(l).toBeGreaterThanOrEqual(1);
          expect(l).toBeLessThanOrEqual(codeLines.length);
        }
        const v = st.view;
        expect(v.ring).toHaveLength(n);
        expect(v.ring[0]).toBe(1);
        // The placed part of the ring never repeats a value and every neighbouring sum is prime.
        const placed = v.ring.filter((x): x is number => x !== null);
        expect(new Set(placed).size).toBe(placed.length);
        for (let p = 1; p < placed.length; p++) expect(prime(placed[p - 1] + placed[p])).toBe(true);
        expect(v.cols).toHaveLength(n - 1);
      }
    }
  });

  it('lights the statement each kind of step depicts', () => {
    const steps = primeRing.trace({ n: 6 });
    for (const st of steps) {
      const text = lit(st.line);
      if (st.narration.startsWith('เรียก')) expect(text).toContain('void place(int pos)');
      if (st.narration.startsWith('วางครบ')) expect(text).toContain('if (pos == n)');
      if (st.narration.startsWith('ปิดวง')) expect(text).toContain('if (isPrime(ring[n - 1] + ring[0])) ways++;');
      if (st.narration.startsWith('ข้าม')) expect(text).toContain('if (used[v]) continue;');
      if (st.narration.startsWith('ตัดกิ่ง')) expect(text).toContain('if (!isPrime(ring[pos - 1] + v)) continue;');
      if (st.narration.startsWith('วาง ')) expect(text).toContain('used[v] = true;');
      if (st.narration.startsWith('วาง ')) expect(text).toContain('ring[pos] = v;');
      if (st.narration.startsWith('undo')) expect(text).toContain('used[v] = false;');
    }
    for (const k of ['เรียก', 'วางครบ', 'ปิดวง', 'ข้าม', 'ตัดกิ่ง', 'วาง ', 'undo']) {
      expect(steps.some((s) => s.narration.startsWith(k))).toBe(true);
    }
  });

  it('tests a value in its own step, before it is pruned or placed, showing the trying cell and edge', () => {
    const steps = primeRing.trace({ n: 6 });
    steps.forEach((st, k) => {
      if (!st.narration.startsWith('ทดสอบ')) return;
      expect(lit(st.line)).toContain('if (!isPrime(ring[pos - 1] + v)) continue;');
      expect(st.view.trying).not.toBeNull();
      const { pos, v } = st.view.trying as { pos: number; v: number };
      expect(st.view.cols[pos - 1][v - 2]).toBe('trying');
      const next = steps[k + 1];
      expect(next.narration.startsWith('ตัดกิ่ง') || next.narration.startsWith('วาง ')).toBe(true);
      expect(next.view.cols[pos - 1][v - 2]).toBe(next.narration.startsWith('ตัดกิ่ง') ? 'pruned' : 'chosen');
    });
    expect(steps.some((s) => s.view.cols.flat().includes('trying'))).toBe(true);
    // Every non-used candidate is tested exactly once before its prune or choose step.
    const tested = steps.filter((s) => s.narration.startsWith('ทดสอบ')).length;
    const decided = steps.filter((s) => s.narration.startsWith('ตัดกิ่ง') || s.narration.startsWith('วาง ')).length;
    expect(tested).toBe(decided);
  });

  it('returns from every place(): the column clears before the parent undoes', () => {
    const steps = primeRing.trace({ n: 6 });
    const calls = steps.filter((s) => s.narration.startsWith('เรียก')).length;
    const returns = steps.filter((s) => s.narration.startsWith('คืนค่า'));
    expect(returns.length).toBe(calls);
    steps.forEach((st, k) => {
      if (!st.narration.startsWith('คืนค่า')) return;
      expect(lit(st.line)).toMatch(/^\}|return;/m);
      if (st.view.trying === null && st.narration.includes('ล้างตัวเลือก')) {
        const pos = Number(/place\((\d+)\)/.exec(st.narration)?.[1]);
        expect(st.view.cols[pos - 1].every((c) => c === 'idle')).toBe(true);
      }
      const next = steps[k + 1];
      if (next && next.narration.startsWith('undo')) expect(next.line).not.toEqual(st.line);
    });
  });

  it('chooses and undoes in pairs: every placed value is later undone', () => {
    const steps = primeRing.trace({ n: 6 });
    expect(steps.filter((s) => s.narration.startsWith('วาง ')).length).toBe(steps.filter((s) => s.narration.startsWith('undo')).length);
  });

  it('ends with only ring[0] placed, every candidate column cleared, and no leftover try', () => {
    const last = primeRing.trace({ n: 6 }).slice(-1)[0];
    expect(last.view.ring.filter((x) => x !== null)).toEqual([1]);
    expect(last.view.trying).toBeNull();
    expect(last.view.cols.flat().every((c) => c === 'idle')).toBe(true);
  });

  it('keeps the trace under MAX_STEPS at the limit', () => {
    const steps = primeRing.trace({ n: 8 });
    expect(steps.length).toBeGreaterThan(300);
    expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
  });
});
