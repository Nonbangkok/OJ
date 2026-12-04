import rollingHash from '../../../../features/visualizer/algorithms/strings/rollingHash';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';

const codeLines = rollingHash.code.split('\n');
const textOf = (line: number[]) => line.map((l) => codeLines[l - 1]).join('\n');
const ok = (text: string) => {
  const r = rollingHash.parse(text, {});
  if (!('value' in r)) throw new Error(JSON.stringify(r));
  return r.value;
};

const MOD = (BigInt(1) << BigInt(61)) - BigInt(1);
const RNG = '1234567890123456789';
const BASE = BigInt(RNG) % (MOD - BigInt(1000)) + BigInt(500);
/** Independent reference: H(s) = s_0 B^(k-1) + ... + s_(k-1) mod M, straight from the lesson's formula. */
const refHash = (sub: string) => sub.split('').reduce((acc, ch) => (acc * BASE + BigInt(ch.charCodeAt(0))) % MOD, BigInt(0));

describe('rolling hash module', () => {
  it('parses every example', () => {
    expect(rollingHash.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of rollingHash.examples) expect(rollingHash.parse(ex.input, {}).ok).toBe(true);
  });

  it('accepts CRLF, trailing spaces and blank lines', () => {
    expect(ok('3 1 \r\nabc  \r\n1 1 2 2 \r\n\r\n')).toEqual({ rng: RNG, s: 'abc', queries: [{ l1: 1, r1: 1, l2: 2, r2: 2 }] });
  });

  it('names the line of each violation', () => {
    const line = (t: string) => {
      const r = rollingHash.parse(t, {});
      return 'errors' in r ? r.errors[0].line : -1;
    };
    expect(line('')).toBe(1);
    expect(line('13 1\n' + 'a'.repeat(13) + '\n1 1 1 1')).toBe(1);
    expect(line('3 4\nabc\n1 1 1 1')).toBe(1);
    expect(line('3 1\nab\n1 1 1 1')).toBe(2);
    expect(line('3 1\nabC\n1 1 1 1')).toBe(2);
    expect(line('3 2\nabc\n1 1 1 1')).toBe(4);
    expect(line('3 1\nabc\n1 1 1')).toBe(3);
    expect(line('3 1\nabc\n0 1 1 1')).toBe(3);
    expect(line('3 1\nabc\n2 1 1 1')).toBe(3);
    expect(line('3 1\nabc\n1 4 1 1')).toBe(3);
    expect(line('3 1\nabc\n1 1 1 1\n1 1 1 1')).toBe(4);
  });

  it('every get() equals the formula, and Yes/No equals substring equality, on random inputs', () => {
    const rnd = mulberry32(51);
    for (let c = 0; c < 200; c++) {
      const n = 1 + Math.floor(rnd() * 12);
      const s = Array.from({ length: n }, () => 'ab'[Math.floor(rnd() * 2)]).join('');
      const q = 1 + Math.floor(rnd() * 3);
      const queries = Array.from({ length: q }, () => {
        const l1 = 1 + Math.floor(rnd() * n);
        const r1 = l1 + Math.floor(rnd() * (n - l1 + 1));
        const l2 = 1 + Math.floor(rnd() * n);
        const r2 = l2 + Math.floor(rnd() * (n - l2 + 1));
        return { l1, r1, l2, r2 };
      });
      const steps = rollingHash.trace({ rng: RNG, s, queries });
      expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
      const answers = steps.filter((st) => textOf(st.line).includes('cout << (same ? "Yes" : "No")')).map((st) => st.vars.answer);
      expect(answers).toEqual(queries.map((x) => (s.slice(x.l1 - 1, x.r1) === s.slice(x.l2 - 1, x.r2) ? 'Yes' : 'No')));
      // each get() step reports the formula's value
      const gets = steps.filter((st) => textOf(st.line).includes('return x >= MOD ? x - MOD : x;'));
      const expected = queries.flatMap((x) =>
        x.r1 - x.l1 === x.r2 - x.l2
          ? [refHash(s.slice(x.l1 - 1, x.r1)).toString(), refHash(s.slice(x.l2 - 1, x.r2)).toString()]
          : [],
      );
      expect(gets.map((st) => st.vars.got)).toEqual(expected);
    }
  });

  it('prefix hashes use the lesson modulus 2^61 - 1 and the base drawn from rng()', () => {
    const steps = rollingHash.trace(ok('3 1\nabc\n1 1 2 2'));
    const lastBuild = steps.filter((st) => textOf(st.line).includes('pw[i + 1] = mulmod(pw[i], base);')).pop();
    expect(lastBuild?.view.table?.rows[3][1]).toBe(refHash('abc').toString());
    expect(lastBuild?.view.table?.rows[3][2]).toBe((BASE ** BigInt(3) % MOD).toString());
    expect(rollingHash.code).toContain('(1ULL << 61) - 1');
    expect(rollingHash.code).toContain('ull base = rng() % (MOD - 1000) + 500;');
    expect(BASE).toBeGreaterThan(MOD / BigInt(2)); // large enough that the hashes wrap mod 2^61 - 1
    const first = steps.find((st) => textOf(st.line).includes('ull base = '));
    expect(first?.narration).toContain(`สมมติ rng() ได้ ${RNG} จึง base = rng() % (MOD - 1000) + 500 = ${BASE}`);
  });

  it('takes the value of rng() from the option and rejects a value above 2^64 - 1', () => {
    const base = (rng: string) => {
      const r = rollingHash.parse('1 1\na\n1 1 1 1', { rng });
      return 'value' in r ? r.value.rng : 'error';
    };
    expect(base('12345')).toBe('12345');
    expect(base('18446744073709551616')).toBe('error');
    expect(base('-1')).toBe('error');
    const small = rollingHash.trace({ rng: '12345', s: 'ab', queries: [{ l1: 1, r1: 1, l2: 2, r2: 2 }] });
    expect(small.some((st) => st.narration.includes('base = rng() % (MOD - 1000) + 500 = 12845'))).toBe(true);
  });

  it('lights the statement each step depicts', () => {
    const steps = rollingHash.trace(ok('11 3\nabracadabra\n1 4 8 11\n1 3 8 10\n2 2 4 4'));
    const has = (needle: string) => steps.filter((s) => textOf(s.line).includes(needle));
    expect(has('h[i + 1] = (mulmod(h[i], base) + (unsigned char)s[i]) % MOD;').length).toBe(11);
    expect(has('pw[i + 1] = mulmod(pw[i], base);').length).toBe(11);
    expect(has('cin >> l1 >> r1 >> l2 >> r2;').length).toBe(3);
    expect(has('ull x = h[l + len] + MOD - mulmod(h[l], pw[len]);').length).toBe(6);
    expect(has('return x >= MOD ? x - MOD : x;').length).toBe(6);
    expect(has('cout << (same ? "Yes" : "No")').length).toBe(3);
  });

  it('follows the lesson: Yes, Yes, No on abracadabra', () => {
    const steps = rollingHash.trace(ok('11 3\nabracadabra\n1 4 8 11\n1 3 8 10\n2 2 4 4'));
    const answers = steps.filter((s) => s.vars.answer !== undefined).map((s) => s.vars.answer);
    expect(answers).toEqual(['Yes', 'Yes', 'No']);
  });

  it('skips get() when the lengths differ (the && short-circuits)', () => {
    const steps = rollingHash.trace(ok('4 1\nabab\n1 2 1 3'));
    expect(steps.filter((s) => textOf(s.line).includes('ull x = h[l + len]')).length).toBe(0);
    expect(steps[steps.length - 1].vars.answer).toBe('No');
  });

  it('stays under MAX_STEPS at the limit', () => {
    const q = { l1: 1, r1: 12, l2: 1, r2: 12 };
    expect(rollingHash.trace({ rng: RNG, s: 'z'.repeat(12), queries: [q, q, q] }).length).toBeLessThan(VISUALIZER.MAX_STEPS);
  });
});
