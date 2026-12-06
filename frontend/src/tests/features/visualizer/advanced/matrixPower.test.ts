import matrixPower from '../../../../features/visualizer/algorithms/advanced/matrixPower';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';

const MOD = 1000000007n;
const errorsOf = (text: string) => {
  const r = matrixPower.parse(text, {});
  return 'errors' in r ? r.errors : [];
};
const valueOf = (text: string) => {
  const r = matrixPower.parse(text, {});
  if (!('value' in r)) throw new Error('parse failed');
  return r.value;
};
type ArrVar = { kind: 'array'; items: number[] };
type MatVar = { kind: 'matrix'; rows: number[][] };
const rowsOf = (v: unknown) => (v as MatVar).rows;

/** Independent reference: fast doubling on (F_k, F_{k+1}), no matrices. */
function fib(n: bigint): [bigint, bigint] {
  if (n === 0n) return [0n, 1n];
  const [a, b] = fib(n >> 1n);
  const c = (a * (((2n * b - a) % MOD) + MOD)) % MOD;
  const d = (a * a + b * b) % MOD;
  return n & 1n ? [d, (c + d) % MOD] : [c, d];
}

describe('matrix exponentiation module', () => {
  it('parses every example; the default (n = 10) is the lesson hand trace and fits 15-40 steps', () => {
    expect(matrixPower.examples.length).toBeGreaterThanOrEqual(2);
    expect(matrixPower.examples[0].input).toBe('10');
    for (const ex of matrixPower.examples) expect(errorsOf(ex.input)).toEqual([]);
    const steps = matrixPower.trace(valueOf('10'));
    expect(steps.length).toBeGreaterThanOrEqual(15);
    expect(steps.length).toBeLessThanOrEqual(40);
  });

  it('parses a pasted value with CRLF and blank lines, and rejects bad input on its line', () => {
    expect(valueOf('10 \r\n\r\n')).toEqual({ n: '10' });
    expect(valueOf('0').n).toBe('0');
    expect(valueOf('1000000000000000000').n).toBe('1000000000000000000');
    expect(errorsOf('').map((e) => e.line)).toEqual([1]);
    expect(errorsOf('abc').map((e) => e.line)).toEqual([1]);
    expect(errorsOf('-1').map((e) => e.line)).toEqual([1]);
    expect(errorsOf('1.5').map((e) => e.line)).toEqual([1]);
    expect(errorsOf('1e5').map((e) => e.line)).toEqual([1]);
    expect(errorsOf('1 2').map((e) => e.line)).toEqual([1]);
    expect(errorsOf('1000000000000000001').map((e) => e.line)).toEqual([1]);
    expect(errorsOf('5\n6').map((e) => e.line)).toEqual([2]);
  });

  it('reproduces the lesson hand trace for n = 10 (result and a after each round)', () => {
    const steps = matrixPower.trace(valueOf('10'));
    const squares = steps.filter((s) => s.line.some((l) => matrixPower.code.split('\n')[l - 1].includes('a = multiply(a, a);')));
    expect(squares.map((s) => rowsOf(s.vars.a))).toEqual([
      [[2, 1], [1, 1]],
      [[5, 3], [3, 2]],
      [[34, 21], [21, 13]],
      [[1597, 987], [987, 610]],
    ]);
    const bits = steps.filter((s) => s.line.some((l) => matrixPower.code.split('\n')[l - 1].includes('if (e & 1)')));
    expect(bits.map((s) => s.vars['e & 1'])).toEqual([0, 1, 0, 1]);
    expect(rowsOf(bits[1].vars.result)).toEqual([[2, 1], [1, 1]]);
    expect(rowsOf(bits[3].vars.result)).toEqual([[89, 55], [55, 34]]);
    const last = steps[steps.length - 1];
    expect(last.vars.answer).toBe(55);
  });

  it('gives F_n mod 1e9+7 like the lesson says for n = 1e18, and matches the doubling reference on 150 random n', () => {
    const big = matrixPower.trace(valueOf('1000000000000000000'));
    expect(big[big.length - 1].vars.answer).toBe(209783453);
    expect(big.length).toBeLessThan(VISUALIZER.MAX_STEPS);
    const rnd = mulberry32(64);
    for (let t = 0; t < 150; t++) {
      const digits = 1 + Math.floor(rnd() * 18);
      let n = 0n;
      for (let d = 0; d < digits; d++) n = n * 10n + BigInt(Math.floor(rnd() * 10));
      const steps = matrixPower.trace({ n: n.toString() });
      const last = steps[steps.length - 1];
      const [fn, fn1] = fib(n);
      expect(last.vars.answer).toBe(Number(fn));
      expect((last.vars.v as unknown as ArrVar).items).toEqual([Number(fn1), Number(fn)]);
      if (n > 0n) {
        const [fprev] = fib(n - 1n);
        // result = M^n = [[F(n+1), F(n)], [F(n), F(n-1)]]
        const res = steps.find((s) => s.line.some((l) => matrixPower.code.split('\n')[l - 1].includes('return result;')));
        expect(rowsOf((res as typeof steps[number]).vars.result)).toEqual([[Number(fn1), Number(fn)], [Number(fn), Number(fprev)]]);
      }
    }
  });

  it('handles n = 0 (identity, F_0 = 0) and n = 1', () => {
    const zero = matrixPower.trace(valueOf('0'));
    expect(zero[zero.length - 1].vars.answer).toBe(0);
    expect(zero.some((s) => s.line.some((l) => matrixPower.code.split('\n')[l - 1].includes('e >>= 1;')))).toBe(false);
    const one = matrixPower.trace(valueOf('1'));
    expect(one[one.length - 1].vars.answer).toBe(1);
  });

  it('keeps every shown number below the modulus', () => {
    for (const s of matrixPower.trace(valueOf('999999999999999989'))) {
      for (const key of ['result', 'a']) {
        const rows = s.vars[key] ? rowsOf(s.vars[key]) : [];
        for (const row of rows) for (const x of row) {
          expect(x).toBeGreaterThanOrEqual(0);
          expect(x).toBeLessThan(Number(MOD));
        }
      }
    }
  });

  it('tracks the exponent bits: shifted counts the bits e >>= 1 has dropped', () => {
    const steps = matrixPower.trace(valueOf('10'));
    for (const s of steps) {
      expect(s.view.bits).toBe('1010');
      expect(s.view.shifted).toBeGreaterThanOrEqual(0);
      expect(s.view.shifted).toBeLessThanOrEqual(4);
      expect(BigInt(s.view.bits.length - s.view.shifted === 0 ? 0 : `0b${s.view.bits.slice(0, s.view.bits.length - s.view.shifted)}`)).toBe(BigInt((s.vars.e ?? s.vars.n) as string));
    }
    expect(steps[steps.length - 1].view.shifted).toBe(4);
  });

  it('highlights the lines each step kind depicts', () => {
    const lines = matrixPower.code.split('\n');
    const kinds = new Set<string>();
    for (const input of ['0', '1', '10', '13', '255', '1000000000000000000']) {
      for (const s of matrixPower.trace(valueOf(input))) {
        expect(s.line.length).toBeGreaterThan(0);
        for (const l of s.line) {
          expect(l).toBeGreaterThanOrEqual(1);
          expect(l).toBeLessThanOrEqual(lines.length);
        }
        expect(new Set(s.line).size).toBe(s.line.length);
        const text = s.line.map((l) => lines[l - 1]).join('\n');
        const role = (name: string) => s.view.matrices.find((m) => m.name === name)?.role;
        if (text.includes('cout << v[1]')) {
          kinds.add('print');
        } else if (text.includes('Matrix result = unit(a.size());')) {
          kinds.add('init');
          expect(text).toContain('mulVec(matPow(m, n), {1, 0})');
        } else if (text.includes('mulVec(matPow(m, n), {1, 0})')) {
          kinds.add('vec');
          expect(text).toContain('w[i] = (w[i] + a[i][j] * v[j]) % MOD;');
        } else if (text.includes('return result;')) {
          kinds.add('return');
          expect(text).toContain('while (e > 0) {');
        } else if (text.includes('e >>= 1;')) {
          kinds.add('shift');
        } else if (text.includes('a = multiply(a, a);')) {
          kinds.add('square');
          expect(text).toContain('c[i][j] = (c[i][j] + a[i][t] * b[t][j]) % MOD;');
          expect(role('a')).toBe('written');
        } else if (text.includes('if (e & 1)')) {
          expect(text).toContain('while (e > 0) {');
          if (s.vars['e & 1'] === 1) {
            kinds.add('bit-1');
            expect(text).toContain('c[i][j] = (c[i][j] + a[i][t] * b[t][j]) % MOD;');
            expect(role('result')).toBe('written');
            expect(role('a')).toBe('read');
          } else {
            kinds.add('bit-0');
            expect(text).not.toContain('multiply(a, a)');
            expect(role('result')).toBe('idle');
          }
        } else {
          kinds.add('read');
          expect(text).toContain('cin >> n;');
        }
      }
    }
    expect([...kinds].sort()).toEqual(['bit-0', 'bit-1', 'init', 'print', 'read', 'return', 'shift', 'square', 'vec']);
  });

  it('keeps the worst case (60 bits, all ones) under MAX_STEPS', () => {
    const steps = matrixPower.trace(valueOf('999999999999999999'));
    expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
    expect(steps.length).toBeLessThan(250);
  });

  it('narrates with the lesson terms', () => {
    const text = matrixPower.trace(valueOf('10')).map((s) => s.narration).join('\n');
    for (const term of ['เมทริกซ์เอกลักษณ์', 'บิต', 'mod', 'binary exponentiation']) expect(text).toContain(term);
  });
});
