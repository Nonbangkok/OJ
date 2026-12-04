import type { AlgorithmModule, ParseError, Step, VarValue } from '../../types';
import { lineFinder } from '../../codeLines';
import { parseIntStrict, splitLines, tokens } from '../../parseUtil';
import { arrayVar, stackVar } from '../../varShapes';
import RecursionTreeRenderer, { type RecNode, type RecursionView } from '../../renderers/foundations-b/RecursionTreeRenderer';
import { layoutTree } from './recursionTree';

export interface PermutationsInput {
  n: number;
}

const MAX_N = 3; // 3! = 6 leaves, 16 calls; n = 4 would be 24 leaves and 65 calls, too wide to read

// Copied verbatim from CP-Author/lessons/foundations/03-recursion/recursion.md ("ไล่ทุก permutation: used[] และการย้อนกลับ").
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

int n;
vector<int> perm;   // ลำดับที่สร้างอยู่
vector<bool> used;  // used[v] = เลข v ถูกใช้ไปแล้วหรือยัง

void permutations() {
  if ((int)perm.size() == n) {  // base case: วางครบ n ช่องแล้ว
    for (int i = 0; i < n; i++)
      cout << perm[i] << (i + 1 < n ? ' ' : '\n');
    return;
  }
  for (int v = 1; v <= n; v++) {  // ลองทุกเลขที่ยังไม่ถูกใช้ เรียงจากน้อยไปมาก
    if (used[v]) continue;
    used[v] = true;               // เลือก
    perm.push_back(v);
    permutations();               // ให้ recursion เติมช่องที่เหลือ
    perm.pop_back();              // ย้อนกลับ: คืนสภาพให้เหมือนก่อนเลือก
    used[v] = false;
  }
}

int main() {
  cin >> n;
  used.assign(n + 1, false);
  permutations();
}`;

const at = lineFinder(code, 'permutations');
const L = (() => {
  const fn = at('void permutations() {');
  const loop = at('for (int v = 1; v <= n; v++) {', fn);
  return {
    read: at('cin >> n;'),
    assign: at('used.assign(n + 1, false);'),
    mainCall: at('permutations();', at('int main() {')),
    head: fn,
    base: at('if ((int)perm.size() == n) {', fn),
    print: at('cout << perm[i]', fn),
    ret: at('return;', fn),
    loop,
    skip: at('if (used[v]) continue;', loop),
    mark: at('used[v] = true;', loop),
    push: at('perm.push_back(v);', loop),
    call: at('permutations();', loop),
    pop: at('perm.pop_back();', loop),
    unmark: at('used[v] = false;', loop),
  };
})();

type MNode = Omit<RecNode, 'x' | 'state'> & { done: boolean };

const text = (items: number[]) => items.join(' ');

function trace({ n }: PermutationsInput): Step<RecursionView>[] {
  const nodes: MNode[] = [];
  const stack: number[] = [];
  const raws: { line: number[]; narration: string; vars: Record<string, VarValue>; nodes: (MNode & { state: RecNode['state'] })[] }[] = [];
  const perm: number[] = [];
  const used: boolean[] = Array.from({ length: n + 1 }, () => false);
  let v: number | null = null;

  const emit = (line: number[], narration: string) => {
    const top = stack.length > 0 ? stack[stack.length - 1] : -1;
    const vars: Record<string, VarValue> = {
      'call stack': stackVar(stack.map((id) => nodes[id].label)),
      n,
      perm: arrayVar(perm),
      used: arrayVar(used),
    };
    if (v !== null) vars.v = v;
    raws.push({ line, narration, vars, nodes: nodes.map((m) => ({ ...m, state: m.done ? 'returned' : m.id === top ? 'active' : 'waiting' })) });
  };

  const permutations = (edge: string | null, site: number | null): void => {
    // v is local to the frame: a fresh call has none yet, and the caller's v comes back when it returns.
    const savedV = v;
    v = null;
    const id = nodes.length;
    nodes.push({ id, parent: stack.length > 0 ? stack[stack.length - 1] : null, label: `k=${perm.length}`, value: perm.length > 0 ? text(perm) : '(empty)', edge, depth: stack.length, done: false });
    stack.push(id);
    emit(site === null ? [L.mainCall, L.head] : [site, L.head], `เรียก permutations() ตอนนี้ perm = [${text(perm)}] วางไปแล้ว ${perm.length} ช่อง`);
    if (perm.length === n) {
      nodes[id].done = true;
      stack.pop();
      v = savedV;
      emit([L.base, L.print, L.ret], `perm.size() == n วางครบ ${n} ช่องแล้ว พิมพ์ ${text(perm)} แล้ว return`);
      return;
    }
    for (let x = 1; x <= n; x++) {
      v = x;
      if (used[x]) {
        emit([L.loop, L.skip], `v = ${x}: used[${x}] เป็นจริง เลข ${x} ถูกใช้ไปแล้ว ข้ามไป (continue)`);
        continue;
      }
      used[x] = true;
      perm.push(x);
      emit([L.mark, L.push], `v = ${x}: ยังไม่ถูกใช้ เลือก ${x} (used[${x}] = true) แล้ว push_back perm = [${text(perm)}]`);
      permutations(`${x}`, L.call);
      v = x;
      perm.pop();
      used[x] = false;
      emit([L.pop, L.unmark], `ย้อนกลับ: pop_back และ used[${x}] = false คืนสภาพให้เหมือนก่อนเลือก perm = [${text(perm)}]`);
    }
    nodes[id].done = true;
    stack.pop();
    v = savedV;
    emit([L.loop], 'ลองครบทุก v แล้วออกจากลูป permutations() จบ return');
  };

  emit([L.read, L.assign], `อ่าน n = ${n} แล้ว used.assign(n + 1, false) ทุกเลขยังไม่ถูกใช้ ต่อไป main เรียก permutations()`);
  permutations(null, null);

  const { x, cols } = layoutTree(nodes);
  const levels = nodes.reduce((m, nd) => Math.max(m, nd.depth + 1), 1);
  return raws.map((r) => ({
    line: r.line,
    narration: r.narration,
    vars: r.vars,
    view: { cols, levels, nodes: r.nodes.map(({ done: _done, ...rest }) => ({ ...rest, x: x[rest.id] })) },
  }));
}

function parse(input: string) {
  const lines = splitLines(input);
  const errors: ParseError[] = [];
  const t = lines.length > 0 ? tokens(lines[0]) : [];
  const n = t.length === 1 ? parseIntStrict(t[0], { min: 1, max: MAX_N }) : null;
  if (n === null) errors.push({ line: 1, message: `Line 1 must be one integer n between 1 and ${MAX_N}.` });
  if (lines.length > 1) errors.push({ line: 2, message: 'Only one line is expected: n.' });
  if (errors.length > 0 || n === null) return { ok: false as const, errors };
  return { ok: true as const, value: { n } as PermutationsInput };
}

const permutations: AlgorithmModule<PermutationsInput, RecursionView> = {
  code,
  inputFormat: 'One line: n, from 1 to 3. The program prints every permutation of 1..n, using used[] and backtracking.',
  options: [],
  examples: [
    { name: 'All permutations of 1 2 3', input: '3' },
    { name: 'n = 2', input: '2' },
    { name: 'n = 1', input: '1' },
  ],
  parse,
  trace,
  Renderer: RecursionTreeRenderer,
};

export default permutations;
