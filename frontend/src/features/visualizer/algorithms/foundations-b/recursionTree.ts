import type { AlgorithmModule, Options, ParseError, Step, VarValue } from '../../types';
import { lineFinder } from '../../codeLines';
import { byLine, parseIntStrict, splitLines, tokens } from '../../parseUtil';
import { arrayVar, stackVar } from '../../varShapes';
import RecursionTreeRenderer, { VALUE_CHARS, type RecNode, type RecursionView } from '../../renderers/foundations-b/RecursionTreeRenderer';

export type RecursionFn = 'factorial' | 'subsets' | 'hanoi';
export interface RecursionInput {
  fn: RecursionFn;
  n: number;
  /** The items for `subsets` (length n); empty for the other two. */
  a: number[];
}

const MAX_FACTORIAL = 8;
const MAX_SUBSETS = 4;
const MAX_HANOI = 4;
const MAX_ABS = 99;

// Copied from CP-Author/lessons/foundations/03-recursion/recursion.md: `factorial`, `subsets` (with its
// globals) and `hanoi`, each exactly as the lesson shows them. Only the `main`s are left out (the lesson's
// two read n and the array and call subsets(0) / hanoi(n, 1, 3, 2)); the visualizer makes that call for you.
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

long long factorial(int n) {
  if (n == 0) return 1;            // base case
  return n * factorial(n - 1);     // recursive step: งานเดิม แต่ n เล็กลง
}

int n;
vector<int> a;
vector<int> chosen;  // ของที่เลือกไว้แล้วตามทางที่เดินมา

// ตัดสินใจของชิ้นที่ i, i + 1, ..., n - 1
void subsets(int i) {
  if (i == n) {  // base case: ตัดสินใจครบทุกชิ้นแล้ว = ได้ subset หนึ่งชุด
    cout << "{";
    for (size_t j = 0; j < chosen.size(); j++)
      cout << (j ? " " : "") << chosen[j];
    cout << "}\n";
    return;
  }
  chosen.push_back(a[i]);  // ทางที่ 1: เอาชิ้นที่ i
  subsets(i + 1);
  chosen.pop_back();       // ย้อนกลับ (undo) ก่อนไปลองทางที่ 2
  subsets(i + 1);          // ทางที่ 2: ไม่เอาชิ้นที่ i
}

// ย้ายจาน 1..n จากเสา from ไปเสา to โดยมีเสา via ไว้พัก
void hanoi(int n, int from, int to, int via) {
  if (n == 0) return;          // base case: ไม่มีจานให้ย้าย
  hanoi(n - 1, from, via, to); // ยกจานเล็ก n - 1 ใบไปพักที่ via
  cout << "disk " << n << ": " << from << " -> " << to << '\n';
  hanoi(n - 1, via, to, from); // ยกจานเล็กทั้งกองจาก via มาทับบน to
}

// main() ถูกตัดออก: ตัว visualizer เป็นคนเรียก factorial(n) / subsets(0) / hanoi(n, 1, 3, 2) ให้`;

const at = lineFinder(code, 'recursion');
const L = (() => {
  const fact = at('long long factorial(int n) {');
  const sub = at('void subsets(int i) {');
  const han = at('void hanoi(int n, int from, int to, int via) {');
  const push = at('chosen.push_back(a[i]);', sub);
  return {
    fact: { head: fact, base: at('if (n == 0) return 1;', fact), step: at('return n * factorial(n - 1);', fact) },
    sub: {
      head: sub,
      base: at('if (i == n) {', sub),
      print: at('cout << "}\\n";', sub),
      ret: at('return;', sub),
      push,
      call1: at('subsets(i + 1);', push),
      pop: at('chosen.pop_back();', push),
      call2: at('ทางที่ 2', push),
    },
    han: {
      head: han,
      base: at('if (n == 0) return;', han),
      call1: at('hanoi(n - 1, from, via, to);', han),
      print: at('cout << "disk "', han),
      call2: at('hanoi(n - 1, via, to, from);', han),
    },
  };
})();

interface MNode extends Omit<RecNode, 'x' | 'state'> {
  done: boolean;
  /** The frame's own variables, for the Variables panel. */
  frame: Record<string, number>;
}
interface Raw {
  line: number[];
  narration: string;
  vars: Record<string, VarValue>;
  nodes: (MNode & { state: RecNode['state'] })[];
}

/** Leaf-slot columns: a leaf takes the next slot, a parent sits midway between its first and last child. */
export function layoutTree(nodes: ReadonlyArray<{ id: number; parent: number | null }>): { x: number[]; cols: number } {
  const kids: number[][] = nodes.map(() => []);
  nodes.forEach((n) => { if (n.parent !== null) kids[n.parent].push(n.id); });
  const x: number[] = nodes.map(() => 0);
  let next = 0;
  // Explicit stack (post-order), so a deep chain cannot overflow the real call stack.
  const todo: Array<[number, boolean]> = nodes.length > 0 ? [[0, false]] : [];
  while (todo.length > 0) {
    const [id, visited] = todo.pop() as [number, boolean];
    if (!visited) {
      todo.push([id, true]);
      for (let k = kids[id].length - 1; k >= 0; k--) todo.push([kids[id][k], false]);
    } else if (kids[id].length === 0) {
      x[id] = next++;
    } else {
      x[id] = (x[kids[id][0]] + x[kids[id][kids[id].length - 1]]) / 2;
    }
  }
  return { x, cols: Math.max(1, next) };
}

