import type { AlgorithmModule, ParseResult, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { arrayVar, matrixVar } from '../../varShapes';
import { splitLines, tokens } from '../../parseUtil';
import MatrixPowerRenderer, { type MatrixPowerView, type MatrixRole } from '../../renderers/advanced/MatrixPowerRenderer';

export interface MatrixPowerInput {
  /** N as a decimal string (it goes up to 10^18, past a double's exact range). */
  n: string;
}

const N_MAX = 10n ** 18n;

// Copied verbatim from CP-Author/lessons/advanced/04-math/matrix-exponentiation.md ("Template").
// No changes: the lesson's own main reads N and prints F_N, with M = {{1, 1}, {1, 0}}.
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

const long long MOD = 1000000007LL;
using Matrix = vector<vector<long long>>;

// เมทริกซ์ศูนย์ขนาด k x k
Matrix zero(int k) { return Matrix(k, vector<long long>(k, 0)); }

// เมทริกซ์เอกลักษณ์ I (บทบาทเหมือนเลข 1)
Matrix unit(int k) {
  Matrix r = zero(k);
  for (int i = 0; i < k; i++) r[i][i] = 1;
  return r;
}

// C = A * B (mod MOD), O(k^3)
// ทุกช่องของ A, B < MOD ผลคูณหนึ่งคู่ ≈ 1.0e18 (< 9.2e18) บวกกับ c < MOD ก็ยังไม่ล้น long long
// จึง mod หลังบวกทุกครั้ง ห้ามรวมหลายผลคูณก่อนค่อย mod
Matrix multiply(const Matrix &a, const Matrix &b) {
  int k = a.size();
  Matrix c = zero(k);
  for (int i = 0; i < k; i++)
    for (int t = 0; t < k; t++) {
      if (a[i][t] == 0) continue;  // ข้ามศูนย์: เมทริกซ์จากโจทย์มักมีศูนย์เยอะ
      for (int j = 0; j < k; j++) c[i][j] = (c[i][j] + a[i][t] * b[t][j]) % MOD;
    }
  return c;
}

// A^e แบบ binary exponentiation, O(k^3 log e)
Matrix matPow(Matrix a, long long e) {
  Matrix result = unit(a.size());
  while (e > 0) {
    if (e & 1) result = multiply(result, a);
    a = multiply(a, a);
    e >>= 1;
  }
  return result;
}

// w = A * v (เมทริกซ์คูณเวกเตอร์หลัก), O(k^2)
vector<long long> mulVec(const Matrix &a, const vector<long long> &v) {
  int k = a.size();
  vector<long long> w(k, 0);
  for (int i = 0; i < k; i++)
    for (int j = 0; j < k; j++) w[i] = (w[i] + a[i][j] * v[j]) % MOD;
  return w;
}

int main() {
  long long n;
  cin >> n;
  Matrix m = {{1, 1},
              {1, 0}};
  // (F_{n+1}, F_n) = M^n * (F_1, F_0) = M^n * (1, 0)
  vector<long long> v = mulVec(matPow(m, n), {1, 0});
  cout << v[1] << '\n';  // F_n
}`;

const at = lineFinder(code, 'matrix exponentiation');
const L = (() => {
  const multiplyFn = at('Matrix multiply(const Matrix &a, const Matrix &b) {');
  const matPowFn = at('Matrix matPow(Matrix a, long long e) {');
  const mulVecFn = at('vector<long long> mulVec(const Matrix &a, const vector<long long> &v) {');
  const main = at('int main() {');
  return {
    accumulate: at('c[i][j] = (c[i][j] + a[i][t] * b[t][j]) % MOD;', multiplyFn),
    matPowFn,
    resultInit: at('Matrix result = unit(a.size());', matPowFn),
    loop: at('while (e > 0) {', matPowFn),
    ifBit: at('if (e & 1) result = multiply(result, a);', matPowFn),
    square: at('a = multiply(a, a);', matPowFn),
    shift: at('e >>= 1;', matPowFn),
    ret: at('return result;', matPowFn),
    vecAccumulate: at('w[i] = (w[i] + a[i][j] * v[j]) % MOD;', mulVecFn),
    declN: at('long long n;', main),
    readN: at('cin >> n;', main),
    declM: at('Matrix m = {{1, 1},', main),
    declM2: at('{1, 0}};', main),
    vecCall: at('vector<long long> v = mulVec(matPow(m, n), {1, 0});', main),
    print: at("cout << v[1] << '\\n';", main),
  };
})();

const MOD = 1000000007n;
type Mat = bigint[][];

const multiply = (a: Mat, b: Mat): Mat => {
  const k = a.length;
  const c: Mat = Array.from({ length: k }, () => Array<bigint>(k).fill(0n));
  for (let i = 0; i < k; i++) {
    for (let t = 0; t < k; t++) {
      for (let j = 0; j < k; j++) c[i][j] = (c[i][j] + a[i][t] * b[t][j]) % MOD;
    }
  }
  return c;
};
const toNumbers = (m: Mat): number[][] => m.map((row) => row.map(Number));

/** The first cell of a product spelled out: c[0][0] = a[0][0]*b[0][0] + a[0][1]*b[1][0] + ... = sum (mod MOD). */
function firstCell(a: Mat, b: Mat, c: Mat, an: string, bn: string): string {
  const terms = a[0].map((x, t) => `${x} * ${b[t][0]}`).join(' + ');
  return `ช่อง [0][0] ของผลคูณ = ${terms} (mod ${MOD}) = ${c[0][0]} (${an} คูณ ${bn})`;
}

function parse(text: string): ParseResult<MatrixPowerInput> {
  const lines = splitLines(text);
  if (lines.length === 0) return { ok: false, errors: [{ line: 1, message: 'Enter N, an integer from 0 to 10^18.' }] };
  if (lines.length > 1) return { ok: false, errors: [{ line: 2, message: 'Enter just one line: N.' }] };
  const t = tokens(lines[0]);
  if (t.length !== 1) return { ok: false, errors: [{ line: 1, message: 'The line must hold exactly one integer N.' }] };
  if (!/^\d+$/.test(t[0]) || BigInt(t[0]) > N_MAX) {
    return { ok: false, errors: [{ line: 1, message: 'N must be an integer from 0 to 10^18 (1000000000000000000).' }] };
  }
  return { ok: true, value: { n: BigInt(t[0]).toString() } };
}

function trace(input: MatrixPowerInput): Step<MatrixPowerView>[] {
  const n = BigInt(input.n);
  const bits = n.toString(2);
  const m: Mat = [[1n, 1n], [1n, 0n]];
  const steps: Step<MatrixPowerView>[] = [];

  let a: Mat = m.map((row) => [...row]);
  let result: Mat | null = null;
  let e = n;
  let shifted = 0;
  let vec: bigint[] | null = null;

  const push = (
    line: number[],
    narration: string,
    extra: Step<MatrixPowerView>['vars'],
    roles: { result?: MatrixRole; a?: MatrixRole; v?: MatrixRole } = {},
    named = 'a',
  ) => {
    const matrices: MatrixPowerView['matrices'] = [];
    if (result) matrices.push({ name: 'result', rows: toNumbers(result), role: roles.result ?? 'idle' });
    matrices.push({ name: named, rows: toNumbers(a), role: roles.a ?? 'idle' });
    if (vec) matrices.push({ name: 'v', rows: vec.map((x) => [Number(x)]), role: roles.v ?? 'idle' });
    steps.push({
      line,
      narration,
      vars: {
        ...extra,
        ...(result ? { result: matrixVar(toNumbers(result)) } : {}),
        [named]: matrixVar(toNumbers(a)),
        ...(vec ? { v: arrayVar(vec.map(Number)) } : {}),
        MOD: Number(MOD),
      },
      view: { mod: Number(MOD), bits, shifted, e: e.toString(), matrices },
    });
  };

  push(
    [L.declN, L.readN, L.declM, L.declM2],
    `อ่าน N = ${n} แล้วตั้ง M = {{1, 1}, {1, 0}} ที่เป็น "หนึ่งก้าว" ของ Fibonacci ต่อไปจะหา M^N ด้วย binary exponentiation (N เขียนฐานสองได้ ${bits})`,
    { n: input.n },
    {},
    'm',
  );
  result = [[1n, 0n], [0n, 1n]];
  push(
    [L.vecCall, L.matPowFn, L.resultInit],
    'เรียก matPow(m, n): a เป็นสำเนาของ M, e = N และ result เริ่มที่เมทริกซ์เอกลักษณ์ I (เลข 1 บนเส้นทแยง) เหมือนเลข 1 ตอนยกกำลังเลขธรรมดา',
    { e: e.toString() },
  );

  let round = 0;
  while (e > 0n) {
    round++;
    const bit = e & 1n;
    if (bit === 1n) {
      const before = result as Mat;
      const next = multiply(before, a);
      const formula = firstCell(before, a, next, 'result', 'a');
      result = next;
      push(
        [L.loop, L.ifBit, L.accumulate],
        `รอบ ${round}: e = ${e} บิตขวาสุด (e & 1) เป็น 1 จึงคูณ result = result * a ${formula}`,
        { e: e.toString(), 'e & 1': 1 },
        { result: 'written', a: 'read' },
      );
    } else {
      push(
        [L.loop, L.ifBit],
        `รอบ ${round}: e = ${e} บิตขวาสุด (e & 1) เป็น 0 จึงไม่คูณ result ปล่อยไว้เหมือนเดิม`,
        { e: e.toString(), 'e & 1': 0 },
      );
    }
    const squared = multiply(a, a);
    const formula = firstCell(a, a, squared, 'a', 'a');
    a = squared;
    push(
      [L.square, L.accumulate],
      `a = multiply(a, a): ยกกำลังสองของ a ${formula} ตอนนี้ a เป็น M^(2^${round}) (ทุกช่องอยู่ในช่วง 0 ถึง ${MOD - 1n} เพราะ mod ทุกครั้ง)`,
      { e: e.toString(), 'e & 1': Number(bit) },
      { a: 'written' },
    );
    e >>= 1n;
    shifted++;
    push(
      [L.shift],
      `e >>= 1: ทิ้งบิตขวาสุดไป 1 บิต e เหลือ ${e}${e > 0n ? ' ไปรอบถัดไป' : ' เป็น 0 แล้ว ออกจากลูป'}`,
      { e: e.toString() },
    );
  }

  push(
    [L.loop, L.ret],
    'e เป็น 0 แล้ว ออกจากลูป คืน result ซึ่งก็คือ M^N: ' + (n === 0n ? 'N = 0 ไม่เคยคูณเลย จึงยังเป็นเมทริกซ์เอกลักษณ์ I' : 'ช่องของมันคือ Fibonacci ตามที่บทบอก M^n = [[F(n+1), F(n)], [F(n), F(n-1)]]'),
    { e: '0' },
  );

  const r = result as Mat;
  vec = [r[0][0] % MOD, r[1][0] % MOD];
  push(
    [L.vecCall, L.vecAccumulate],
    `mulVec(M^N, {1, 0}) คูณเมทริกซ์กับเวกเตอร์ (1, 0) ได้ v = (F(N+1), F(N)) = (${vec[0]}, ${vec[1]}) mod ${MOD}`,
    { e: '0' },
    { v: 'written' },
  );
  push(
    [L.print],
    `พิมพ์ v[1] = F(${n}) mod ${MOD} = ${vec[1]}`,
    { e: '0', answer: Number(vec[1]) },
  );
  // View only: what the whole trace needs on screen, so the renderer keeps one size from step to step.
  const most = steps.reduce((best, s) => (s.view.matrices.length > best.view.matrices.length ? s : best), steps[0]);
  const reserve = {
    digits: Math.max(1, ...steps.flatMap((s) => s.view.matrices.flatMap((m) => m.rows.flat().map((x) => String(x).length)))),
    cols: most.view.matrices.map((m) => m.rows[0].length),
    rows: Math.max(...most.view.matrices.map((m) => m.rows.length)),
  };
  for (const s of steps) s.view.reserve = reserve;
  return steps;
}

const matrixPower: AlgorithmModule<MatrixPowerInput, MatrixPowerView> = {
  code,
  inputFormat: 'One integer N from 0 to 10^18: the Fibonacci index. The lesson code prints F_N mod 1000000007 using the 2x2 matrix M = {{1, 1}, {1, 0}}.',
  options: [],
  examples: [
    { name: 'N = 10 (the lesson hand trace, F_10 = 55)', input: '10' },
    { name: 'N = 1000000000000000000 (60 bits, 209783453)', input: '1000000000000000000' },
    { name: 'N = 0 (the loop never runs)', input: '0' },
  ],
  parse,
  trace,
  Renderer: MatrixPowerRenderer,
};

export default matrixPower;
