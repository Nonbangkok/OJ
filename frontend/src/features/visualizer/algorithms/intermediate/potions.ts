import type { AlgorithmModule, ParseError, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { parseIntStrict, splitLines, tokens } from '../../parseUtil';
import PotionsRenderer, { type PotionsView } from '../../renderers/intermediate/PotionsRenderer';
import { arrayVar } from '../../varShapes';

export interface PotionsInput {
  a: number[];
}

const LIMITS = { n: { min: 1, max: 12 }, a: { min: -99, max: 99 } };

// Copied verbatim from CP-Author/lessons/intermediate/01-greedy/greedy.md ("ตัวอย่าง: ดื่มยาให้ได้มากขวดที่สุด").
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

int main() {
  ios::sync_with_stdio(false);
  cin.tie(nullptr);
  int n;
  cin >> n;
  priority_queue<long long, vector<long long>, greater<long long>> drunk;  // min-heap: top คือขวดที่ลบเลือดมากสุด
  long long hp = 0;
  for (int i = 0; i < n; i++) {
    long long a;
    cin >> a;
    drunk.push(a);                            // ดื่มไว้ก่อน
    hp += a;
    if (hp < 0) {                             // ผิดเงื่อนไข -> ย้อนไปไม่ดื่มขวดที่แย่ที่สุด
      hp -= drunk.top();
      drunk.pop();
    }
  }
  cout << drunk.size() << '\n';
}`;

const lineOf = lineFinder(code, 'potions');
const L = (() => {
  const loop = lineOf('for (int i = 0; i < n; i++) {');
  return {
    heap: lineOf('priority_queue<long long, vector<long long>, greater<long long>> drunk;'),
    hp: lineOf('long long hp = 0;'),
    loop,
    read: lineOf('cin >> a;', loop),
    push: lineOf('drunk.push(a);', loop),
    add: lineOf('hp += a;', loop),
    check: lineOf('if (hp < 0) {', loop),
    sub: lineOf('hp -= drunk.top();', loop),
    pop: lineOf('drunk.pop();', loop),
    out: lineOf('cout << drunk.size()'),
  };
})();

function parse(text: string) {
  const lines = splitLines(text);
  const errors: ParseError[] = [];
  if (lines.length === 0) return { ok: false as const, errors: [{ line: 0, message: `Line 1 must be n, an integer from ${LIMITS.n.min} to ${LIMITS.n.max}.` }] };
  const t0 = tokens(lines[0]);
  const n = t0.length === 1 ? parseIntStrict(t0[0], LIMITS.n) : null;
  if (n === null) return { ok: false as const, errors: [{ line: 1, message: `Line 1 must be n, an integer from ${LIMITS.n.min} to ${LIMITS.n.max}.` }] };
  const a: number[] = [];
  if (lines.length < 2) errors.push({ line: 2, message: `Line 2 must list the ${n} potion effects.` });
  else {
    const toks = tokens(lines[1]);
    const nums = toks.map((t) => parseIntStrict(t, LIMITS.a));
    const bad = nums.findIndex((v) => v === null);
    if (bad !== -1) errors.push({ line: 2, message: `"${toks[bad]}" is not an integer between ${LIMITS.a.min} and ${LIMITS.a.max}.` });
    else if (toks.length !== n) errors.push({ line: 2, message: `Expected ${n} values, found ${toks.length}.` });
    else a.push(...(nums as number[]));
  }
  if (lines.length > 2) errors.push({ line: 3, message: 'Only two lines are expected: n, then the values.' });
  return errors.length > 0 ? { ok: false as const, errors } : { ok: true as const, value: { a } };
}

function trace({ a }: PotionsInput): Step<PotionsView>[] {
  const n = a.length;
  const steps: Step<PotionsView>[] = [];
  const state: ('pending' | 'current' | 'drunk' | 'thrown')[] = a.map(() => 'pending');
  let heap: number[] = []; // indices of bottles in the heap
  let hp: number | null = null;
  let i: number | null = null;
  let cur: number | null = null;
  const sortedHeap = () => [...heap].sort((p, q) => a[p] - a[q] || p - q);
  const push = (line: number[], narration: string) =>
    steps.push({
      line,
      narration,
      vars: {
        n,
        ...(i !== null ? { i } : {}),
        ...(cur !== null ? { a: a[cur] } : {}),
        ...(hp !== null ? { hp } : {}),
        drunk: arrayVar(sortedHeap().map((k) => a[k])),
      },
      view: { bottles: a.map((v, k) => ({ a: v, state: state[k] })), hp, heap: sortedHeap().map((k) => a[k]) },
    });

  push([L.heap], 'drunk คือ min-heap ของขวดที่ดื่มไว้ top คือขวดที่ลบเลือดมากสุด ตอนนี้ว่าง');
  hp = 0;
  push([L.hp], 'hp = 0 เริ่มเลือด 0 และเลือดห้ามติดลบ');
  for (let k = 0; k < n; k++) {
    i = k;
    cur = k;
    state[k] = 'current';
    heap.push(k);
    push([L.loop, L.read, L.push], `ขวด ${k}: อ่าน a = ${a[k]} แล้ว drunk.push(a) ดื่มไว้ก่อน (ยังไม่รู้ว่าควรดื่มไหม)`);
    hp += a[k];
    push([L.add], `hp += a ได้ hp = ${hp}`);
    if (hp < 0) {
      push([L.check], `hp = ${hp} < 0 ผิดเงื่อนไข ต้องย้อนไปไม่ดื่มขวดที่แย่ที่สุด`);
      const worst = sortedHeap()[0];
      hp -= a[worst];
      push([L.sub], `hp -= drunk.top(): top = ${a[worst]} (ขวด ${worst}) เลือดกลับมาเป็น hp = ${hp}`);
      heap = heap.filter((x) => x !== worst);
      state[worst] = 'thrown';
      state[k] = state[k] === 'thrown' ? 'thrown' : 'drunk';
      push([L.pop], `drunk.pop() ทิ้งขวด ${worst} (ทำเหมือนไม่เคยดื่ม)`);
    } else {
      state[k] = 'drunk';
      push([L.check], `hp = ${hp} >= 0 ไม่ผิดเงื่อนไข ดื่มต่อได้`);
    }
    cur = null;
  }
  i = null;
  push([L.out], `ตอบ drunk.size() = ${heap.length} ขวด`);
  return steps;
}

const potions: AlgorithmModule<PotionsInput, PotionsView> = {
  code,
  inputFormat: 'Line 1: n, the number of potions (1 to 12). Line 2: the n effects a_i on blood, each between -99 and 99 (negative is poison).',
  options: [],
  examples: [
    { name: 'The lesson example (answer 5)', input: '6\n4 -4 1 -3 1 -3' },
    { name: 'Poison first', input: '5\n-5 3 -2 8 -9' },
    { name: 'All poison', input: '3\n-1 -2 -3' },
  ],
  parse,
  trace,
  Renderer: PotionsRenderer,
};

export default potions;
