import type { AlgorithmModule, ParseError, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { splitLines } from '../../parseUtil';
import { arrayVar, stackVar } from '../../varShapes';
import MonoRenderer, { withMonoReserve, type MonoView } from '../../renderers/strings/MonoRenderer';
import { extraLines, parseCount, parseValues } from './common';

export interface MonotonicStackInput {
  a: number[];
}

export const MAX_N = 16;
const MAX_ABS = 99;

// Copied verbatim from CP-Author/lessons/intermediate/08-monotonic/monotonic-stack-queue.md ("Template: next greater element").
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

int main() {
  ios::sync_with_stdio(false);
  cin.tie(nullptr);
  int n;
  cin >> n;
  vector<int> a(n);
  for (int &x : a) cin >> x;

  vector<int> nge(n, -1);  // ค่าของตัวแรกทางขวาที่มากกว่า, -1 = ไม่มี
  vector<int> st;          // เก็บ "ดัชนี" ของตัวที่ยังรอคำตอบ
  for (int i = 0; i < n; i++) {
    while (!st.empty() && a[st.back()] < a[i]) {
      nge[st.back()] = a[i];  // a[i] คือคำตอบของตัวบนยอด
      st.pop_back();
    }
    st.push_back(i);
  }
  // ตัวที่ยังค้างใน stack ไม่มีใครทางขวามากกว่า: คำตอบคือ -1 ตามค่าเริ่มต้น
  for (int i = 0; i < n; i++) cout << nge[i] << (i + 1 < n ? ' ' : '\n');
}`;

const at = lineFinder(code, 'monotonicStack');
const L = (() => {
  const loop = at('for (int i = 0; i < n; i++) {', at('vector<int> st;'));
  return {
    initNge: at('vector<int> nge(n, -1);'),
    initSt: at('vector<int> st;'),
    loop,
    whileLine: at('while (!st.empty() && a[st.back()] < a[i]) {'),
    answer: at('nge[st.back()] = a[i];'),
    pop: at('st.pop_back();'),
    push: at('st.push_back(i);'),
    print: at('cout << nge[i]'),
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

function trace({ a }: MonotonicStackInput): Step<MonoView>[] {
  const n = a.length;
  const nge: (number | null)[] = Array(n).fill(null);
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
    answers: { label: 'nge[i]', values: [...nge] },
    window: null,
    outputs: null,
  });
  const vars = () => ({
    i: i ?? '-',
    a: arrayVar(a, { highlight: i === null ? [] : [i] }),
    nge: arrayVar(nge.map((v) => (v === null ? -1 : v))),
    st: stackVar(st),
  });
  const push = (line: number[], narration: string, popped: number[] = []) => steps.push({ line, narration, vars: vars(), view: view(popped) });

  push([L.initNge, L.initSt], `ตั้ง nge ทุกช่องเป็น -1 (ยังไม่เจอตัวที่มากกว่า) และ st ว่าง st จะเก็บ "ดัชนี" ของตัวที่ยังรอคำตอบ`);
  for (i = 0; i < n; i++) {
    const cur = i;
    push([L.loop], `ตัวใหม่คือ a[${cur}] = ${a[cur]} ดูที่ยอด stack ก่อน${st.length === 0 ? ' (stack ว่างอยู่)' : ''}`);
    while (st.length > 0 && a[st[st.length - 1]] < a[cur]) {
      const top = st[st.length - 1];
      nge[top] = a[cur];
      st.pop();
      push(
        [L.whileLine, L.answer, L.pop],
        `a[${top}] = ${a[top]} < a[${cur}] = ${a[cur]} จึงได้คำตอบ nge[${top}] = ${a[cur]} แล้ว pop ดัชนี ${top} ออก`,
        [top],
      );
    }
    st.push(cur);
    const below = st.length >= 2 ? st[st.length - 2] : null;
    push(
      [L.whileLine, L.push],
      `${below === null ? 'stack ว่าง' : `ยอด stack คือ a[${below}] = ${a[below]} ไม่น้อยกว่า ${a[cur]}`} จึงหยุด แล้ว push ดัชนี ${cur} ลงไปรอคำตอบของตัวเอง`,
    );
  }
  i = null;
  push(
    [L.print],
    st.length === 0
      ? 'จบลูป stack ว่างหมด ทุกตัวมีคำตอบแล้ว แล้วพิมพ์ nge ออกมา'
      : `จบลูป ตัวที่ยังค้างใน stack (ดัชนี ${st.join(', ')}) ไม่มีใครทางขวามากกว่า คำตอบเลยเป็น -1 ตามค่าเริ่มต้น แล้วพิมพ์ nge ออกมา`,
  );
  return steps;
}

const monotonicStack: AlgorithmModule<MonotonicStackInput, MonoView> = {
  code,
  inputFormat: `Line 1: n (1 to ${MAX_N}). Line 2: n integers a[0..n-1], each between -${MAX_ABS} and ${MAX_ABS}.`,
  options: [],
  examples: [
    { name: 'The lesson example', input: '6\n4 2 1 3 5 3' },
    { name: 'Falling then a spike', input: '10\n9 7 5 3 1 2 4 6 8 10' },
    { name: 'Sorted, nothing pops until the end', input: '5\n5 4 3 2 1' },
    { name: 'Equal values do not pop', input: '8\n3 3 3 5 3 3 5 5' },
  ],
  parse,
  trace: (input) => withMonoReserve(trace(input)),
  Renderer: MonoRenderer,
};

export default monotonicStack;
