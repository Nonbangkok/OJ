import type { AlgorithmModule, Options, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import SegmentTreeRenderer, { type SegView } from '../../renderers/advanced-trees/SegmentTreeRenderer';
import { SegSim } from './segSim';
import { BUILD_OPTION, int, parseTreeInput, TREE_INPUT_FORMAT, TREE_LIMITS, type TreeInput } from './treeInput';

export type { SegView };

export type SegmentOp = { kind: 'set'; i: number; x: number } | { kind: 'sum'; l: number; r: number };
export type SegmentInput = TreeInput<SegmentOp>;

// Copied verbatim from CP-Author/lessons/advanced/03-segment-tree/segment-tree.md, the C++ block of
// "Template: point update + range sum" (including main). Nothing is changed.
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

int n;
vector<long long> a, t;   // a[1..n] คืออาเรย์, t คือต้นไม้ (ขนาด 4n)

// สร้างโหนด v ที่ดูแลช่วง [tl, tr]
void build(int v, int tl, int tr) {
  if (tl == tr) { t[v] = a[tl]; return; }       // ใบ: ช่วงยาว 1
  int tm = (tl + tr) / 2;
  build(2 * v, tl, tm);                          // ลูกซ้าย  [tl, tm]
  build(2 * v + 1, tm + 1, tr);                  // ลูกขวา  [tm+1, tr]
  t[v] = t[2 * v] + t[2 * v + 1];                // merge
}

// a[pos] = x
void update(int v, int tl, int tr, int pos, long long x) {
  if (tl == tr) { t[v] = x; return; }
  int tm = (tl + tr) / 2;
  if (pos <= tm) update(2 * v, tl, tm, pos, x);
  else update(2 * v + 1, tm + 1, tr, pos, x);
  t[v] = t[2 * v] + t[2 * v + 1];                // ลูกเปลี่ยน พ่อต้องคิดใหม่
}

// ผลรวมของ a[l..r]
long long query(int v, int tl, int tr, int l, int r) {
  if (r < tl || tr < l) return 0;                // ไม่ทับกันเลย: คืน identity
  if (l <= tl && tr <= r) return t[v];           // อยู่ข้างในทั้งก้อน: ใช้ค่าที่เก็บไว้
  int tm = (tl + tr) / 2;                        // ทับกันบางส่วน: ถามลูกทั้งสอง
  return query(2 * v, tl, tm, l, r) + query(2 * v + 1, tm + 1, tr, l, r);
}

int main() {
  ios::sync_with_stdio(false);
  cin.tie(nullptr);
  int q;
  cin >> n >> q;
  a.assign(n + 1, 0);
  t.assign(4 * n, 0);
  for (int i = 1; i <= n; i++) cin >> a[i];
  build(1, 1, n);
  while (q--) {
    int type;
    cin >> type;
    if (type == 1) {                 // 1 i x : a[i] = x
      int i; long long x;
      cin >> i >> x;
      update(1, 1, n, i, x);
    } else {                         // 2 l r : ผลรวม a[l..r]
      int l, r;
      cin >> l >> r;
      cout << query(1, 1, n, l, r) << '\n';
    }
  }
}`;

const at = lineFinder(code, 'segment tree');
const L = (() => {
  const build = at('void build(int v, int tl, int tr)');
  const update = at('void update(int v, int tl, int tr, int pos, long long x)');
  const query = at('long long query(int v, int tl, int tr, int l, int r)');
  const mainFn = at('int main()');
  const loop = at('while (q--)', mainFn);
  return {
    assign: at('t.assign(4 * n, 0);', mainFn),
    buildCall: at('build(1, 1, n);', mainFn),
    buildSig: build,
    buildLeaf: at('if (tl == tr) { t[v] = a[tl]; return; }', build),
    buildTm: at('int tm = (tl + tr) / 2;', build),
    buildLeft: at('build(2 * v, tl, tm);', build),
    buildRight: at('build(2 * v + 1, tm + 1, tr);', build),
    buildMerge: at('t[v] = t[2 * v] + t[2 * v + 1];', build),
    typeIs1: at('if (type == 1)', loop),
    updateCall: at('update(1, 1, n, i, x);', loop),
    updateSig: update,
    updateLeaf: at('if (tl == tr) { t[v] = x; return; }', update),
    updateTm: at('int tm = (tl + tr) / 2;', update),
    updateLeft: at('if (pos <= tm) update(2 * v, tl, tm, pos, x);', update),
    updateRight: at('else update(2 * v + 1, tm + 1, tr, pos, x);', update),
    updateMerge: at('t[v] = t[2 * v] + t[2 * v + 1];', update),
    queryElse: at('} else {', loop),
    queryCall: at("cout << query(1, 1, n, l, r) << '\\n';", loop),
    querySig: query,
    queryOut: at('if (r < tl || tr < l) return 0;', query),
    queryIn: at('if (l <= tl && tr <= r) return t[v];', query),
    queryTm: at('int tm = (tl + tr) / 2;', query),
    queryRet: at('return query(2 * v, tl, tm, l, r) + query(2 * v + 1, tm + 1, tr, l, r);', query),
  };
})();

/** One operation line of the template's input: "1 i x" or "2 l r" (shared with the bottom-up variant). */
export function parseSetSumOp(t: string[], n: number): SegmentOp | string {
  if (t[0] === '1') {
    const i = t.length === 3 ? int(t[1], 1, n) : null;
    const x = t.length === 3 ? int(t[2], TREE_LIMITS.value.min, TREE_LIMITS.value.max) : null;
    if (i === null || x === null) return `"1 i x" needs 1 ≤ i ≤ n = ${n} and x from ${TREE_LIMITS.value.min} to ${TREE_LIMITS.value.max}.`;
    return { kind: 'set', i, x };
  }
  if (t[0] === '2') {
    const l = t.length === 3 ? int(t[1], 1, n) : null;
    const r = t.length === 3 ? int(t[2], 1, n) : null;
    if (l === null || r === null || l > r) return `"2 l r" needs 1 ≤ l ≤ r ≤ n = ${n}.`;
    return { kind: 'sum', l, r };
  }
  return 'Each operation starts with 1 (a[i] = x) or 2 (sum of a[l..r]).';
}

function parse(text: string, options: Options) {
  return parseTreeInput<SegmentOp>(text, options, parseSetSumOp);
}

function trace(input: SegmentInput): Step<SegView>[] {
  const { n, a, ops, build } = input;
  const sim = new SegSim({ n, valueName: 't' });
  const { value: t, built, state, stack } = sim;
  const span = (tl: number, tr: number) => (tl === tr ? `[${tl}]` : `[${tl}, ${tr}]`);

  /** build(v, tl, tr); `site` lights the line that called it. */
  const buildRec = (v: number, tl: number, tr: number, site: number[]) => {
    stack.push(`build(${v}, ${tl}, ${tr})`);
    const show = (line: number[], narration: string, extra: Step<SegView>['vars']) =>
      sim.emit(line, narration, { v, tl, tr, ...extra }, { active: v, label: 'build' });
    if (tl === tr) {
      t[v] = a[tl - 1];
      built[v] = true;
      state[v] = 'changed';
      show([...site, L.buildSig, L.buildLeaf], `build(${v}, ${tl}, ${tr}): ช่วงยาว 1 เป็นใบ จึง t[${v}] = a[${tl}] = ${t[v]} แล้ว return`, {});
      state[v] = 'idle';
      stack.pop();
      return;
    }
    const tm = Math.floor((tl + tr) / 2);
    state[v] = 'partial';
    show(
      [...site, L.buildSig, L.buildLeaf, L.buildTm],
      `build(${v}, ${tl}, ${tr}): ช่วง ${span(tl, tr)} ยาวกว่า 1 ยังไม่ใช่ใบ แบ่งครึ่งที่ tm = ${tm} สร้างลูกซ้าย ${span(tl, tm)} ก่อน แล้วค่อยลูกขวา ${span(tm + 1, tr)}`,
      { tm },
    );
    buildRec(2 * v, tl, tm, [L.buildLeft]);
    buildRec(2 * v + 1, tm + 1, tr, [L.buildRight]);
    t[v] = t[2 * v] + t[2 * v + 1];
    built[v] = true;
    state[v] = 'changed';
    show([L.buildMerge], `ลูกทั้งสองเสร็จแล้ว merge: t[${v}] = t[${2 * v}] + t[${2 * v + 1}] = ${t[2 * v]} + ${t[2 * v + 1]} = ${t[v]} (ผลรวมของช่วง ${span(tl, tr)})`, { tm });
    state[v] = 'idle';
    stack.pop();
  };

  sim.emit(
    [L.assign],
    `เตรียมอาเรย์ t ขนาด 4n = ${4 * n} ให้เป็น 0 หมด (วาดเฉพาะโหนดที่ใช้จริง) ต้นไม้ยังว่าง เส้นประคือโหนดที่ยังไม่ได้ build`,
    { n },
    { label: 'start' },
  );
  if (build === 'steps') {
    buildRec(1, 1, n, [L.buildCall]);
  } else {
    // Same values the recursion produces, without the steps in between.
    const go = (v: number, tl: number, tr: number): number => {
      if (tl === tr) t[v] = a[tl - 1];
      else {
        const tm = Math.floor((tl + tr) / 2);
        t[v] = go(2 * v, tl, tm) + go(2 * v + 1, tm + 1, tr);
      }
      built[v] = true;
      state[v] = 'idle';
      return t[v];
    };
    go(1, 1, n);
    sim.emit(
      [L.buildCall],
      `build(1, 1, n) สร้างทั้งต้นไม้: ใบเก็บ a[i] ส่วนโหนดข้างบนเก็บผลรวมของช่วงตัวเอง (ข้ามขั้นสร้างไป เลือก "Step through the build" ถ้าอยากดูทีละก้าว) ราก t[1] = ${t[1]}`,
      { n },
      { label: 'built' },
    );
  }

  for (const op of ops) {
    sim.resetStates();
    if (op.kind === 'set') {
      const label = `1 ${op.i} ${op.x}`;
      const range: [number, number] = [op.i, op.i];
      const updateRec = (v: number, tl: number, tr: number, site: number[]) => {
        stack.push(`update(${v}, ${tl}, ${tr})`);
        const show = (line: number[], narration: string, extra: Step<SegView>['vars']) =>
          sim.emit(line, narration, { v, tl, tr, pos: op.i, x: op.x, ...extra }, { active: v, range, label });
        if (tl === tr) {
          t[v] = op.x;
          state[v] = 'changed';
          show([...site, L.updateSig, L.updateLeaf], `${tl === 1 && tr === n && n === 1 ? `${label}: ` : ''}ถึงใบ ${span(tl, tr)} ของ pos = ${op.i} แล้ว: t[${v}] = x = ${op.x}`, {});
          stack.pop();
          return;
        }
        const tm = Math.floor((tl + tr) / 2);
        const goLeft = op.i <= tm;
        state[v] = 'partial';
        show(
          [...site, L.updateSig, L.updateLeaf, L.updateTm, L.updateLeft, ...(goLeft ? [] : [L.updateRight])],
          `${v === 1 ? `${label} คือ a[${op.i}] = ${op.x}: ` : ''}update(${v}, ${tl}, ${tr}): ช่วง ${span(tl, tr)} tm = ${tm} pos = ${op.i} ${goLeft ? `≤ ${tm}` : `> ${tm}`} จึงเดินไปลูก${goLeft ? 'ซ้าย' : 'ขวา'} ${goLeft ? span(tl, tm) : span(tm + 1, tr)} ทางเดียว`,
          { tm },
        );
        if (goLeft) updateRec(2 * v, tl, tm, [L.updateLeft]);
        else updateRec(2 * v + 1, tm + 1, tr, [L.updateRight]);
        const before = t[v];
        t[v] = t[2 * v] + t[2 * v + 1];
        state[v] = 'changed';
        show(
          [L.updateMerge],
          `ลูกเปลี่ยนแล้ว พ่อต้องคิดใหม่: t[${v}] = t[${2 * v}] + t[${2 * v + 1}] = ${t[2 * v]} + ${t[2 * v + 1]} = ${t[v]} (เดิม ${before})`,
          { tm },
        );
        stack.pop();
      };
      updateRec(1, 1, n, [L.typeIs1, L.updateCall]);
    } else {
      const label = `2 ${op.l} ${op.r}`;
      const range: [number, number] = [op.l, op.r];
      const queryRec = (v: number, tl: number, tr: number, site: number[]): number => {
        stack.push(`query(${v}, ${tl}, ${tr})`);
        const show = (line: number[], narration: string, extra: Step<SegView>['vars']) =>
          sim.emit(line, narration, { v, tl, tr, l: op.l, r: op.r, ...extra }, { active: v, range, label });
        const intro = v === 1 ? `${label}: ถามผลรวม a[${op.l}..${op.r}] ` : '';
        if (op.r < tl || tr < op.l) {
          state[v] = 'prune';
          show(
            [...site, L.querySig, L.queryOut],
            `${intro}query(${v}, ${tl}, ${tr}): ช่วง ${span(tl, tr)} ไม่ทับ [${op.l}, ${op.r}] เลย คืน 0 (identity ของผลรวม) ไม่ต้องลงไปต่อ`,
            { return: 0 },
          );
          stack.pop();
          return 0;
        }
        if (op.l <= tl && tr <= op.r) {
          state[v] = 'cover';
          show(
            [...site, L.querySig, L.queryOut, L.queryIn],
            `${intro}query(${v}, ${tl}, ${tr}): ช่วง ${span(tl, tr)} อยู่ข้างใน [${op.l}, ${op.r}] ทั้งก้อน คืนค่าที่เก็บไว้ t[${v}] = ${t[v]} ได้เลย ไม่ต้องลงไปถึงใบ`,
            { return: t[v] },
          );
          stack.pop();
          return t[v];
        }
        const tm = Math.floor((tl + tr) / 2);
        state[v] = 'partial';
        show(
          [...site, L.querySig, L.queryOut, L.queryIn, L.queryTm],
          `${intro}query(${v}, ${tl}, ${tr}): ช่วง ${span(tl, tr)} ทับ [${op.l}, ${op.r}] บางส่วน แบ่งที่ tm = ${tm} ถามลูกซ้าย ${span(tl, tm)} กับลูกขวา ${span(tm + 1, tr)} แล้วเอามารวมกัน`,
          { tm },
        );
        const left = queryRec(2 * v, tl, tm, [L.queryRet]);
        const right = queryRec(2 * v + 1, tm + 1, tr, [L.queryRet]);
        show(
          [L.queryRet],
          `ลูกทั้งสองตอบแล้ว: query(${v}, ${tl}, ${tr}) = ${left} + ${right} = ${left + right}`,
          { tm, return: left + right },
        );
        stack.pop();
        return left + right;
      };
      const answer = queryRec(1, 1, n, [L.typeIs1, L.queryElse, L.queryCall]);
      sim.emit(
        [L.queryCall],
        `main พิมพ์คำตอบของ ${label}: ผลรวม a[${op.l}..${op.r}] = ${answer}`,
        { l: op.l, r: op.r, output: answer },
        { range, label, result: answer },
      );
    }
  }
  return sim.steps;
}

const segmentTree: AlgorithmModule<SegmentInput, SegView> = {
  code,
  inputFormat: `${TREE_INPUT_FORMAT}"1 i x" sets a[i] = x (x from -99 to 99), "2 l r" asks the sum of a[l..r] (1 ≤ l ≤ r ≤ n). The same input as the lesson's template.`,
  options: [BUILD_OPTION],
  examples: [
    { name: 'The lesson: query [2, 6], update a[3], query again', input: '8 4\n5 3 8 6 2 7 4 1\n2 2 6\n1 3 1\n2 2 6\n2 1 8' },
    { name: 'Step through the build (n = 6)', input: '6 2\n4 7 2 7 1 7\n2 2 5\n1 4 3', options: { build: 'steps' } },
    { name: 'Uneven tree: n = 11', input: '11 3\n3 -1 4 1 -5 9 2 -6 5 3 -5\n2 3 9\n1 7 -8\n2 5 11' },
  ],
  parse,
  trace,
  Renderer: SegmentTreeRenderer,
};

export default segmentTree;
