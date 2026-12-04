import type { AlgorithmModule, Options, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { arrayVar } from '../../varShapes';
import FenwickRenderer, { type FenwickView, type FenwickSign } from '../../renderers/advanced-trees/FenwickRenderer';
import { lowbit } from '../../renderers/advanced-trees/fenwickGeometry';

export type { FenwickView };

/** The program has no input: main hard-codes its demo. `onlyQuery` fast-forwards to pointQuery(4). */
export interface RangeAddInput {
  onlyQuery: number | null;
}

// Copied verbatim from CP-Author/lessons/advanced/02-fenwick/fenwick-tree.md, the C++ block of
// "Template: range add + point query" (including its main, which has the demo built in). Nothing is changed.
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

// range add / point query: Fenwick เก็บอาเรย์ผลต่าง d
struct RangeAddFenwick {
  int n;
  vector<long long> t;
  RangeAddFenwick(int n) : n(n), t(n + 2, 0) {}   // n + 2 เพราะจะแตะตำแหน่ง r + 1 = n + 1

  void addAt(int i, long long delta) {
    for (; i <= n + 1; i += i & -i) t[i] += delta;
  }
  void rangeAdd(int l, int r, long long x) {      // a[l..r] += x
    addAt(l, x);
    addAt(r + 1, -x);
  }
  long long pointQuery(int i) const {             // a[i] = d[1] + ... + d[i]
    long long s = 0;
    for (; i > 0; i -= i & -i) s += t[i];
    return s;
  }
};

int main() {
  RangeAddFenwick fw(6);          // a = [0, 0, 0, 0, 0, 0]
  fw.rangeAdd(2, 5, 3);           // a = [0, 3, 3, 3, 3, 0]
  fw.rangeAdd(4, 6, 10);          // a = [0, 3, 3, 13, 13, 10]
  for (int i = 1; i <= 6; i++) cout << fw.pointQuery(i) << (i < 6 ? ' ' : '\n');
}`;

const at = lineFinder(code, 'fenwick range add');
const L = (() => {
  const addAt = at('void addAt(int i, long long delta)');
  const rangeAdd = at('void rangeAdd(int l, int r, long long x)');
  const point = at('long long pointQuery(int i) const');
  const mainFn = at('int main()');
  return {
    ctor: at('RangeAddFenwick fw(6);', mainFn),
    addAtSig: addAt,
    addAtFor: at('for (; i <= n + 1; i += i & -i) t[i] += delta;', addAt),
    rangeSig: rangeAdd,
    rangeLeft: at('addAt(l, x);', rangeAdd),
    rangeRight: at('addAt(r + 1, -x);', rangeAdd),
    pointSig: point,
    sInit: at('long long s = 0;', point),
    pointFor: at('for (; i > 0; i -= i & -i) s += t[i];', point),
    pointRet: at('return s;', point),
    demo1: at('fw.rangeAdd(2, 5, 3);', mainFn),
    demo2: at('fw.rangeAdd(4, 6, 10);', mainFn),
    printLoop: at('for (int i = 1; i <= 6; i++) cout << fw.pointQuery(i)', mainFn),
  };
})();

const N = 6;

function parse(_text: string, options: Options) {
  return { ok: true as const, value: { onlyQuery: options.show === 'p4' ? 4 : null } };
}

function trace(input: RangeAddInput): Step<FenwickView>[] {
  const size = N + 1; // positions 1..n + 1 of the difference array
  const t: number[] = Array<number>(size + 1).fill(0);
  const d: number[] = Array<number>(size + 1).fill(0);
  const steps: Step<FenwickView>[] = [];
  const bin = (x: number): string => x.toString(2);

  const aValues = (): (number | string)[] => {
    const out: (number | string)[] = [];
    let s = 0;
    for (let i = 1; i <= N; i++) {
      s += d[i];
      out.push(s);
    }
    return [...out, '-'];
  };
  const tVar = (i?: number) => arrayVar(t, i === undefined ? {} : { highlight: [i], marks: { i } });
  const snap = (over: Partial<FenwickView> & { label: string }): FenwickView => ({
    n: size,
    a: d.slice(1),
    t: t.slice(1),
    cur: null,
    visited: [],
    lowbit: null,
    next: null,
    dir: null,
    target: null,
    sum: null,
    caption: 'cells: d[i]    under the index: a[i]',
    values: aValues(),
    ...over,
  });
  const emit = (line: number[], narration: string, vars: Step<FenwickView>['vars'], view: FenwickView) =>
    steps.push({ line, narration, vars, view });

  const addAt = (p: number, delta: number, lead: number[], label: string) => {
    d[p] += delta;
    const visited: FenwickView['visited'] = [];
    for (let i = p; i <= size; ) {
      const lb = lowbit(i);
      const next = i + lb;
      t[i] += delta;
      emit(
        i === p ? [...lead, L.addAtSig, L.addAtFor] : [L.addAtFor],
        `${i === p ? `addAt(${p}, ${delta}): d[${p}] เปลี่ยน ${delta >= 0 ? '+' : ''}${delta} ` : ''}i = ${i} (${bin(i)}) lowbit = ${lb} ช่อง t[${i}] ครอบ (${i - lb}, ${i}] ซึ่งมี ${p} อยู่ จึง t[${i}] += ${delta} เป็น ${t[i]} แล้ว i += ${lb} ได้ ${next}${next > size ? ` เกิน n + 1 = ${size} จึงหยุด` : ''}`,
        { i, 'i & -i': lb, delta, t: tVar(i) },
        snap({ label, target: p, cur: i, visited: [...visited], lowbit: lb, next, dir: 'up' }),
      );
      visited.push({ i, sign: '' });
      i = next;
    }
  };

  const rangeAdd = (l: number, r: number, x: number, call: number) => {
    const label = `rangeAdd(${l}, ${r}, ${x})`;
    addAt(l, x, [call, L.rangeSig, L.rangeLeft], label);
    addAt(r + 1, -x, [L.rangeRight], label);
  };

  const pointQuery = (p: number) => {
    const label = `pointQuery(${p})`;
    let s = 0;
    emit(
      [L.printLoop, L.pointSig, L.sInit],
      `i = ${p}: เรียก pointQuery(${p}) ค่า a[${p}] = d[1] + ... + d[${p}] คือ prefix ของ t ตั้ง s = 0 แล้วถามลงด้วย i -= i & -i`,
      { i: p, s, t: tVar() },
      snap({ label, sum: 0 }),
    );
    const visited: FenwickView['visited'] = [];
    for (let i = p; i > 0; ) {
      const lb = lowbit(i);
      const next = i - lb;
      s += t[i];
      emit(
        [L.pointFor],
        `i = ${i} (${bin(i)}) lowbit = ${lb} t[${i}] = ${t[i]} ครอบ (${i - lb}, ${i}] จึง s += t[${i}] เป็น ${s} แล้ว i -= ${lb} ได้ ${next}${next === 0 ? ' ถึง 0 แล้ว หยุด' : ''}`,
        { i, 'i & -i': lb, s, t: tVar(i) },
        snap({ label, cur: i, visited: [...visited], lowbit: lb, next, dir: 'down', sum: s }),
      );
      visited.push({ i, sign: '' });
      i = next;
    }
    emit(
      [L.pointFor, L.pointRet, L.printLoop],
      `i = 0 ออกจากลูป คืน s = ${s} main พิมพ์ ${s} นี่คือ a[${p}]${p === input.onlyQuery ? ' ตรงกับตัวอย่างของบทเรียน' : ''}`,
      { i: 0, s, output: s, t: tVar() },
      snap({ label, visited, sum: s }),
    );
  };

  emit([L.ctor], `สร้าง RangeAddFenwick fw(${N}): t มี n + 2 = ${N + 2} ช่อง เป็น 0 หมด เก็บอาเรย์ผลต่าง d ตำแหน่ง 1..${size} (ตำแหน่ง ${size} = r + 1 ของ r = ${N}) a ทั้งหมดเป็น 0`, { n: N, t: tVar() }, snap({ label: 'start' }));
  rangeAdd(2, 5, 3, L.demo1);
  rangeAdd(4, 6, 10, L.demo2);
  for (let i = 1; i <= N; i++) {
    if (input.onlyQuery === null || i === input.onlyQuery) pointQuery(i);
  }
  return steps;
}

const fenwickRangeAdd: AlgorithmModule<RangeAddInput, FenwickView> = {
  code,
  inputFormat:
    "Nothing to enter: the input is fixed by the lesson's main, which builds RangeAddFenwick fw(6), does rangeAdd(2, 5, 3) and rangeAdd(4, 6, 10), then prints pointQuery(1..6). Use the option to walk only pointQuery(4).",
  options: [
    {
      key: 'show',
      label: 'Show',
      choices: [
        { value: 'all', label: 'All six pointQuery calls' },
        { value: 'p4', label: 'Only pointQuery(4), the lesson walk-through' },
      ],
      defaultValue: 'all',
    },
  ],
  examples: [
    { name: "The lesson's demo (fixed in main)", input: '' },
    { name: 'Only pointQuery(4)', input: '', options: { show: 'p4' } },
  ],
  parse,
  trace,
  Renderer: FenwickRenderer,
};

export default fenwickRangeAdd;