const setText = (items: number[]) => `{${items.join(' ')}}`;
/** What the box shows for a set: the set itself when it fits, otherwise `{…k}` (k items); the full set stays in `full` and the narration. */
const setBox = (items: number[]): { value: string; full: string } => {
  const full = setText(items);
  return { full, value: full.length <= VALUE_CHARS ? full : `{…${items.length}}` };
};

function trace(input: RecursionInput): Step<RecursionView>[] {
  const { fn, n: N, a: A } = input;
  const nodes: MNode[] = [];
  const stack: number[] = [];
  const raws: Raw[] = [];
  const chosen: number[] = [];

  const stackLabels = () => stack.map((id) => nodes[id].label);
  const frameVars = (): Record<string, VarValue> => {
    const top = stack.length > 0 ? nodes[stack[stack.length - 1]].frame : null;
    const vars: Record<string, VarValue> = { 'call stack': stackVar(stackLabels()) };
    if (fn === 'factorial') vars.n = top ? top.n : null;
    else if (fn === 'subsets') {
      vars.i = top ? top.i : null;
      vars.n = N;
      vars.chosen = arrayVar(chosen);
    } else {
      vars.n = top ? top.n : null;
      vars.from = top ? top.from : null;
      vars.to = top ? top.to : null;
      vars.via = top ? top.via : null;
    }
    return vars;
  };
  const emit = (line: number[], narration: string) => {
    const top = stack.length > 0 ? stack[stack.length - 1] : -1;
    raws.push({
      line,
      narration,
      vars: frameVars(),
      nodes: nodes.map((m) => ({ ...m, frame: { ...m.frame }, state: m.done ? 'returned' : m.id === top ? 'active' : 'waiting' })),
    });
  };
  const call = (label: string, frame: Record<string, number>, edge: string | null, line: number[], narration: string): number => {
    const id = nodes.length;
    nodes.push({ id, parent: stack.length > 0 ? stack[stack.length - 1] : null, label, value: null, edge, depth: stack.length, done: false, frame });
    stack.push(id);
    emit(line, narration);
    return id;
  };
  const ret = (id: number, value: string | null, line: number[], narration: string) => {
    nodes[id].done = true;
    if (value !== null) nodes[id].value = value;
    stack.pop();
    emit(line, narration);
  };

  const factorial = (n: number, site: number | null): number => {
    const id = call(`f(${n})`, { n }, null, site === null ? [L.fact.head] : [site, L.fact.head], site === null ? `เรียก factorial(${n})` : `เรียก factorial(${n}) ซ้อนเข้าไปอีกชั้น`);
    if (n === 0) {
      ret(id, '1', [L.fact.base], 'n == 0 ถึง base case แล้ว return 1 ไม่ต้องเรียกตัวเองอีก');
      return 1;
    }
    const sub = factorial(n - 1, L.fact.step);
    const r = n * sub;
    ret(id, String(r), [L.fact.step], `factorial(${n - 1}) ตอบ ${sub} กลับมาแล้ว return ${n} * ${sub} = ${r}`);
    return r;
  };

  const subsets = (i: number, edge: string | null, site: number | null): void => {
    const id = call(
      `i=${i}`,
      { i },
      edge,
      site === null ? [L.sub.head] : [site, L.sub.head],
      `เรียก subsets(${i}) ตอนนี้ chosen = ${setText(chosen)}`,
    );
    Object.assign(nodes[id], setBox(chosen));
    if (i === N) {
      ret(id, nodes[id].value, [L.sub.base, L.sub.print, L.sub.ret], `i == n ตัดสินใจครบทุกชิ้นแล้ว ได้ subset ${setText(chosen)} พิมพ์ออกมาแล้ว return`);
      return;
    }
    chosen.push(A[i]);
    emit([L.sub.push], `เอาชิ้นที่ ${i} (a[${i}] = ${A[i]}) chosen = ${setText(chosen)}`);
    subsets(i + 1, 'take', L.sub.call1);
    chosen.pop();
    emit([L.sub.pop], `ย้อนกลับ pop_back คืน chosen เป็น ${setText(chosen)} ก่อนไปลองทางที่ 2`);
    subsets(i + 1, 'skip', L.sub.call2);
    ret(id, null, [L.sub.call2], `ทั้งสองทางของชิ้นที่ ${i} เสร็จแล้ว subsets(${i}) จบ return`);
  };

  const hanoi = (k: number, from: number, to: number, via: number, edge: string | null, site: number | null): void => {
    const id = call(
      `${k}: ${from}→${to}`,
      { n: k, from, to, via },
      edge,
      site === null ? [L.han.head] : [site, L.han.head],
      `เรียก hanoi(${k}, ${from}, ${to}, ${via}) ย้ายจาน ${k} ใบจากเสา ${from} ไปเสา ${to} โดยพักที่เสา ${via}`,
    );
    if (k === 0) {
      ret(id, null, [L.han.base], 'n == 0 ไม่มีจานให้ย้ายแล้ว return (base case)');
      return;
    }
    hanoi(k - 1, from, via, to, '→ via', L.han.call1);
    nodes[id].value = `disk ${k}`;
    emit([L.han.print], `ย้ายจานใบที่ ${k} ตรง ๆ  disk ${k}: ${from} -> ${to}`);
    hanoi(k - 1, via, to, from, '→ to', L.han.call2);
    ret(id, null, [L.han.call2], `จานเล็ก ${k - 1} ใบมาทับบนเสา ${to} แล้ว hanoi(${k}) จบ return`);
  };

  if (fn === 'factorial') factorial(N, null);
  else if (fn === 'subsets') subsets(0, null, null);
  else hanoi(N, 1, 3, 2, null, null);

  const { x, cols } = layoutTree(nodes);
  const levels = nodes.reduce((m, nd) => Math.max(m, nd.depth + 1), 1);
  return raws.map((r) => ({
    line: r.line,
    narration: r.narration,
    vars: r.vars,
    view: {
      cols,
      levels,
      nodes: r.nodes.map(({ done: _done, frame: _frame, ...rest }) => ({ ...rest, x: x[rest.id] })),
    },
  }));
}

