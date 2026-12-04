import type { AlgorithmModule, Options, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import SegmentTreeRenderer, { type SegView } from '../../renderers/advanced-trees/SegmentTreeRenderer';
import { SegSim } from './segSim';
import { BUILD_OPTION, int, parseTreeInput, TREE_INPUT_FORMAT, TREE_LIMITS, type TreeInput } from './treeInput';

export type { SegView };

export type LazyOp = { kind: 'add'; l: number; r: number; x: number } | { kind: 'min'; l: number; r: number };
export type LazyInput = TreeInput<LazyOp>;

// Copied verbatim from CP-Author/lessons/advanced/03-segment-tree/lazy-propagation.md, the C++ block of
// "Template: บวกทั้งช่วง + ค่าน้อยสุดของช่วง" (including main). Nothing is changed.
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

int n;
vector<long long> a, mn, lz;   // mn = ค่าน้อยสุดของช่วง, lz = ค่าที่ยังค้างบวกให้ลูก

// บวก x ให้ทั้งช่วงของโหนด v: แก้ค่าของ v ทันที แล้วจดว่าลูกยังค้างอยู่
void applyAdd(int v, long long x) {
  mn[v] += x;      // ทุกตัวในช่วงบวก x  ค่าน้อยสุดก็บวก x
  lz[v] += x;
}

// ก่อนจะลงไปหาลูก ต้องส่งของที่ค้างลงไปก่อน
void push(int v) {
  if (lz[v] != 0) {
    applyAdd(2 * v, lz[v]);
    applyAdd(2 * v + 1, lz[v]);
    lz[v] = 0;
  }
}

void build(int v, int tl, int tr) {
  if (tl == tr) { mn[v] = a[tl]; return; }
  int tm = (tl + tr) / 2;
  build(2 * v, tl, tm);
  build(2 * v + 1, tm + 1, tr);
  mn[v] = min(mn[2 * v], mn[2 * v + 1]);
}

// บวก x ให้ a[l..r]
void update(int v, int tl, int tr, int l, int r, long long x) {
  if (r < tl || tr < l) return;
  if (l <= tl && tr <= r) { applyAdd(v, x); return; }  // คลุมทั้งก้อน: จดไว้แล้วหยุด
  push(v);
  int tm = (tl + tr) / 2;
  update(2 * v, tl, tm, l, r, x);
  update(2 * v + 1, tm + 1, tr, l, r, x);
  mn[v] = min(mn[2 * v], mn[2 * v + 1]);
}

// ค่าน้อยสุดของ a[l..r]
long long query(int v, int tl, int tr, int l, int r) {
  if (r < tl || tr < l) return LLONG_MAX;
  if (l <= tl && tr <= r) return mn[v];
  push(v);                                            // ห้ามลืม: ลูกยังไม่ได้รับของที่ค้าง
  int tm = (tl + tr) / 2;
  return min(query(2 * v, tl, tm, l, r), query(2 * v + 1, tm + 1, tr, l, r));
}

int main() {
  ios::sync_with_stdio(false);
  cin.tie(nullptr);
  int q;
  cin >> n >> q;
  a.assign(n + 1, 0);
  mn.assign(4 * n, 0);
  lz.assign(4 * n, 0);
  for (int i = 1; i <= n; i++) cin >> a[i];
  build(1, 1, n);
  while (q--) {
    int type, l, r;
    cin >> type >> l >> r;
    if (type == 1) {                 // 1 l r x : บวก x ให้ a[l..r]
      long long x;
      cin >> x;
      update(1, 1, n, l, r, x);
    } else {                         // 2 l r : ค่าน้อยสุดของ a[l..r]
      cout << query(1, 1, n, l, r) << '\n';
    }
  }
}`;

const at = lineFinder(code, 'lazy propagation');
const L = (() => {
  const applyAdd = at('void applyAdd(int v, long long x)');
  const push = at('void push(int v)');
  const build = at('void build(int v, int tl, int tr)');
  const update = at('void update(int v, int tl, int tr, int l, int r, long long x)');
  const query = at('long long query(int v, int tl, int tr, int l, int r)');
  const mainFn = at('int main()');
  const loop = at('while (q--)', mainFn);
  return {
    assign: at('mn.assign(4 * n, 0);', mainFn),
    assignLz: at('lz.assign(4 * n, 0);', mainFn),
    buildCall: at('build(1, 1, n);', mainFn),
    applySig: applyAdd,
    applyMn: at('mn[v] += x;', applyAdd),
    applyLz: at('lz[v] += x;', applyAdd),
    pushSig: push,
    pushIf: at('if (lz[v] != 0) {', push),
    pushLeft: at('applyAdd(2 * v, lz[v]);', push),
    pushRight: at('applyAdd(2 * v + 1, lz[v]);', push),
    pushClear: at('lz[v] = 0;', push),
    buildSig: build,
    buildLeaf: at('if (tl == tr) { mn[v] = a[tl]; return; }', build),
    buildTm: at('int tm = (tl + tr) / 2;', build),
    buildLeft: at('build(2 * v, tl, tm);', build),
    buildRight: at('build(2 * v + 1, tm + 1, tr);', build),
    buildMerge: at('mn[v] = min(mn[2 * v], mn[2 * v + 1]);', build),
    typeIs1: at('if (type == 1)', loop),
    updateCall: at('update(1, 1, n, l, r, x);', loop),
    updateSig: update,
    updateOut: at('if (r < tl || tr < l) return;', update),
    updateIn: at('if (l <= tl && tr <= r) { applyAdd(v, x); return; }', update),
    updatePush: at('push(v);', update),
    updateTm: at('int tm = (tl + tr) / 2;', update),
    updateLeft: at('update(2 * v, tl, tm, l, r, x);', update),
    updateRight: at('update(2 * v + 1, tm + 1, tr, l, r, x);', update),
    updateMerge: at('mn[v] = min(mn[2 * v], mn[2 * v + 1]);', update),
    queryElse: at('} else {', loop),
    queryCall: at("cout << query(1, 1, n, l, r) << '\\n';", loop),
    querySig: query,
    queryOut: at('if (r < tl || tr < l) return LLONG_MAX;', query),
    queryIn: at('if (l <= tl && tr <= r) return mn[v];', query),
    queryPush: at('push(v);', query),
    queryTm: at('int tm = (tl + tr) / 2;', query),
    queryRet: at('return min(query(2 * v, tl, tm, l, r), query(2 * v + 1, tm + 1, tr, l, r));', query),
  };
})();

function parse(text: string, options: Options) {
  return parseTreeInput<LazyOp>(text, options, (t, n) => {
    if (t[0] === '1') {
      const l = t.length === 4 ? int(t[1], 1, n) : null;
      const r = t.length === 4 ? int(t[2], 1, n) : null;
      const x = t.length === 4 ? int(t[3], TREE_LIMITS.value.min, TREE_LIMITS.value.max) : null;
      if (l === null || r === null || x === null || l > r) {
        return `"1 l r x" needs 1 ≤ l ≤ r ≤ n = ${n} and x from ${TREE_LIMITS.value.min} to ${TREE_LIMITS.value.max}.`;
      }
      return { kind: 'add', l, r, x };
    }
    if (t[0] === '2') {
      const l = t.length === 3 ? int(t[1], 1, n) : null;
      const r = t.length === 3 ? int(t[2], 1, n) : null;
      if (l === null || r === null || l > r) return `"2 l r" needs 1 ≤ l ≤ r ≤ n = ${n}.`;
      return { kind: 'min', l, r };
    }
    return 'Each operation starts with 1 (add x to a[l..r]) or 2 (minimum of a[l..r]).';
  });
}

const show = (x: number): string => (x === Infinity ? 'LLONG_MAX' : String(x));

function trace(input: LazyInput): Step<SegView>[] {
  const { n, a, ops, build } = input;
  const real = [...a];
  const sim = new SegSim({ n, valueName: 'mn', lazyName: 'lz', actual: () => [...real] });
  const { value: mn, lazy: lz, built, state, stack } = sim;
  const span = (tl: number, tr: number) => (tl === tr ? `[${tl}]` : `[${tl}, ${tr}]`);

  const buildRec = (v: number, tl: number, tr: number, site: number[]) => {
    stack.push(`build(${v}, ${tl}, ${tr})`);
    const emit = (line: number[], narration: string, extra: Step<SegView>['vars']) =>
      sim.emit(line, narration, { v, tl, tr, ...extra }, { active: v, label: 'build' });
    if (tl === tr) {
      mn[v] = a[tl - 1];
      built[v] = true;
      state[v] = 'changed';
      emit([...site, L.buildSig, L.buildLeaf], `build(${v}, ${tl}, ${tr}): ช่วงยาว 1 เป็นใบ จึง mn[${v}] = a[${tl}] = ${mn[v]} แล้ว return`, {});
      state[v] = 'idle';
      stack.pop();
      return;
    }
    const tm = Math.floor((tl + tr) / 2);
    state[v] = 'partial';
    emit(
      [...site, L.buildSig, L.buildLeaf, L.buildTm],
      `build(${v}, ${tl}, ${tr}): ช่วง ${span(tl, tr)} ยังไม่ใช่ใบ แบ่งครึ่งที่ tm = ${tm} สร้างลูกซ้ายก่อน แล้วค่อยลูกขวา`,
      { tm },
    );
    buildRec(2 * v, tl, tm, [L.buildLeft]);
    buildRec(2 * v + 1, tm + 1, tr, [L.buildRight]);
    mn[v] = Math.min(mn[2 * v], mn[2 * v + 1]);
    built[v] = true;
    state[v] = 'changed';
    emit([L.buildMerge], `ลูกทั้งสองเสร็จแล้ว: mn[${v}] = min(mn[${2 * v}], mn[${2 * v + 1}]) = min(${mn[2 * v]}, ${mn[2 * v + 1]}) = ${mn[v]}`, { tm });
    state[v] = 'idle';
    stack.pop();
  };

  /** push(v) as called from update / query: ships the tag of v to both children, if it has one. */
  const pushDown = (v: number, tl: number, tr: number, site: number, label: string, range: [number, number], extra: Step<SegView>['vars']) => {
    const tag = lz[v];
    const base = { v, tl, tr, ...extra };
    if (tag === 0) {
      sim.emit(
        [site, L.pushSig, L.pushIf],
        `push(${v}): lz[${v}] = 0 ไม่มีงานค้างให้ส่ง เงื่อนไข lz[v] != 0 เป็นเท็จ ข้ามไปเลย (แต่ก็ต้องเรียก push ทุกครั้งก่อนลงหาลูก)`,
        base,
        { active: v, range, label },
      );
      return;
    }
    mn[2 * v] += tag;
    lz[2 * v] += tag;
    mn[2 * v + 1] += tag;
    lz[2 * v + 1] += tag;
    lz[v] = 0;
    state[2 * v] = 'changed';
    state[2 * v + 1] = 'changed';
    sim.emit(
      [site, L.pushSig, L.pushIf, L.pushLeft, L.pushRight, L.pushClear, L.applySig, L.applyMn, L.applyLz],
      `push(${v}): lz[${v}] = ${tag} ค้างอยู่ จึงส่งลงไปให้ลูกทั้งสองด้วย applyAdd: mn[${2 * v}] และ mn[${2 * v + 1}] บวก ${tag} ป้ายของลูกก็บวก ${tag} (ลูกจะได้ส่งต่อให้หลานทีหลัง) แล้วล้างป้ายของ ${v} เป็น 0`,
      base,
      { active: v, range, label, pushed: { from: v, to: [2 * v, 2 * v + 1], amount: tag } },
    );
  };

  sim.emit(
    [L.assign, L.assignLz],
    `เตรียมอาเรย์ mn กับ lz ขนาด 4n = ${4 * n} ให้เป็น 0 หมด (วาดเฉพาะโหนดที่ใช้จริง) แถว "actual a[i]" ใต้ต้นไม้คืออาเรย์จริงที่ต้นไม้นี้แทนอยู่ ไม่ได้อยู่ในโค้ด เอาไว้เทียบว่าโหนดไหนยังเก่าอยู่`,
    { n },
    { label: 'start' },
  );
  if (build === 'steps') {
    buildRec(1, 1, n, [L.buildCall]);
  } else {
    const go = (v: number, tl: number, tr: number): number => {
      if (tl === tr) mn[v] = a[tl - 1];
      else {
        const tm = Math.floor((tl + tr) / 2);
        mn[v] = Math.min(go(2 * v, tl, tm), go(2 * v + 1, tm + 1, tr));
      }
      built[v] = true;
      state[v] = 'idle';
      return mn[v];
    };
    go(1, 1, n);
    sim.emit(
      [L.buildCall],
      `build(1, 1, n) สร้างทั้งต้นไม้: ใบเก็บ a[i] ส่วนโหนดข้างบนเก็บค่าน้อยสุดของช่วงตัวเอง ป้าย lz ทุกตัวยังเป็น 0 (ข้ามขั้นสร้างไป เลือก "Step through the build" ถ้าอยากดูทีละก้าว) ราก mn[1] = ${mn[1]}`,
      { n },
      { label: 'built' },
    );
  }

  for (const op of ops) {
    sim.resetStates();
    const range: [number, number] = [op.l, op.r];
    if (op.kind === 'add') {
      const label = `1 ${op.l} ${op.r} ${op.x}`;
      for (let i = op.l; i <= op.r; i++) real[i - 1] += op.x;
      const updateRec = (v: number, tl: number, tr: number, site: number[]) => {
        stack.push(`update(${v}, ${tl}, ${tr})`);
        const base = { v, tl, tr, l: op.l, r: op.r, x: op.x };
        const intro = v === 1 ? `${label}: บวก ${op.x} ให้ a[${op.l}..${op.r}] ` : '';
        if (op.r < tl || tr < op.l) {
          state[v] = 'prune';
          sim.emit([...site, L.updateSig, L.updateOut], `${intro}update(${v}, ${tl}, ${tr}): ช่วง ${span(tl, tr)} ไม่ทับ [${op.l}, ${op.r}] เลย return ไม่ทำอะไร`, base, { active: v, range, label });
          stack.pop();
          return;
        }
        if (op.l <= tl && tr <= op.r) {
          mn[v] += op.x;
          lz[v] += op.x;
          state[v] = 'cover';
          sim.emit(
            [...site, L.updateSig, L.updateOut, L.updateIn, L.applySig, L.applyMn, L.applyLz],
            `${intro}update(${v}, ${tl}, ${tr}): ช่วง ${span(tl, tr)} อยู่ข้างใน [${op.l}, ${op.r}] ทั้งก้อน applyAdd(${v}, ${op.x}): mn[${v}] เป็น ${mn[v]} และจดป้าย lz[${v}] = ${lz[v]} ไว้ให้ลูก แล้วหยุด ไม่ลงไปต่อ`,
            base,
            { active: v, range, label },
          );
          stack.pop();
          return;
        }
        state[v] = 'partial';
        sim.emit(
          [...site, L.updateSig, L.updateOut, L.updateIn],
          `${intro}update(${v}, ${tl}, ${tr}): ช่วง ${span(tl, tr)} ทับ [${op.l}, ${op.r}] บางส่วน ต้องลงไปหาลูก แต่ก่อนลงต้อง push(${v}) ก่อน`,
          base,
          { active: v, range, label },
        );
        const tm = Math.floor((tl + tr) / 2);
        pushDown(v, tl, tr, L.updatePush, label, range, { ...base, tm });
        sim.emit([L.updateTm, L.updateLeft], `tm = ${tm} ลงไปลูกซ้าย ${span(tl, tm)} ก่อน`, { ...base, tm }, { active: v, range, label });
        updateRec(2 * v, tl, tm, [L.updateLeft]);
        sim.emit([L.updateRight], `ลูกซ้ายเสร็จแล้ว ต่อไปลูกขวา ${span(tm + 1, tr)}`, { ...base, tm }, { active: v, range, label });
        updateRec(2 * v + 1, tm + 1, tr, [L.updateRight]);
        const before = mn[v];
        mn[v] = Math.min(mn[2 * v], mn[2 * v + 1]);
        state[v] = 'changed';
        sim.emit(
          [L.updateMerge],
          `ลูกทั้งสองเสร็จแล้ว คิดค่าของ ${v} ใหม่: mn[${v}] = min(mn[${2 * v}], mn[${2 * v + 1}]) = min(${mn[2 * v]}, ${mn[2 * v + 1]}) = ${mn[v]} (เดิม ${before})`,
          { ...base, tm },
          { active: v, range, label },
        );
        stack.pop();
      };
      updateRec(1, 1, n, [L.typeIs1, L.updateCall]);
    } else {
      const label = `2 ${op.l} ${op.r}`;
      const queryRec = (v: number, tl: number, tr: number, site: number[]): number => {
        stack.push(`query(${v}, ${tl}, ${tr})`);
        const base = { v, tl, tr, l: op.l, r: op.r };
        const intro = v === 1 ? `${label}: ถามค่าน้อยสุดของ a[${op.l}..${op.r}] ` : '';
        if (op.r < tl || tr < op.l) {
          state[v] = 'prune';
          sim.emit(
            [...site, L.querySig, L.queryOut],
            `${intro}query(${v}, ${tl}, ${tr}): ช่วง ${span(tl, tr)} ไม่ทับ [${op.l}, ${op.r}] เลย คืน LLONG_MAX (identity ของ min: ใหญ่กว่าทุกค่า จึงไม่มีวันชนะ)`,
            { ...base, return: Infinity },
            { active: v, range, label },
          );
          stack.pop();
          return Infinity;
        }
        if (op.l <= tl && tr <= op.r) {
          state[v] = 'cover';
          sim.emit(
            [...site, L.querySig, L.queryOut, L.queryIn],
            `${intro}query(${v}, ${tl}, ${tr}): ช่วง ${span(tl, tr)} อยู่ข้างใน [${op.l}, ${op.r}] ทั้งก้อน คืน mn[${v}] = ${mn[v]} ค่านี้ถูกต้องเสมอ (รวมงานที่ส่งมาถึงโหนดนี้แล้ว)`,
            { ...base, return: mn[v] },
            { active: v, range, label },
          );
          stack.pop();
          return mn[v];
        }
        state[v] = 'partial';
        sim.emit(
          [...site, L.querySig, L.queryOut, L.queryIn],
          `${intro}query(${v}, ${tl}, ${tr}): ช่วง ${span(tl, tr)} ทับ [${op.l}, ${op.r}] บางส่วน ต้องลงไปอ่านลูก แต่ลูกอาจยังเป็นค่าเก่า จึงต้อง push(${v}) ก่อน`,
          base,
          { active: v, range, label },
        );
        const tm = Math.floor((tl + tr) / 2);
        pushDown(v, tl, tr, L.queryPush, label, range, { ...base, tm });
        const left = queryRec(2 * v, tl, tm, [L.queryRet]);
        const right = queryRec(2 * v + 1, tm + 1, tr, [L.queryRet]);
        sim.emit(
          [L.queryTm, L.queryRet],
          `tm = ${tm} ลูกทั้งสองตอบแล้ว: query(${v}, ${tl}, ${tr}) = min(${show(left)}, ${show(right)}) = ${show(Math.min(left, right))}`,
          { ...base, tm, return: Math.min(left, right) },
          { active: v, range, label },
        );
        stack.pop();
        return Math.min(left, right);
      };
      const answer = queryRec(1, 1, n, [L.typeIs1, L.queryElse, L.queryCall]);
      sim.emit(
        [L.queryCall],
        `main พิมพ์คำตอบของ ${label}: ค่าน้อยสุดของ a[${op.l}..${op.r}] = ${answer}`,
        { l: op.l, r: op.r, output: answer },
        { range, label, result: answer },
      );
    }
  }
  return sim.steps;
}

const lazyPropagation: AlgorithmModule<LazyInput, SegView> = {
  code,
  inputFormat: `${TREE_INPUT_FORMAT}"1 l r x" adds x to a[l..r] (x from -99 to 99), "2 l r" asks the minimum of a[l..r] (1 ≤ l ≤ r ≤ n). The same input as the lesson's template.`,
  options: [BUILD_OPTION],
  examples: [
    { name: 'The lesson: add 5 to [1, 6], then query [3, 5]', input: '8 3\n3 1 4 1 5 9 2 6\n1 1 6 5\n2 3 5\n2 1 8' },
    { name: 'Step through the build (n = 4)', input: '4 3\n2 7 1 8\n1 1 4 3\n2 2 3\n2 1 4', options: { build: 'steps' } },
    { name: 'Overlapping adds, 12 elements', input: '12 3\n5 3 8 6 2 7 4 1 9 3 6 2\n1 2 9 4\n1 5 12 -6\n2 4 10' },
  ],
  parse,
  trace,
  Renderer: SegmentTreeRenderer,
};

export default lazyPropagation;
