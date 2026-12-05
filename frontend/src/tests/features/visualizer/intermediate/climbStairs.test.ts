import climbStairs from '../../../../features/visualizer/algorithms/intermediate/climbStairs';
import { VISUALIZER } from '../../../../config/constants';

const codeLines = climbStairs.code.split('\n');
const lit = (line: number[]) => line.map((l) => codeLines[l - 1]).join('\n');
const parse = (text: string) => climbStairs.parse(text, {});
const MOD = 1_000_000_007n;

/** Independent reference: count the paths by explicit recursion over BigInt (memoised), then mod once. */
function reference(n: number): number {
  const memo = new Map<number, bigint>();
  const f = (k: number): bigint => {
    if (k < 0) return 0n;
    if (k === 0) return 1n;
    const hit = memo.get(k);
    if (hit !== undefined) return hit;
    const v = f(k - 1) + f(k - 2) + f(k - 3);
    memo.set(k, v);
    return v;
  };
  return Number(f(n) % MOD);
}

describe('climbing stairs (dp basics) module', () => {
  it('parses every example', () => {
    expect(climbStairs.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of climbStairs.examples) expect(parse(ex.input).ok).toBe(true);
  });

  it('parses a CRLF paste with trailing blanks', () => {
    expect(parse('7 \r\n\r\n')).toEqual({ ok: true, value: { n: 7 } });
  });

  it('rejects bad input on the right line', () => {
    const err = (text: string) => {
      const r = parse(text);
      return 'errors' in r ? r.errors.map((e) => e.line) : [];
    };
    expect(err('')).toEqual([0]);
    expect(err('0')).toEqual([1]);
    expect(err('41')).toEqual([1]);
    expect(err('x')).toEqual([1]);
    expect(err('3 4')).toEqual([1]);
    expect(err('3\n4')).toEqual([2]);
  });

  it('matches the reference for every n, including past the modulus', () => {
    for (let n = 1; n <= 40; n++) {
      const steps = climbStairs.trace({ n });
      const last = steps[steps.length - 1];
      expect(last.view.values[n]).toBe(reference(n));
      expect(last.vars.n).toBe(n);
    }
    expect(climbStairs.trace({ n: 5 }).slice(-1)[0].view.values).toEqual([1, 1, 2, 4, 7, 13]);
    // The modulus really bites inside the allowed range, so the narration has to mention it.
    expect(reference(40)).toBeLessThan(Number(MOD));
    expect(climbStairs.trace({ n: 40 }).some((s) => s.narration.includes('MOD'))).toBe(true);
  });

  it('reads exactly the cells the statement reads and fills cells in order', () => {
    const steps = climbStairs.trace({ n: 6 });
    for (const st of steps) {
      expect(st.line.length).toBeGreaterThan(0);
      for (const l of st.line) {
        expect(l).toBeGreaterThanOrEqual(1);
        expect(l).toBeLessThanOrEqual(codeLines.length);
      }
      const { current, reads, values, filled } = st.view;
      if (st.narration.startsWith('บวก')) {
        expect(current).not.toBeNull();
        expect(reads).toHaveLength(1);
        expect(reads[0]).toBeLessThan(current as number);
        expect(reads[0]).toBeGreaterThanOrEqual(0);
        expect(lit(st.line)).toContain('ways[i] = (ways[i] + ways[i - step]) % MOD;');
      }
      if (st.narration.startsWith('ข้าม')) {
        expect(reads).toEqual([]);
        expect(lit(st.line)).toContain('if (i - step >= 0)');
      }
      // Cells at or after the one being filled are still the vector's initial 0.
      if (current !== null) for (let c = current + 1; c < values.length; c++) expect(values[c]).toBe(0);
      if (current !== null) expect(filled).toBe(current);
    }
    const text = steps.map((s) => lit(s.line));
    expect(text.some((t) => t.includes('ways[0] = 1;'))).toBe(true);
    expect(text.some((t) => t.includes('cout << ways[n]'))).toBe(true);
  });

  it('lights the for (int i ...) line when i advances', () => {
    const steps = climbStairs.trace({ n: 4 });
    const firstOfEach = steps.filter((s) => s.view.reads.length === 1 && s.vars.step === 1);
    expect(firstOfEach).toHaveLength(4);
    for (const s of steps) {
      const text = lit(s.line);
      if (s.vars.step === 1) expect(text).toContain('for (int i = 1; i <= n; i++)');
      else if (s.vars.step !== undefined) expect(text).not.toContain('for (int i = 1; i <= n; i++)');
    }
  });

  it('keeps the trace under MAX_STEPS at the limit', () => {
    const steps = climbStairs.trace({ n: 40 });
    expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
    expect(steps.length).toBeGreaterThan(100);
  });
});
