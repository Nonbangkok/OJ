import type { AlgorithmModule, ParseError, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { parseIntStrict, splitLines, tokens } from '../../parseUtil';
import BitsRenderer, { withBitsReserve, type BitsView } from '../../renderers/foundations-b/BitsRenderer';

export interface BinExpInput {
  a: bigint;
  b: number;
  m: number;
}

const MAX_A = 10n ** 18n;
const MAX_B = 1048575; // 2^20 - 1: at most 20 bits to draw and 20 rounds
/** floor(sqrt(2^63 - 1)): for m up to this, a * a with a < m still fits in long long, as the lesson's code needs. */
const MAX_M = 3_037_000_499;

// Copied verbatim from CP-Author/lessons/foundations/06-math-tools/binary-exponentiation.md (the "Template" block).
// The trace follows `power`, the iterative version the lesson says to use; the other three functions are shown
// because they are in the lesson's template.
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

// a^b mod m แบบ iterative: เดินบิตของ b จากขวาไปซ้าย, O(log b)
long long power(long long a, long long b, long long m) {
  long long result = 1 % m;  // 1 % m เพราะถ้า m = 1 คำตอบต้องเป็น 0
  a %= m;                     // ลด a ก่อน ไม่งั้น a * a อาจล้น
  while (b > 0) {
    if (b & 1) result = result * a % m;  // บิตนี้เป็น 1: คูณ a^(2^i) เข้าไป
    a = a * a % m;                       // เตรียม a^(2^(i+1))
    b >>= 1;
  }
  return result;
}

// แบบ recursive: ตามสูตร a^b = (a^(b/2))^2 และคูณ a เพิ่มถ้า b เป็นเลขคี่
long long powerRec(long long a, long long b, long long m) {
  if (b == 0) return 1 % m;
  long long half = powerRec(a, b / 2, m);
  long long result = half * half % m;
  if (b & 1) result = result * (a % m) % m;
  return result;
}

// (x * y) mod m เมื่อ m ใหญ่ถึงราว 10^18: คูณใน __int128 ก่อนค่อย mod
long long mulmod(long long x, long long y, long long m) {
  return (long long)((__int128)x * y % m);
}

// a^b mod m สำหรับ m ใหญ่: โครงเดิม แค่เปลี่ยนการคูณเป็น mulmod
long long powerBig(long long a, long long b, long long m) {
  long long result = 1 % m;
  a %= m;
  while (b > 0) {
    if (b & 1) result = mulmod(result, a, m);
    a = mulmod(a, a, m);
    b >>= 1;
  }
  return result;
}

int main() {
  long long a, b, m;
  cin >> a >> b >> m;
  cout << power(a, b, m) << '\n';
}`;

const at = lineFinder(code, 'binaryExponentiation');
const L = (() => {
  const fn = at('long long power(long long a, long long b, long long m) {');
  const main = at('int main() {');
  return {
    read: at('cin >> a >> b >> m;', main),
    call: at('cout << power(a, b, m)', main),
    head: fn,
    init: at('long long result = 1 % m;', fn),
    reduce: at('a %= m;', fn),
    loop: at('while (b > 0) {', fn),
    mul: at('if (b & 1) result = result * a % m;', fn),
    square: at('a = a * a % m;', fn),
    shift: at('b >>= 1;', fn),
    ret: at('return result;', fn),
  };
})();

const MAX_SAFE = BigInt(Number.MAX_SAFE_INTEGER);
const scalar = (v: bigint): number | string => (v <= MAX_SAFE ? Number(v) : v.toString());

const bitLength = (v: number): number => (v === 0 ? 0 : Math.floor(Math.log2(v)) + 1);
const bitsOf = (v: number, width: number): number[] => Array.from({ length: width }, (_, i) => (Math.floor(v / 2 ** i) % 2));

function trace(input: BinExpInput): Step<BitsView>[] {
  const { a: a0, b: b0, m } = input;
  const M = BigInt(m);
  const width = Math.max(1, bitLength(b0));
  const steps: Step<BitsView>[] = [];
  let a = a0;
  let b = b0;
  let result: bigint | null = null;
  let k = 0; // the round: a holds a0^(2^k) mod m at the top of round k
  const taken: number[] = [];

  const view = (changed: { result?: boolean; a?: boolean; b?: boolean }, highlight: number[] = []): BitsView => {
    const live = bitLength(b);
    return {
      width,
      rows: [
        {
          label: 'b',
          bits: bitsOf(b, width),
          value: String(b),
          highlight,
          dim: Array.from({ length: width }, (_, p) => p).filter((p) => p >= live),
        },
      ],
      captions: null,
      focus: null,
      boxes: [
        { label: 'result', value: result === null ? '-' : String(result), changed: changed.result },
        { label: 'a', value: String(a), changed: changed.a },
        { label: 'm', value: String(m) },
      ],
      note: result === null ? '' : `result = a^(${taken.length === 0 ? '0' : taken.map((i) => 2 ** i).join(' + ')}) mod m`,
    };
  };
  const vars = () => ({ a: scalar(a), b, m, result: result === null ? null : scalar(result) });
  const push = (line: number[], narration: string, v: BitsView) => steps.push({ line, narration, vars: vars(), view: v });

  push([L.call], `main เรียก power(a, b, m) ด้วย a = ${a}, b = ${b}, m = ${m} (b = ${b.toString(2)} ในฐานสอง)`, view({}));
  result = 1n % M;
  push([L.init], `result = 1 % m = ${result} (ใช้ 1 % m เผื่อกรณี m = 1)`, view({ result: true }));
  a %= M;
  push([L.reduce], `a %= m ได้ a = ${a} ลด a ก่อนเข้าลูป ไม่งั้น a * a อาจล้น`, view({ a: true }));

  while (b > 0) {
    push([L.loop], `b = ${b} (${b.toString(2)}) ยังมากกว่า 0 เข้ารอบที่ ${k + 1}: a ตอนนี้คือ a^(2^${k}) mod m = ${a}`, view({}));
    if (b % 2 === 1) {
      result = (result * a) % M;
      taken.push(k);
      push(
        [L.mul],
        `บิตขวาสุดของ b เป็น 1 จึงคูณ a^(2^${k}) เข้าไป result = result * a % m = ${result}`,
        view({ result: true }, [0]),
      );
    } else {
      push([L.mul], `บิตขวาสุดของ b เป็น 0 ไม่คูณอะไรเข้า result (ยังเป็น ${result})`, view({}, [0]));
    }
    a = (a * a) % M;
    push([L.square], `a = a * a % m = ${a} ตอนนี้ a คือ a^(2^${k + 1}) mod m เตรียมไว้สำหรับบิตถัดไป`, view({ a: true }));
    b = Math.floor(b / 2);
    k += 1;
    push([L.shift], `b >>= 1 ทิ้งบิตขวาสุด b เหลือ ${b}`, view({ b: true }));
  }
  push([L.loop], `b = 0 แล้ว เงื่อนไข b > 0 เป็นเท็จ ออกจากลูป`, view({}));
  push([L.ret], `return result = ${result}  คือ ${a0}^${b0} mod ${m}`, view({}));
  return steps;
}

function parse(text: string) {
  const lines = splitLines(text);
  const errors: ParseError[] = [];
  const t = lines.length > 0 ? tokens(lines[0]) : [];
  let a = 0n;
  let b = 0;
  let m = 1;
  if (t.length !== 3) {
    errors.push({ line: 1, message: 'Must hold three integers: a b m.' });
  } else {
    const bad = (name: string, why: string) => errors.push({ line: 1, message: `${name} ${why}` });
    if (/^\d+$/.test(t[0]) && BigInt(t[0]) <= MAX_A) a = BigInt(t[0]);
    else bad('a', 'must be an integer from 0 to 10^18.');
    const pb = parseIntStrict(t[1], { min: 0, max: MAX_B });
    if (pb === null) bad('b', `must be an integer from 0 to ${MAX_B} (at most 20 bits).`);
    else b = pb;
    const pm = parseIntStrict(t[2], { min: 1, max: MAX_M });
    if (pm === null) bad('m', 'must be an integer from 1 to 3037000499 (so a * a fits in long long).');
    else m = pm;
  }
  if (lines.length > 1) errors.push({ line: 2, message: 'Only one line is expected: a b m.' });
  if (errors.length > 0) return { ok: false as const, errors };
  return { ok: true as const, value: { a, b, m } as BinExpInput };
}

const binaryExponentiation: AlgorithmModule<BinExpInput, BitsView> = {
  code,
  inputFormat: 'One line: a b m. a is 0 to 10^18, b is 0 to 1048575 (at most 20 bits), m is 1 to 3037000499 (a * a must fit in long long). The program computes a^b mod m.',
  options: [],
  examples: [
    { name: '3^13 mod 7 (the lesson example)', input: '3 13 7' },
    { name: '2^1000 mod 10^9+7', input: '2 1000 1000000007' },
    { name: 'm = 1: every answer is 0', input: '5 20 1' },
    { name: 'A large exponent, 20 bits', input: '7 1000000 998244353' },
  ],
  parse,
  trace: (input) => withBitsReserve(trace(input)),
  Renderer: BitsRenderer,
};

export default binaryExponentiation;
