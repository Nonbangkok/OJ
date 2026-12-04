import binaryExponentiation, { type BinExpInput } from '../../../../features/visualizer/algorithms/foundations-b/binaryExponentiation';
import { BITS, bitsGeometry } from '../../../../features/visualizer/renderers/foundations-b/BitsRenderer';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';

const codeLines = binaryExponentiation.code.split('\n');
const litText = (line: number[]) => line.map((l) => codeLines[l - 1]).join('\n');
const ok = (text: string): BinExpInput => {
  const r = binaryExponentiation.parse(text, {});
  if (!('value' in r)) throw new Error(JSON.stringify('errors' in r ? r.errors : r));
  return r.value;
};

// Reference: multiply one a at a time (the slow loop from the top of the lesson), all in BigInt.
const slowPower = (a: bigint, b: number, m: bigint): bigint => {
  let r = 1n % m;
  for (let i = 0; i < b; i++) r = (r * (a % m)) % m;
  return r;
};

describe('binary exponentiation module', () => {
  it('parses every example (and has at least two)', () => {
    expect(binaryExponentiation.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of binaryExponentiation.examples) expect(binaryExponentiation.parse(ex.input, {}).ok).toBe(true);
  });

  it('the default example is interesting within about 15-40 steps', () => {
    const steps = binaryExponentiation.trace(ok(binaryExponentiation.examples[0].input));
    expect(steps.length).toBeGreaterThanOrEqual(15);
    expect(steps.length).toBeLessThanOrEqual(40);
  });

  it('accepts CRLF, extra spaces and trailing blank lines', () => {
    expect(binaryExponentiation.parse('3   13 7 \r\n\r\n', {})).toEqual({ ok: true, value: { a: 3n, b: 13, m: 7 } });
  });

  it('rejects input outside the limits on line 1 (or line 2 for extra lines)', () => {
    const line = (text: string) => {
      const r = binaryExponentiation.parse(text, {});
      return 'errors' in r ? r.errors[0].line : -1;
    };
    expect(line('')).toBe(1);
    expect(line('3 13')).toBe(1);
    expect(line('3 13 7 1')).toBe(1);
    expect(line('3 1048576 7')).toBe(1);
    expect(line('3 -1 7')).toBe(1);
    expect(line('3 13 0')).toBe(1);
    expect(line('3 13 3037000500')).toBe(1);
    expect(line('1000000000000000001 13 7')).toBe(1);
    expect(line('x 13 7')).toBe(1);
    expect(line('3 13 7\n1 2 3')).toBe(2);
  });

  it('matches the lesson worked example: 3^13 mod 7 = 3 in 4 rounds', () => {
    const steps = binaryExponentiation.trace(ok('3 13 7'));
    const last = steps[steps.length - 1];
    expect(last.vars.result).toBe(3);
    expect(steps.filter((s) => litText(s.line).includes('b >>= 1;'))).toHaveLength(4);
  });

  it('final result matches a slow reference on random inputs', () => {
    const rnd = mulberry32(11);
    for (let c = 0; c < 300; c++) {
      const a = BigInt(Math.floor(rnd() * 1e9));
      const b = Math.floor(rnd() * 400);
      const m = 1 + Math.floor(rnd() * 1e9);
      const steps = binaryExponentiation.trace({ a, b, m });
      expect(String(steps[steps.length - 1].vars.result)).toBe(String(slowPower(a, b, BigInt(m))));
      expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
    }
  });

  it('handles the corner cases: m = 1, b = 0, a = 0, a up to 10^18', () => {
    const res = (a: bigint, b: number, m: number) => {
      const steps = binaryExponentiation.trace({ a, b, m });
      return String(steps[steps.length - 1].vars.result);
    };
    expect(res(5n, 0, 1)).toBe('0');
    expect(res(5n, 0, 7)).toBe('1');
    expect(res(0n, 0, 7)).toBe('1');
    expect(res(0n, 5, 7)).toBe('0');
    const big = 10n ** 18n;
    expect(res(big, 12345, 1000000007)).toBe(String(slowPower(big, 12345, 1000000007n)));
    expect(res(3037000498n, 777, 3037000499)).toBe(String(slowPower(3037000498n, 777, 3037000499n)));
  });

  it('shows the exponent bits shrinking and the multiply only on a set low bit', () => {
    const steps = binaryExponentiation.trace(ok('3 13 7'));
    for (const s of steps) {
      expect(s.view.rows[0].label).toBe('b');
      const bits = s.view.rows[0].bits;
      const b = Number(s.vars.b);
      expect(bits.reduce((v, bit, i) => v + bit * 2 ** i, 0)).toBe(b);
    }
    const ifSteps = steps.filter((s) => litText(s.line).includes('if (b & 1) result = result * a % m;'));
    expect(ifSteps.map((s) => Boolean(s.view.boxes[0].changed))).toEqual([true, false, true, true]);
    for (const s of ifSteps) expect(s.view.rows[0].highlight).toEqual([0]);
  });

  it('lights the statement each step depicts', () => {
    const steps = binaryExponentiation.trace(ok('3 13 7'));
    expect(steps[0].line.map((l) => codeLines[l - 1]).join('')).toContain('cout << power(a, b, m)');
    expect(steps.some((s) => litText(s.line).includes('long long result = 1 % m;'))).toBe(true);
    expect(steps.some((s) => litText(s.line).includes('a %= m;'))).toBe(true);
    expect(steps.some((s) => litText(s.line).includes('a = a * a % m;'))).toBe(true);
    expect(steps.some((s) => litText(s.line).includes('return result;'))).toBe(true);
    for (const s of steps) {
      if (s.narration.startsWith('a = a * a')) expect(litText(s.line)).toContain('a = a * a % m;');
      if (s.narration.startsWith('b >>= 1')) expect(litText(s.line)).toContain('b >>= 1;');
      for (const l of s.line) {
        expect(l).toBeGreaterThanOrEqual(1);
        expect(l).toBeLessThanOrEqual(codeLines.length);
      }
    }
  });

  it('stays under MAX_STEPS at the limits and draws inside the box', () => {
    const steps = binaryExponentiation.trace({ a: 10n ** 18n, b: 1048575, m: 999999937 });
    expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
    expect(steps.length).toBeLessThanOrEqual(100);
    for (const s of steps) {
      const g = bitsGeometry(s.view);
      expect(s.view.width).toBe(20);
      for (let p = 0; p < s.view.width; p++) {
        expect(g.cellX(p)).toBeGreaterThanOrEqual(0);
        expect(g.cellX(p) + BITS.CELL).toBeLessThanOrEqual(g.W);
      }
      for (const row of s.view.rows) {
        expect(g.x0 + g.bitsW + 10 + (2 + row.value.length) * BITS.FONT * 0.62).toBeLessThanOrEqual(g.W);
      }
      if (s.view.note) expect(g.noteY + 10).toBeLessThanOrEqual(g.H);
    }
  });
});
