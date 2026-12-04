import type { AlgorithmModule, Options, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import SegmentTreeRenderer, { type SegView } from '../../renderers/advanced-trees/SegmentTreeRenderer';
import { SegSim } from './segSim';
import { parseSetSumOp, type SegmentInput, type SegmentOp } from './segmentTree';
import { BUILD_OPTION, parseTreeInput, TREE_INPUT_FORMAT } from './treeInput';

export type { SegView };

// Copied verbatim from CP-Author/lessons/advanced/03-segment-tree/segment-tree.md, the C++ block of
// "แบบไม่ใช้ recursion (bottom-up)" (including main). Nothing is changed.
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

int n;
vector<long long> t;   // ขนาด 2n: ใบของ a[i] (0-indexed) อยู่ที่ t[n + i]

void build() {
  for (int v = n - 1; v >= 1; v--) t[v] = t[2 * v] + t[2 * v + 1];
}

void update(int i, long long x) {        // a[i] = x
  i += n;
  t[i] = x;
  for (i /= 2; i >= 1; i /= 2) t[i] = t[2 * i] + t[2 * i + 1];
}

long long query(int l, int r) {          // ผลรวมของ a[l..r-1] (ครึ่งเปิด)
  long long res = 0;
  for (l += n, r += n; l < r; l /= 2, r /= 2) {
    if (l & 1) res += t[l++];            // l เป็นลูกขวา: เอามันไว้ แล้วขยับเข้า
    if (r & 1) res += t[--r];            // r เป็นลูกขวา: เอาตัวทางซ้ายของ r
  }
  return res;
}

int main() {
  ios::sync_with_stdio(false);
  cin.tie(nullptr);
  int q;
  cin >> n >> q;
  t.assign(2 * n, 0);
  for (int i = 0; i < n; i++) cin >> t[n + i];
  build();
  while (q--) {
    int type;
    cin >> type;
    if (type == 1) {                     // 1 i x  (i นับจาก 1 เหมือนโจทย์)
      int i; long long x;
      cin >> i >> x;
      update(i - 1, x);
    } else {                             // 2 l r  (นับจาก 1, รวมสองปลาย)
      int l, r;
      cin >> l >> r;
      cout << query(l - 1, r) << '\n';
    }
  }
}`;

const at = lineFinder(code, 'segment tree bottom-up');
const L = (() => {
  const build = at('void build()');
  const update = at('void update(int i, long long x)');
  const query = at('long long query(int l, int r)');
  const mainFn = at('int main()');
  const loop = at('while (q--)', mainFn);
  return {
    buildSig: build,
    buildFor: at('for (int v = n - 1; v >= 1; v--) t[v] = t[2 * v] + t[2 * v + 1];', build),
    updateSig: update,
    updateAdd: at('i += n;', update),
    updateSet: at('t[i] = x;', update),
    updateFor: at('for (i /= 2; i >= 1; i /= 2) t[i] = t[2 * i] + t[2 * i + 1];', update),
    querySig: query,
    resInit: at('long long res = 0;', query),
    queryFor: at('for (l += n, r += n; l < r; l /= 2, r /= 2) {', query),
    queryIfL: at('if (l & 1) res += t[l++];', query),
    queryIfR: at('if (r & 1) res += t[--r];', query),
    queryRet: at('return res;', query),
    assign: at('t.assign(2 * n, 0);', mainFn),
    readLeaves: at('for (int i = 0; i < n; i++) cin >> t[n + i];', mainFn),
    buildCall: at('build();', mainFn),
    typeIs1: at('if (type == 1)', loop),
    updateCall: at('update(i - 1, x);', loop),
    queryElse: at('} else {', loop),
    queryCall: at("cout << query(l - 1, r) << '\\n';", loop),
  };
})();

function parse(text: string, options: Options) {
  const result = parseTreeInput<SegmentOp>(text, options, parseSetSumOp);
  if (!result.ok) return result;
  const n = result.value.n;
  // The picture of the iterative tree is a clean binary tree only when n is a power of two.
  if ((n & (n - 1)) !== 0) {
    return { ok: false as const, errors: [{ line: 1, message: 'n must be a power of two (1, 2, 4, 8 or 16) so that the tree drawn is a complete binary tree.' }] };
  }
  return result;
}

function trace(input: SegmentInput): Step<SegView>[] {
  const { n, a, ops, build } = input;
  const sim = new SegSim({ n, valueName: 't', iterative: true });
  const { value: t, built, state } = sim;
  const extra = (info: string[], rangeText?: string): { zeroBased: true; info: string[]; rangeText?: string } => ({ zeroBased: true, info, ...(rangeText ? { rangeText } : {}) });
  /** A node v of the tree is leaf v - n of the array (0-indexed) when v >= n. */
  const leaf = (v: number): string => `a[${v - n}]`;

  sim.emit(
    [L.assign],
    `เตรียมอาเรย์ t ขนาด 2n = ${2 * n} ให้เป็น 0 หมด ใบของ a[i] (นับจาก 0) จะอยู่ที่ t[n + i] = t[${n} + i] แถวล่างของต้นไม้ ตอนนี้ยังว่าง ภาพนี้นับตำแหน่งจาก 0 ตามโค้ด`,
    { n },
    { label: 'start', extra: extra(['start', `n = ${n}`]) },
  );
  for (let i = 0; i < n; i++) {
    t[n + i] = a[i];
    built[n + i] = true;
    state[n + i] = 'idle';
  }
  sim.emit(
    [L.readLeaves],
    `อ่านค่า a[0..${n - 1}] ลงใบ t[${n}..${2 * n - 1}] โดยตรง (cin >> t[n + i]) ข้างบนของใบยังไม่มีค่า`,
    { n },
    { label: 'leaves', extra: extra(['leaves read', `t[${n}..${2 * n - 1}] = a[0..${n - 1}]`]) },
  );
  if (build === 'steps') {
    let first = true;
    for (let v = n - 1; v >= 1; v--) {
      t[v] = t[2 * v] + t[2 * v + 1];
      built[v] = true;
      state[v] = 'changed';
      sim.emit(
        first ? [L.buildCall, L.buildSig, L.buildFor] : [L.buildFor],
        `${first ? 'build(): ' : ''}v = ${v}: t[${v}] = t[${2 * v}] + t[${2 * v + 1}] = ${t[2 * v]} + ${t[2 * v + 1]} = ${t[v]} วนจาก v = n - 1 ลงมาถึง 1 จึงคิดลูกก่อนพ่อเสมอ`,
        { v, t: [] },
        { active: v, label: 'build', extra: extra([`build  v = ${v}`, `t[${v}] = ${t[v]}`]) },
      );
      state[v] = 'idle';
      first = false;
    }
    if (n === 1) {
      sim.emit([L.buildCall, L.buildSig, L.buildFor], 'build(): n = 1 ไม่มีโหนดข้างบนใบ ลูป v = n - 1 = 0 ไม่ทำงานเลย', { n }, { label: 'build', extra: extra(['build', 'nothing to build']) });
    }
  } else {
    for (let v = n - 1; v >= 1; v--) {
      t[v] = t[2 * v] + t[2 * v + 1];
      built[v] = true;
      state[v] = 'idle';
    }
    sim.emit(
      [L.buildCall, L.buildFor],
      `build() วนจาก v = n - 1 ลงมาถึง 1 ให้ t[v] = t[2v] + t[2v + 1] ได้ต้นไม้ทั้งต้น (ข้ามขั้นสร้างไป เลือก "Step through the build" ถ้าอยากดูทีละก้าว) ราก t[1] = ${t[1]}`,
      { n },
      { label: 'built', extra: extra(['built', `t[1] = ${t[1]}`]) },
    );
  }

  for (const op of ops) {
    sim.resetStates();
    if (op.kind === 'set') {
      const label = `1 ${op.i} ${op.x}`;
      const range: [number, number] = [op.i, op.i];
      let i = op.i - 1 + n;
      t[i] = op.x;
      state[i] = 'changed';
      sim.emit(
        [L.typeIs1, L.updateCall, L.updateSig, L.updateAdd, L.updateSet],
        `${label}: a[${op.i}] = ${op.x} (นับจาก 1 ในโจทย์) main เรียก update(${op.i - 1}, ${op.x}) i += n ได้ i = ${i} ซึ่งเป็นใบของ a[${op.i - 1}] แล้ว t[${i}] = x = ${op.x}`,
        { i, x: op.x },
        { active: i, range, label, extra: extra([label, `i = ${i}`, `t[${i}] = ${op.x}`]) },
      );
      for (i = Math.floor(i / 2); i >= 1; i = Math.floor(i / 2)) {
        const before = t[i];
        t[i] = t[2 * i] + t[2 * i + 1];
        state[i] = 'changed';
        sim.emit(
          [L.updateFor],
          `i /= 2 ได้ ${i} (พ่อของ ${2 * i} กับ ${2 * i + 1}) คิดใหม่: t[${i}] = t[${2 * i}] + t[${2 * i + 1}] = ${t[2 * i]} + ${t[2 * i + 1]} = ${t[i]} (เดิม ${before})${i === 1 ? ' ถึงรากแล้ว i /= 2 ได้ 0 ลูปจบ' : ''}`,
          { i, x: op.x },
          { active: i, range, label, extra: extra([label, `i = ${i}`, `t[${i}] = ${t[i]}`]) },
        );
      }
    } else {
      const label = `2 ${op.l} ${op.r}`;
      const range: [number, number] = [op.l, op.r];
      const rangeText = `[${op.l - 1}, ${op.r})`;
      let l = op.l - 1;
      let r = op.r;
      let res = 0;
      l += n;
      r += n;
      sim.emit(
        [L.typeIs1, L.queryElse, L.queryCall, L.querySig, L.resInit, L.queryFor],
        `${label}: ถามผลรวม a[${op.l}..${op.r}] (นับจาก 1 รวมสองปลาย) main เรียก query(${op.l - 1}, ${op.r}) เป็นช่วงครึ่งเปิด [${op.l - 1}, ${op.r}) ตั้ง res = 0 แล้ว l += n, r += n ได้ l = ${l}, r = ${r}`,
        { l, r, res },
        { range, label, extra: extra([label, `l = ${l}  r = ${r}`, `res = ${res}`], rangeText) },
      );
      while (l < r) {
        const lOdd = (l & 1) === 1;
        const from = l;
        if (lOdd) {
          res += t[l];
          state[l] = 'cover';
          l++;
        }
        sim.emit(
          [L.queryFor, L.queryIfL],
          lOdd
            ? `l = ${from} เป็นเลขคี่ คือลูกขวา พ่อของมันคลุมเกินออกไปทางซ้าย จึงหยิบ t[${from}] = ${t[from]} (${from >= n ? leaf(from) : `โหนด ${from}`}) ไว้ res = ${res} แล้วขยับ l เป็น ${l}`
            : `l = ${l} เป็นเลขคู่ คือลูกซ้าย ยังไม่หยิบ ปล่อยให้พ่อรับแทน`,
          { l, r, res },
          { active: lOdd ? from : null, range, label, extra: extra([label, `l = ${l}  r = ${r}`, `res = ${res}`], rangeText) },
        );
        const rOdd = (r & 1) === 1;
        if (rOdd) {
          r--;
          res += t[r];
          state[r] = 'cover';
        }
        sim.emit(
          [L.queryIfR],
          rOdd
            ? `r = ${r + 1} เป็นเลขคี่ r - 1 = ${r} คือลูกขวาที่ครึ่งเปิดไม่รวม r จึงหยิบ t[${r}] = ${t[r]} (${r >= n ? leaf(r) : `โหนด ${r}`}) ไว้ ลด r เหลือ ${r} res = ${res}`
            : `r = ${r} เป็นเลขคู่ ยังไม่หยิบอะไร`,
          { l, r, res },
          { active: rOdd ? r : null, range, label, extra: extra([label, `l = ${l}  r = ${r}`, `res = ${res}`], rangeText) },
        );
        l = Math.floor(l / 2);
        r = Math.floor(r / 2);
        if (l < r) {
          sim.emit(
            [L.queryFor],
            `ขึ้นไปหนึ่งชั้น l /= 2, r /= 2 ได้ l = ${l}, r = ${r} ยัง l < r ลูปต่อ`,
            { l, r, res },
            { range, label, extra: extra([label, `l = ${l}  r = ${r}`, `res = ${res}`], rangeText) },
          );
        }
      }
      sim.emit(
        [L.queryFor, L.queryRet],
        `l = ${l}, r = ${r} เงื่อนไข l < r เป็นเท็จ ออกจากลูป คืน res = ${res}`,
        { l, r, res },
        { range, label, extra: extra([label, `l = ${l}  r = ${r}`, `res = ${res}`], rangeText) },
      );
      sim.emit(
        [L.queryCall],
        `main พิมพ์คำตอบของ ${label}: ผลรวม a[${op.l}..${op.r}] = ${res}`,
        { output: res },
        { range, label, result: res, extra: extra([label, `output = ${res}`], rangeText) },
      );
    }
  }
  return sim.steps;
}

const segmentTreeBottomUp: AlgorithmModule<SegmentInput, SegView> = {
  code,
  inputFormat: `${TREE_INPUT_FORMAT}"1 i x" sets a[i] = x (x from -99 to 99), "2 l r" asks the sum of a[l..r] (1 ≤ l ≤ r ≤ n); the program itself reads them 1-based and walks the 0-based tree. n must be a power of two (1, 2, 4, 8 or 16) so the tree drawn is complete. The same input as the lesson's bottom-up program.`,
  options: [BUILD_OPTION],
  examples: [
    { name: 'The lesson: query, update, query', input: '8 3\n5 3 8 6 2 7 4 1\n2 2 6\n1 3 1\n2 2 6' },
    { name: 'Step through the build (n = 4)', input: '4 2\n4 7 2 7\n2 1 3\n1 2 -5', options: { build: 'steps' } },
    { name: 'Sixteen leaves', input: '16 2\n3 1 4 1 5 9 2 6 5 3 5 8 9 7 9 3\n2 2 15\n1 8 0' },
  ],
  parse,
  trace,
  Renderer: SegmentTreeRenderer,
};

export default segmentTreeBottomUp;
