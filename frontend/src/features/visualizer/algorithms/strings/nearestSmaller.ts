import type { AlgorithmModule, ParseError, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { splitLines } from '../../parseUtil';
import { arrayVar, stackVar } from '../../varShapes';
import MonoRenderer, { withMonoReserve, type MonoView } from '../../renderers/strings/MonoRenderer';
import { extraLines, parseCount, parseValues } from './common';

export interface NearestSmallerInput {
  a: number[];
}

export const MAX_N = 12;
const MAX_ABS = 99;

// Copied verbatim from CP-Author/lessons/intermediate/08-monotonic/monotonic-stack-queue.md ("Template: ตัวที่เล็กกว่าที่ใกล้ที่สุดทั้งสองข้าง").
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

int main() {
  ios::sync_with_stdio(false);
  cin.tie(nullptr);
  int n;
  cin >> n;
  vector<long long> a(n);
  for (auto &x : a) cin >> x;

  vector<int> L(n), R(n), st;
  for (int i = 0; i < n; i++) {            // ซ้าย -> ขวา: ตัวก่อนหน้าที่น้อยกว่า
    while (!st.empty() && a[st.back()] >= a[i]) st.pop_back();
    L[i] = st.empty() ? -1 : st.back();
    st.push_back(i);
  }
  st.clear();
  for (int i = n - 1; i >= 0; i--) {       // ขวา -> ซ้าย: ตัวถัดไปที่น้อยกว่า
    while (!st.empty() && a[st.back()] >= a[i]) st.pop_back();
    R[i] = st.empty() ? n : st.back();
    st.push_back(i);
  }
  for (int i = 0; i < n; i++) cout << L[i] << (i + 1 < n ? ' ' : '\n');
  for (int i = 0; i < n; i++) cout << R[i] << (i + 1 < n ? ' ' : '\n');
}`;

const at = lineFinder(code, 'nearestSmaller');
const L = (() => {
  const clear = at('st.clear();');
  const pass1 = at('// ซ้าย -> ขวา');
  const pass2 = at('// ขวา -> ซ้าย');
  return {
    decl: at('vector<int> L(n), R(n), st;'),
    pass1,
    while1: at('while (!st.empty() && a[st.back()] >= a[i]) st.pop_back();', pass1),
    setL: at('L[i] = st.empty() ? -1 : st.back();'),
    push1: at('st.push_back(i);', pass1),
    clear,
    pass2,
    while2: at('while (!st.empty() && a[st.back()] >= a[i]) st.pop_back();', pass2),
    setR: at('R[i] = st.empty() ? n : st.back();'),
    push2: at('st.push_back(i);', pass2),
    printL: at('cout << L[i]'),
    printR: at('cout << R[i]'),
  };
})();

function parse(text: string) {
  const lines = splitLines(text);
  const errors: ParseError[] = [];
  const n = parseCount(lines, 1, 'n', 1, MAX_N, errors);
  const a = n === null ? null : parseValues(lines, 2, n, -MAX_ABS, MAX_ABS, errors);
  extraLines(lines, 2, errors);
  if (errors.length > 0 || n === null || a === null) return { ok: false as const, errors };
  return { ok: true as const, value: { a } };
}

function trace({ a }: NearestSmallerInput): Step<MonoView>[] {
  const n = a.length;
  const Lv: (number | null)[] = Array(n).fill(null);
  const Rv: (number | null)[] = Array(n).fill(null);
  const st: number[] = [];
  const steps: Step<MonoView>[] = [];
  let i: number | null = null;
  const view = (popped: number[] = []): MonoView => ({
    a,
    current: i,
    struct: [...st],
    structName: 'st',
    structKind: 'stack',
    popped,
    poppedLabel: 'pop',
    answers: { label: 'L[i]  (-1 = wall)', values: [...Lv] },
    moreAnswers: [{ label: `R[i]  (${n} = wall)`, values: [...Rv] }],
    window: null,
    outputs: null,
  });
  const vars = () => ({
    i: i ?? '-',
    a: arrayVar(a, { highlight: i === null ? [] : [i] }),
    L: arrayVar(Lv),
    R: arrayVar(Rv),
    st: stackVar(st),
  });
  const push = (line: number[], narration: string, popped: number[] = []) => steps.push({ line, narration, vars: vars(), view: view(popped) });

  push([L.decl], 'เตรียม L, R (ค่าที่ยังไม่คำนวณ) และ st ที่จะเก็บ "ดัชนี" ของตัวที่ค่าเพิ่มขึ้นจากล่างขึ้นบน');
  const pass = (dir: 1 | -1) => {
    const whileLine = dir === 1 ? L.while1 : L.while2;
    const loopLine = dir === 1 ? L.pass1 : L.pass2;
    const answer = dir === 1 ? Lv : Rv;
    const wall = dir === 1 ? -1 : n;
    const side = dir === 1 ? 'ซ้าย' : 'ขวา';
    for (i = dir === 1 ? 0 : n - 1; i >= 0 && i < n; i += dir) {
      const cur = i;
      push([loopLine], `ตัวใหม่คือ a[${cur}] = ${a[cur]} มองไปทาง${side}หาตัวที่น้อยกว่า ดูที่ยอด stack`);
      while (st.length > 0 && a[st[st.length - 1]] >= a[cur]) {
        const top = st.pop() as number;
        push([whileLine], `a[${top}] = ${a[top]} >= a[${cur}] = ${a[cur]} ไม่น้อยกว่า จึงใช้เป็นคำตอบไม่ได้ pop ดัชนี ${top} ออก`, [top]);
      }
      answer[cur] = st.length === 0 ? wall : st[st.length - 1];
      push(
        [dir === 1 ? L.setL : L.setR],
        st.length === 0
          ? `stack ว่าง ไม่มีตัวที่น้อยกว่าทาง${side} จึงเป็นกำแพง ${dir === 1 ? 'L' : 'R'}[${cur}] = ${wall}`
          : `ยอด stack คือดัชนี ${st[st.length - 1]} (a = ${a[st[st.length - 1]]} น้อยกว่า ${a[cur]}) จึง ${dir === 1 ? 'L' : 'R'}[${cur}] = ${st[st.length - 1]}`,
      );
      st.push(cur);
      push([dir === 1 ? L.push1 : L.push2], `push ดัชนี ${cur} ลง stack`);
    }
  };
  pass(1);
  i = null;
  st.length = 0;
  push([L.clear], 'เคลียร์ stack แล้วเดินกลับจากขวาไปซ้ายเพื่อหา R');
  pass(-1);
  i = null;
  push([L.printL, L.printR], `ได้ครบทั้ง L = ${Lv.join(' ')} และ R = ${Rv.join(' ')} แล้วพิมพ์ออกมา ช่วงระหว่าง L[i] กับ R[i] (ไม่รวมปลาย) ยาว R[i] - L[i] - 1`);
  return steps;
}

const nearestSmaller: AlgorithmModule<NearestSmallerInput, MonoView> = {
  code,
  inputFormat: `Line 1: n (1 to ${MAX_N}). Line 2: n integers a[0..n-1], each between -${MAX_ABS} and ${MAX_ABS}.`,
  options: [],
  examples: [
    { name: 'Mixed values', input: '8\n4 2 7 5 1 6 3 8' },
    { name: 'Equal values (strictly smaller only)', input: '7\n3 3 1 3 3 2 2' },
    { name: 'Increasing: L is always the left neighbour', input: '6\n1 2 3 4 5 6' },
    { name: 'Decreasing: R is always the right neighbour', input: '6\n6 5 4 3 2 1' },
  ],
  parse,
  trace: (input) => withMonoReserve(trace(input)),
  Renderer: MonoRenderer,
};

export default nearestSmaller;
