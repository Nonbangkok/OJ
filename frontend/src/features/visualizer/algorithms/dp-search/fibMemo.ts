import type { AlgorithmModule, ParseError, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { byLine, lineCountError, parseIntStrict, splitLines, tokens } from '../../parseUtil';
import { arrayVar, stackVar } from '../../varShapes';
import CallTreeRenderer, { type CallNode, type CallState, type CallTreeView, type StripCell } from '../../renderers/dp-search/CallTreeRenderer';

export interface FibMemoInput {
  n: number;
}

/** A drawing limit, not the lesson's: the call tree has about 2n - 1 nodes. */
const LIMITS = { n: { min: 0, max: 10 } };

// Copied verbatim from CP-Author/lessons/intermediate/04-dynamic-programming/dp-basics.md ("สองวิธีจด: memoisation กับ tabulation", the first block).
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

vector<long long> memo;   // -1 = ยังไม่เคยคิด

long long fib(int n) {
  if (n <= 1) return n;
  if (memo[n] != -1) return memo[n];          // เคยคิดแล้ว หยิบมาใช้เลย
  return memo[n] = fib(n - 1) + fib(n - 2);   // คิดครั้งแรก แล้วจดไว้
}

int main() {
  int n;
  cin >> n;               // n <= 92 (fib(93) ล้น long long แล้ว)
  memo.assign(n + 1, -1);
  cout << fib(n) << '\n';
}`;

const at = lineFinder(code, 'fibMemo');

const L = (() => {
  const fib = at('long long fib(int n) {');
  return {
    assign: at('memo.assign(n + 1, -1);'),
    read: at('cin >> n;'),
    base: at('if (n <= 1) return n;', fib),
    memoHit: at('if (memo[n] != -1) return memo[n];', fib),
    recurse: at('return memo[n] = fib(n - 1) + fib(n - 2);', fib),
    out: at('cout << fib(n)'),
  };
})();

function parse(text: string) {
  const lines = splitLines(text);
  if (lines.length === 0) return { ok: false as const, errors: [{ line: 0, message: 'Enter n on one line.' }] };
  const errors: ParseError[] = [];
  const t = tokens(lines[0]);
  const n = t.length === 1 ? parseIntStrict(t[0], LIMITS.n) : null;
  if (t.length !== 1) errors.push({ line: 1, message: 'The first line must be one integer n.' });
  else if (n === null) errors.push({ line: 1, message: `n must be an integer between ${LIMITS.n.min} and ${LIMITS.n.max}.` });
  const extra = lineCountError(1, lines.length, '', 1);
  if (extra) errors.push({ line: extra.line, message: `Expected 1 line, found ${lines.length}.` });
  if (errors.length > 0 || n === null) return { ok: false as const, errors: byLine(errors) };
  return { ok: true as const, value: { n } };
}

function trace(input: FibMemoInput): Step<CallTreeView>[] {
  const { n } = input;
  const memo: number[] = Array<number>(n + 1).fill(-1);
  const nodes: { parent: number | null; label: string }[] = [];
  const rest: CallState[] = [];
  const value: (string | null)[] = [];
  const stack: string[] = [];
  const raw: { line: number[]; narration: string; vars: Step<CallTreeView>['vars']; current: number | null; memo: number[]; cursor: number | null; states: CallState[]; values: (string | null)[] }[] = [];

  const emit = (line: number[], narration: string, current: number | null, cursor: number | null, vars: Record<string, number | string>) => {
    raw.push({
      line,
      narration,
      current,
      cursor,
      memo: [...memo],
      states: rest.map((s, i) => (i === current ? 'current' : s)),
      values: [...value],
      vars: {
        ...vars,
        memo: arrayVar(memo, cursor === null ? {} : { highlight: [cursor] }),
        stack: stackVar(stack),
      },
    });
  };

  const fib = (k: number, parent: number | null, callSite: number[]): number => {
    const id = nodes.length;
    nodes.push({ parent, label: `fib(${k})` });
    rest.push('open');
    value.push(null);
    stack.push(`fib(${k})`);
    let result: number;
    if (k <= 1) {
      result = k;
      rest[id] = 'done';
      value[id] = `= ${k}`;
      emit([...callSite, L.base], `เรียก fib(${k}) เจอ n <= 1 ซึ่งเป็น base case คืนค่า ${k} ทันที ไม่ต้องดู memo`, id, null, { n: k });
    } else if (memo[k] !== -1) {
      result = memo[k];
      rest[id] = 'hit';
      value[id] = `memo ${result}`;
      emit([...callSite, L.base, L.memoHit], `เรียก fib(${k}): memo[${k}] = ${result} ไม่ใช่ -1 แปลว่าเคยคิดแล้ว หยิบมาใช้เลย กิ่งนี้ถูกตัดทิ้ง ไม่ต้องแตกต้นไม้ต่อ`, id, k, { n: k });
    } else {
      emit([...callSite, L.base, L.memoHit, L.recurse], `เรียก fib(${k}): memo[${k}] ยังเป็น -1 (ยังไม่เคยคิด) จึงต้องเรียก fib(${k - 1}) แล้วตามด้วย fib(${k - 2})`, id, k, { n: k });
      const a = fib(k - 1, id, []);
      const b = fib(k - 2, id, []);
      result = a + b;
      memo[k] = result;
      rest[id] = 'done';
      value[id] = `= ${result}`;
      emit([L.recurse], `fib(${k - 1}) = ${a} กับ fib(${k - 2}) = ${b} ได้ ${result} แล้วจดลง memo[${k}] ก่อนคืนค่า`, id, k, { n: k, [`fib(${k - 1})`]: a, [`fib(${k - 2})`]: b });
    }
    stack.pop();
    return result;
  };

  // The first step is main(): read n, size the memo. The recursion's first call comes with `cout << fib(n)`.
  const answer = (() => {
    raw.push({
      line: [L.read, L.assign],
      narration: `อ่าน n = ${n} แล้ว memo.assign(n + 1, -1) ได้ memo ยาว ${n + 1} ช่อง ทุกช่องเป็น -1 (สมุดจดยังว่างเปล่า)`,
      current: null,
      cursor: null,
      memo: [...memo],
      states: [],
      values: [],
      vars: { n, memo: arrayVar(memo), stack: stackVar([]) },
    });
    return fib(n, null, [L.out]);
  })();

  const total = nodes.length;
  const nodeList = (states: CallState[], values: (string | null)[]): CallNode[] =>
    nodes.map((x, id) => ({ id, parent: x.parent, label: x.label, value: values[id] ?? null, state: states[id] ?? 'hidden' }));

  const steps: Step<CallTreeView>[] = raw.map((r) => ({
    line: r.line,
    narration: r.narration,
    vars: r.vars,
    view: {
      nodes: nodeList(r.states, r.values),
      strip: {
        label: 'memo (ว่าง = -1)',
        cells: r.memo.map<StripCell>((v, i) => ({ index: String(i), text: v === -1 ? '' : String(v), state: i === r.cursor ? 'current' : v === -1 ? 'empty' : 'filled' })),
        dividerBefore: null,
      },
      note: null,
    },
  }));

  const hits = nodes.length > 0 ? raw[raw.length - 1].states.filter((s) => s === 'hit').length : 0;
  const finalStates = rest.map((s) => s);
  steps.push({
    line: [L.out],
    narration: `fib(${n}) = ${answer} เรียกทั้งหมด ${total} ครั้ง เป็น memo hit ${hits} ครั้ง จำนวนการเรียกโตแบบเส้นตรง ไม่ใช่ exponential เหมือนไม่มี memo`,
    vars: { n, answer, memo: arrayVar(memo), stack: stackVar([]) },
    view: {
      nodes: nodeList(finalStates, value),
      strip: {
        label: 'memo (ว่าง = -1)',
        cells: memo.map<StripCell>((v, i) => ({ index: String(i), text: v === -1 ? '' : String(v), state: v === -1 ? 'empty' : 'filled' })),
        dividerBefore: null,
      },
      note: null,
    },
  });
  return steps;
}

const fibMemo: AlgorithmModule<FibMemoInput, CallTreeView> = {
  code,
  inputFormat: 'One integer n (0 to 10 here so the call tree stays readable; the lesson allows up to 92), exactly as the lesson reads it.',
  options: [],
  examples: [
    { name: 'fib(6) (3 memo hits)', input: '6' },
    { name: 'fib(9)', input: '9' },
    { name: 'fib(2) (the smallest tree with a call)', input: '2' },
  ],
  parse,
  trace,
  Renderer: CallTreeRenderer,
};

export default fibMemo;
