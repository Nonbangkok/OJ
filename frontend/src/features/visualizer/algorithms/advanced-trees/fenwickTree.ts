import type { AlgorithmModule, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { arrayVar } from '../../varShapes';
import FenwickRenderer, { type FenwickView, type FenwickSign } from '../../renderers/advanced-trees/FenwickRenderer';
import { lowbit } from '../../renderers/advanced-trees/fenwickGeometry';
import { BUILD_OPTION, int, parseTreeInput, TREE_INPUT_FORMAT, TREE_LIMITS, type TreeInput } from './treeInput';

export type { FenwickView };

export type FenwickOp = { kind: 'add'; i: number; d: number } | { kind: 'sum'; l: number; r: number };
export type FenwickInput = TreeInput<FenwickOp>;

// Copied verbatim from CP-Author/lessons/advanced/02-fenwick/fenwick-tree.md, the C++ tab of
// "Template: point update + range sum" (including main). Nothing is changed.
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

// Fenwick tree (Binary Indexed Tree), ตำแหน่ง 1..n
struct Fenwick {
  int n;
  vector<long long> t;
  Fenwick(int n) : n(n), t(n + 1, 0) {}

  void add(int i, long long delta) {      // a[i] += delta
    for (; i <= n; i += i & -i) t[i] += delta;
  }
  long long prefix(int i) const {         // a[1] + ... + a[i]
    long long s = 0;
    for (; i > 0; i -= i & -i) s += t[i];
    return s;
  }
  long long rangeSum(int l, int r) const { // a[l] + ... + a[r]
    return prefix(r) - prefix(l - 1);
  }
};

int main() {
  ios::sync_with_stdio(false);
  cin.tie(nullptr);
  int n, q;
  cin >> n >> q;
  Fenwick fw(n);
  for (int i = 1; i <= n; i++) {
    long long x;
    cin >> x;
    fw.add(i, x);                         // สร้างด้วยการ add ทีละตัว O(N log N)
  }
  while (q--) {
    int type;
    cin >> type;
    if (type == 1) {                      // 1 i d : a[i] += d
      int i;
      long long d;
      cin >> i >> d;
      fw.add(i, d);
    } else {                              // 2 l r : ถามผลรวม a[l..r]
      int l, r;
      cin >> l >> r;
      cout << fw.rangeSum(l, r) << '\n';
    }
  }
}`;

const at = lineFinder(code, 'fenwick tree');
const L = (() => {
  const add = at('void add(int i, long long delta)');
  const prefix = at('long long prefix(int i) const');
  const rangeSum = at('long long rangeSum(int l, int r) const');
  const mainFn = at('int main()');
  const build = at('for (int i = 1; i <= n; i++) {', mainFn);
  const loop = at('while (q--)', mainFn);
  return {
    ctor: at('Fenwick fw(n);', mainFn),
    addSig: add,
    addFor: at('for (; i <= n; i += i & -i) t[i] += delta;', add),
    prefixSig: prefix,
    sInit: at('long long s = 0;', prefix),
    prefixFor: at('for (; i > 0; i -= i & -i) s += t[i];', prefix),
    ret: at('return s;', prefix),
    rangeSig: rangeSum,
    rangeRet: at('return prefix(r) - prefix(l - 1);', rangeSum),
    buildFor: build,
    buildRead: at('cin >> x;', build),
    buildAdd: at('fw.add(i, x);', build),
    typeIs1: at('if (type == 1)', loop),
    updateCall: at('fw.add(i, d);', loop),
    queryElse: at('} else {', loop),
    queryCall: at("cout << fw.rangeSum(l, r) << '\\n';", loop),
  };
})();

const bin = (x: number): string => x.toString(2);

function parse(text: string, options: Record<string, string>) {
  return parseTreeInput<FenwickOp>(text, options, (t, n) => {
    if (t[0] === '1') {
      const i = t.length === 3 ? int(t[1], 1, n) : null;
      const d = t.length === 3 ? int(t[2], TREE_LIMITS.value.min, TREE_LIMITS.value.max) : null;
      if (i === null || d === null) return `"1 i d" needs 1 ≤ i ≤ n = ${n} and d from ${TREE_LIMITS.value.min} to ${TREE_LIMITS.value.max}.`;
      return { kind: 'add', i, d };
    }
    if (t[0] === '2') {
      const l = t.length === 3 ? int(t[1], 1, n) : null;
      const r = t.length === 3 ? int(t[2], 1, n) : null;
      if (l === null || r === null || l > r) return `"2 l r" needs 1 ≤ l ≤ r ≤ n = ${n}.`;
      return { kind: 'sum', l, r };
    }
    return 'Each operation starts with 1 (a[i] += d) or 2 (sum of a[l..r]).';
  });
}

function trace(input: FenwickInput): Step<FenwickView>[] {
  const { n, a: initial, ops, build } = input;
  const t: number[] = Array<number>(n + 1).fill(0);
  const real: number[] = Array<number>(n + 1).fill(0);
  const steps: Step<FenwickView>[] = [];

  const tVar = (i?: number) => arrayVar(t, i === undefined ? {} : { highlight: [i], marks: { i } });
  const snap = (over: Partial<FenwickView> & { label: string }): FenwickView => ({
    n,
    a: real.slice(1),
    t: t.slice(1),
    cur: null,
    visited: [],
    lowbit: null,
    next: null,
    dir: null,
    target: null,
    sum: null,
    ...over,
  });
  const emit = (line: number[], narration: string, vars: Step<FenwickView>['vars'], view: FenwickView) =>
    steps.push({ line, narration, vars, view });

  /** fw.add(p, delta): one step per loop iteration; `lead` are the lines of the call site. */
  const add = (p: number, delta: number, lead: number[], label: string) => {
    real[p] += delta;
    emit(
      [...lead, L.addSig],
      `${label}: เรียก add(${p}, ${delta}) ค่าจริง a[${p}] เปลี่ยน ${delta >= 0 ? '+' : ''}${delta} ทุก t[i] ที่ช่วง (i - lowbit(i), i] ครอบ ${p} อยู่ต้องบวก ${delta} ตาม เริ่มที่ i = ${p} แล้วกระโดดขึ้นด้วย i += i & -i`,
      { i: p, delta, t: tVar() },
      snap({ label, target: p }),
    );
    const visited: FenwickView['visited'] = [];
    for (let i = p; i <= n; ) {
      const lb = lowbit(i);
      const next = i + lb;
      t[i] += delta;
      emit(
        [L.addFor],
        `i = ${i} (${bin(i)}) lowbit = ${lb} ช่อง t[${i}] ครอบ (${i - lb}, ${i}] ซึ่งมี ${p} อยู่ จึง t[${i}] += ${delta} เป็น ${t[i]} แล้ว i += ${lb} ได้ ${next}${next > n ? ` เกิน n = ${n} จึงหยุด` : ''}`,
        { i, 'i & -i': lb, delta, t: tVar(i) },
        snap({ label, target: p, cur: i, visited: [...visited], lowbit: lb, next, dir: 'up' }),
      );
      visited.push({ i, sign: '' });
      i = next;
    }
  };

  /** prefix(p): `carry` are the cells an earlier prefix already counted (rangeSum's first call). */
  const prefix = (p: number, sign: FenwickSign, carry: FenwickView['visited'], label: string, lead: number[]): number => {
    let s = 0;
    emit(
      [...lead, L.prefixSig, L.sInit],
      `prefix(${p}): ผลรวม a[1..${p}] ตั้ง s = 0 แล้วถามลงด้วย i -= i & -i${p === 0 ? ' แต่ i = 0 แล้ว ลูปจึงไม่ทำงานเลย' : ''}`,
      { i: p, s, t: tVar() },
      snap({ label, visited: [...carry], sum: 0 }),
    );
    const visited = [...carry];
    for (let i = p; i > 0; ) {
      const lb = lowbit(i);
      const next = i - lb;
      s += t[i];
      emit(
        [L.prefixFor],
        `i = ${i} (${bin(i)}) lowbit = ${lb} t[${i}] = ${t[i]} ครอบ (${i - lb}, ${i}] จึง s += t[${i}] เป็น ${s} แล้ว i -= ${lb} ได้ ${next}${next === 0 ? ' ถึง 0 แล้ว หยุด' : ''}`,
        { i, 'i & -i': lb, s, t: tVar(i) },
        snap({ label, cur: i, visited: [...visited], lowbit: lb, next, dir: 'down', sum: s }),
      );
      visited.push({ i, sign });
      i = next;
    }
    emit(
      [L.prefixFor, L.ret],
      `i = 0 เงื่อนไข i > 0 เป็นเท็จ ออกจากลูป คืน s = ${s} คือ a[1] + ... + a[${p}]`,
      { i: 0, s, t: tVar() },
      snap({ label, visited, sum: s }),
    );
    return s;
  };

  // Construction, as main does it: Fenwick fw(n), then fw.add(i, a[i]) for every i.
  emit([L.ctor], `สร้าง Fenwick fw(${n}): t มี ${n + 1} ช่อง เป็น 0 หมด ตอนนี้ยังไม่มีข้อมูล`, { n, t: tVar() }, snap({ label: 'build' }));
  if (build === 'steps') {
    for (let i = 1; i <= n; i++) {
      add(i, initial[i - 1], [L.buildFor, L.buildRead, L.buildAdd], `build: a[${i}] = ${initial[i - 1]}`);
    }
  } else {
    for (let i = 1; i <= n; i++) {
      real[i] += initial[i - 1];
      for (let j = i; j <= n; j += lowbit(j)) t[j] += initial[i - 1];
    }
    emit(
      [L.buildFor, L.buildAdd],
      `main วนเรียก fw.add(i, a[i]) ทุกตัว i = 1..${n} (ข้ามขั้นนี้ไปดูผลเลย เลือก "Step through the build" ถ้าอยากดูทีละก้าว) ได้ t ตามรูป ช่อง t[i] เก็บผลรวมของช่วง (i - lowbit(i), i]`,
      { n, t: tVar() },
      snap({ label: 'built' }),
    );
  }

  for (const op of ops) {
    if (op.kind === 'add') {
      const label = `1 ${op.i} ${op.d}`;
      add(op.i, op.d, [L.typeIs1, L.updateCall], label);
    } else {
      const label = `2 ${op.l} ${op.r}`;
      const lead = [L.typeIs1, L.queryElse, L.queryCall, L.rangeSig];
      emit(
        lead,
        `${label}: ถามผลรวม a[${op.l}..${op.r}] = prefix(${op.r}) - prefix(${op.l - 1}) ต้องถาม prefix สองครั้ง`,
        { l: op.l, r: op.r, t: tVar() },
        snap({ label }),
      );
      const first = prefix(op.r, '+', [], label, [L.rangeRet]);
      const carry = ((): FenwickView['visited'] => {
        const cells: FenwickView['visited'] = [];
        for (let i = op.r; i > 0; i -= lowbit(i)) cells.push({ i, sign: '+' });
        return cells;
      })();
      const second = prefix(op.l - 1, '-', carry, label, [L.rangeRet]);
      const total = first - second;
      const all = [...carry];
      for (let i = op.l - 1; i > 0; i -= lowbit(i)) all.push({ i, sign: '-' });
      emit(
        [L.rangeRet, L.queryCall],
        `prefix(${op.r}) - prefix(${op.l - 1}) = ${first} - ${second} = ${total} พิมพ์ ${total} (เซลล์ขีดเส้นประคือช่องที่ถูกลบออก)`,
        { 'prefix(r)': first, 'prefix(l - 1)': second, output: total, t: tVar() },
        snap({ label, visited: all, sum: total }),
      );
    }
  }
  return steps;
}

const fenwickTree: AlgorithmModule<FenwickInput, FenwickView> = {
  code,
  inputFormat: `${TREE_INPUT_FORMAT}"1 i d" adds d to a[i] (d from -99 to 99), "2 l r" asks the sum of a[l..r] (1 ≤ l ≤ r ≤ n). The same input as the lesson's template.`,
  options: [BUILD_OPTION],
  examples: [
    { name: 'The lesson: sums and one update', input: '8 4\n5 2 9 1 4 7 3 6\n2 1 7\n1 3 5\n2 2 7\n2 3 3' },
    { name: 'Step through the build (n = 6)', input: '6 3\n3 1 4 1 5 9\n2 2 5\n1 4 10\n2 1 6', options: { build: 'steps' } },
    { name: 'Negative values, 16 cells', input: '16 4\n4 -2 7 1 -5 3 8 -1 2 6 -4 9 0 5 -3 2\n2 3 14\n1 8 10\n2 1 16\n2 9 12' },
  ],
  parse,
  trace,
  Renderer: FenwickRenderer,
};

export default fenwickTree;