function parse(text: string, options: Options) {
  const raw = options.function;
  const fn: RecursionFn = raw === 'factorial' || raw === 'hanoi' ? raw : 'subsets';
  const lines = splitLines(text);
  const errors: ParseError[] = [];
  const max = fn === 'factorial' ? MAX_FACTORIAL : fn === 'subsets' ? MAX_SUBSETS : MAX_HANOI;
  const min = fn === 'factorial' ? 0 : 1;
  let n = 0;
  let a: number[] = [];

  const head = lines.length > 0 ? tokens(lines[0]) : [];
  const parsed = head.length === 1 ? parseIntStrict(head[0], { min, max }) : null;
  if (parsed === null) errors.push({ line: 1, message: `Line 1 must be one integer n between ${min} and ${max}.` });
  else n = parsed;

  if (fn === 'subsets') {
    if (lines.length < 2 || tokens(lines[1]).length === 0) {
      errors.push({ line: 2, message: `Line 2 must list the ${parsed === null ? 'n' : n} items of the array.` });
    } else {
      const toks = tokens(lines[1]);
      const nums = toks.map((t) => parseIntStrict(t, { min: -MAX_ABS, max: MAX_ABS }));
      const bad = nums.findIndex((v) => v === null);
      if (bad !== -1) errors.push({ line: 2, message: `"${toks[bad]}" is not an integer between -${MAX_ABS} and ${MAX_ABS}.` });
      else if (parsed !== null && toks.length !== n) errors.push({ line: 2, message: `Line 2 has ${toks.length} items but n = ${n}.` });
      else a = nums as number[];
    }
  }
  const expectedLines = fn === 'subsets' ? 2 : 1;
  if (lines.length > expectedLines) {
    errors.push({ line: expectedLines + 1, message: `Only ${expectedLines} ${expectedLines === 1 ? 'line is' : 'lines are'} expected for ${fn}.` });
  }
  if (errors.length > 0) return { ok: false as const, errors: byLine(errors) };
  return { ok: true as const, value: { fn, n, a } as RecursionInput };
}

const recursionTree: AlgorithmModule<RecursionInput, RecursionView> = {
  code,
  inputFormat:
    'factorial: one line, n (0 to 8). subsets: line 1 is n (1 to 4), line 2 is the n items (integers from -99 to 99). hanoi: one line, n (1 to 4).',
  options: [
    {
      key: 'function',
      label: 'Function',
      choices: [
        { value: 'subsets', label: 'subsets(0)  (take it or leave it)' },
        { value: 'factorial', label: 'factorial(n)' },
        { value: 'hanoi', label: 'hanoi(n, 1, 3, 2)' },
      ],
      defaultValue: 'subsets',
    },
  ],
  examples: [
    { name: 'All subsets of {1, 2, 3}', input: '3\n1 2 3' },
    { name: 'factorial(5)', input: '5', options: { function: 'factorial' } },
    { name: 'Towers of Hanoi, 3 disks', input: '3', options: { function: 'hanoi' } },
    { name: 'Subsets of 4 items', input: '4\n5 7 8 9' },
  ],
  parse,
  trace,
  Renderer: RecursionTreeRenderer,
};

export default recursionTree;
