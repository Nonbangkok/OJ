import type { AlgorithmModule, ParseError, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { parseIntStrict, splitLines, tokens } from '../../parseUtil';
import BacktrackRenderer, { type BacktrackView, type CandidateState } from '../../renderers/intermediate/BacktrackRenderer';
import { arrayVar } from '../../varShapes';

export interface PrimeRingInput {
  n: number;
}

const LIMITS = { min: 2, max: 8 };

// Copied verbatim from CP-Author/lessons/intermediate/03-search/state-space-search.md
// ("Template: backtracking ที่ตรวจตอนวาง", the prime ring).
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

int n;
int ring[20];
bool used[20];
long long ways = 0;

bool isPrime(int x) {
  if (x < 2) return false;
  for (int d = 2; d * d <= x; d++)
    if (x % d == 0) return false;
  return true;
}

void place(int pos) {                 // ring[0..pos-1] วางไว้แล้ว และทุกคู่ติดกันผ่านเงื่อนไข
  if (pos == n) {
    if (isPrime(ring[n - 1] + ring[0])) ways++;   // คู่สุดท้ายที่วนกลับมาหาตัวแรก
    return;
  }
  for (int v = 2; v <= n; v++) {
    if (used[v]) continue;
    if (!isPrime(ring[pos - 1] + v)) continue;    // pruning: ตัดทิ้งตั้งแต่ตอนวาง
    used[v] = true;
    ring[pos] = v;
    place(pos + 1);
    used[v] = false;                              // undo ก่อนลองค่าถัดไป
  }
}

int main() {
  cin >> n;
  ring[0] = 1;            // หมุนวงให้เลข 1 อยู่ตำแหน่งแรกเสมอ จะได้ไม่นับวงเดิมซ้ำ
  used[1] = true;
  place(1);
  cout << ways << '\n';
}`;

const lineOf = lineFinder(code, 'primeRing');
const L = (() => {
  const fn = lineOf('void place(int pos)');
  const full = lineOf('if (pos == n) {', fn);
  const loop = lineOf('for (int v = 2; v <= n; v++) {', fn);
  const main = lineOf('int main()');
  return {
    fn,
    full,
    close: lineOf('if (isPrime(ring[n - 1] + ring[0])) ways++;', full),
    loop,
    usedCheck: lineOf('if (used[v]) continue;', loop),
    prune: lineOf('if (!isPrime(ring[pos - 1] + v)) continue;', loop),
    mark: lineOf('used[v] = true;', loop),
    put: lineOf('ring[pos] = v;', loop),
    rec: lineOf('place(pos + 1);', loop),
    undo: lineOf('used[v] = false;', loop),
    ret: lineOf('return;', full),
    fnEnd: lineOf('used[v] = false;', loop) + 2,
    init0: lineOf('ring[0] = 1;', main),
    init1: lineOf('used[1] = true;', main),
    callMain: lineOf('place(1);', main),
    out: lineOf("cout << ways", main),
  };
})();

if (code.split('\n')[L.fnEnd - 1] !== '}') throw new Error('primeRing code: expected the closing brace of place()');

const isPrime = (x: number): boolean => {
  if (x < 2) return false;
  for (let d = 2; d * d <= x; d++) if (x % d === 0) return false;
  return true;
};

function parse(text: string) {
  const lines = splitLines(text);
  const errors: ParseError[] = [];
  if (lines.length === 0) {
    return { ok: false as const, errors: [{ line: 0, message: `Enter n on the first line, an integer from ${LIMITS.min} to ${LIMITS.max}.` }] };
  }
  const t = tokens(lines[0]);
  const n = t.length === 1 ? parseIntStrict(t[0], LIMITS) : null;
  if (n === null) errors.push({ line: 1, message: `Must be a single integer n from ${LIMITS.min} to ${LIMITS.max}.` });
  if (lines.length > 1) errors.push({ line: 2, message: 'Only one line is expected: n.' });
  return errors.length > 0 || n === null ? { ok: false as const, errors } : { ok: true as const, value: { n } };
}

function trace({ n }: PrimeRingInput): Step<BacktrackView>[] {
  const ring: number[] = Array(20).fill(0);
  const used: boolean[] = Array(20).fill(false);
  let ways = 0;
  const steps: Step<BacktrackView>[] = [];
  const cols: CandidateState[][] = Array.from({ length: n - 1 }, () => Array<CandidateState>(n - 1).fill('idle'));
  let placed = 0;
  let trying: BacktrackView['trying'] = null;
  let closing: BacktrackView['closing'] = null;
  let pos: number | null = null;
  let v: number | null = null;

  const push = (line: number[], narration: string) => {
    steps.push({
      line,
      narration,
      vars: {
        n,
        ...(pos !== null ? { pos } : {}),
        ...(v !== null ? { v } : {}),
        ring: arrayVar(ring.slice(0, n), { highlight: placed > 0 ? [placed - 1] : [] }),
        used: arrayVar(used.slice(0, n + 1)),
        ways,
      },
      view: {
        n,
        ring: ring.slice(0, n).map((x, i) => (i < placed ? x : null)),
        trying: trying ? { ...trying } : null,
        closing: closing ? { ...closing } : null,
        cols: cols.map((col) => [...col]),
        ways,
      },
    });
  };

  const place = (p: number, callLine: number) => {
    pos = p;
    v = null;
    trying = null;
    closing = null;
    placed = p;
    if (p < n) cols[p - 1].fill('idle');
    push([callLine, L.fn], `เรียก place(${p}) ring[0..${p - 1}] วางไว้แล้ว: ${ring.slice(0, p).join(' ')}`);
    if (p === n) {
      push([L.full], `วางครบ pos == n = ${n} ทุกตัวอยู่ในวงแล้ว เหลือเช็กคู่สุดท้ายที่วนกลับมาหาตัวแรก`);
      const sum = ring[n - 1] + ring[0];
      closing = { sum, prime: isPrime(sum) };
      if (closing.prime) ways++;
      push(
        [L.close],
        closing.prime
          ? `ปิดวง: ring[${n - 1}] + ring[0] = ${ring[n - 1]} + ${ring[0]} = ${sum} เป็นจำนวนเฉพาะ ได้วงใหม่ ways = ${ways} (${ring.slice(0, n).join(' ')})`
          : `ปิดวง: ring[${n - 1}] + ring[0] = ${ring[n - 1]} + ${ring[0]} = ${sum} ไม่ใช่จำนวนเฉพาะ วงนี้ใช้ไม่ได้ ways ยังเป็น ${ways}`,
      );
      closing = null;
      push([L.ret], `คืนค่า place(${p}) ${p === 1 ? 'กลับไปที่ main' : `กลับไปที่ place(${p - 1}) ที่เรียกมา`}`);
      return;
    }
    push([L.full], `pos = ${p} ยังไม่เท่า n = ${n} ต้องหาตัวที่จะวางต่อใน ring[${p}]`);
    for (let cand = 2; cand <= n; cand++) {
      v = cand;
      pos = p;
      if (used[cand]) {
        cols[p - 1][cand - 2] = 'used';
        push([L.loop, L.usedCheck], `ข้าม v = ${cand}: used[${cand}] เป็นจริง ตัวนี้อยู่ในวงแล้ว`);
        continue;
      }
      const sum = ring[p - 1] + cand;
      const prime = isPrime(sum);
      trying = { pos: p, v: cand, sum, prime };
      cols[p - 1][cand - 2] = 'trying';
      push([L.loop, L.prune], `ทดสอบ v = ${cand}: ring[${p - 1}] + v = ${ring[p - 1]} + ${cand} = ${sum} ${prime ? 'เป็นจำนวนเฉพาะ' : 'ไม่ใช่จำนวนเฉพาะ'}`);
      if (!prime) {
        cols[p - 1][cand - 2] = 'pruned';
        push([L.loop, L.prune], `ตัดกิ่ง v = ${cand}: ring[${p - 1}] + v = ${ring[p - 1]} + ${cand} = ${sum} ไม่ใช่จำนวนเฉพาะ ทุกวงที่ต่อจากตรงนี้ใช้ไม่ได้อยู่แล้ว (pruning)`);
        trying = null;
        continue;
      }
      used[cand] = true;
      ring[p] = cand;
      placed = p + 1;
      cols[p - 1][cand - 2] = 'chosen';
      trying = null;
      push([L.mark, L.put], `วาง ${cand} ที่ ring[${p}]: ${ring[p - 1]} + ${cand} = ${sum} เป็นจำนวนเฉพาะ mark used[${cand}] แล้วเขียนลง ring`);
      place(p + 1, L.rec);
      pos = p;
      v = cand;
      placed = p;
      used[cand] = false;
      cols[p - 1][cand - 2] = 'done';
      push([L.undo], `undo used[${cand}] = false ถอน ${cand} ออกจากวง แล้วลอง v ถัดไปที่ ring[${p}]`);
    }
    v = null;
    cols[p - 1].fill('idle');
    push([L.fnEnd], `คืนค่า place(${p}) ลองครบทุก v แล้ว ล้างตัวเลือกของตำแหน่ง ${p} ${p === 1 ? 'กลับไปที่ main' : `กลับไปที่ place(${p - 1}) ที่เรียกมา`}`);
  };

  ring[0] = 1;
  used[1] = true;
  placed = 1;
  push([L.init0, L.init1], 'ตั้ง ring[0] = 1 และ used[1] = true หมุนวงให้เลข 1 อยู่ตำแหน่งแรกเสมอ จะได้ไม่นับวงเดิมซ้ำ');
  place(1, L.callMain);
  pos = null;
  v = null;
  placed = 1;
  push([L.out], `ไล่ครบทุกกิ่งแล้ว ตอบ ways = ${ways}${ways === 0 ? ' (ไม่มีวงที่ใช้ได้เลย)' : ''}`);
  return steps;
}

const primeRing: AlgorithmModule<PrimeRingInput, BacktrackView> = {
  code,
  inputFormat: 'One line: n, the size of the ring (2 to 8). Ring positions 1..n-1 hold the values 2..n; 1 stays first.',
  options: [],
  examples: [
    { name: 'n = 4 (two rings)', input: '4' },
    { name: 'n = 6 (the lesson walk-through)', input: '6' },
    { name: 'n = 8 (four rings)', input: '8' },
    { name: 'n = 5 (no ring, all pruned)', input: '5' },
  ],
  parse,
  trace,
  Renderer: BacktrackRenderer,
};

export default primeRing;
