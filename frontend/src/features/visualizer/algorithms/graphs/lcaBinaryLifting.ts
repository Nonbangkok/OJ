import type { AlgorithmModule, ParseError, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { arrayVar, matrixVar } from '../../varShapes';
import { byLine, lineCountError, parseIntStrict, splitLines, tokens } from '../../parseUtil';
import RootedTreeRenderer, { type RootedNodeState, type RootedTreeView } from '../../renderers/graphs/RootedTreeRenderer';
import { TREE_MAX_N, parentsOf, readTreeEdges, treeAdj, treeView, withUnusedZero, type TreeEdge } from './treeInput';

export interface LcaInput {
  n: number;
  edges: TreeEdge[];
  queries: { u: number; v: number }[];
}

const MAX_QUERIES = 4;

// Copied verbatim from CP-Author/lessons/intermediate/07-trees/lca.md, "Template". No change: LOG stays 18 as in the lesson
// (2^18 covers depths up to 2 * 10^5), so the trace groups the k iterations that cannot matter on a small tree.
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

const int LOG = 18;  // 2^18 = 262144 มากกว่าความลึกที่เป็นไปได้ (N <= 2*10^5)
int n;
vector<vector<int>> adj;
vector<int> depth_;
vector<vector<int>> up;  // up[k][v] = บรรพบุรุษชั้นที่ 2^k ของ v (ทะลุรากแล้วติดอยู่ที่ราก)

void build(int root) {
  depth_.assign(n + 1, 0);
  up.assign(LOG, vector<int>(n + 1, root));
  vector<bool> seen(n + 1, false);
  vector<int> order = {root};          // BFS: เจอพ่อก่อนลูกเสมอ
  seen[root] = true;
  for (int i = 0; i < (int)order.size(); i++) {
    int u = order[i];
    for (int v : adj[u])
      if (!seen[v]) {
        seen[v] = true;
        up[0][v] = u;
        depth_[v] = depth_[u] + 1;
        order.push_back(v);
      }
  }
  for (int k = 1; k < LOG; k++)        // กระโดด 2^k = กระโดด 2^(k-1) สองครั้ง
    for (int v = 1; v <= n; v++) up[k][v] = up[k - 1][up[k - 1][v]];
}

int lca(int u, int v) {
  if (depth_[u] < depth_[v]) swap(u, v);   // ให้ u อยู่ลึกกว่า (หรือเท่ากัน)
  int diff = depth_[u] - depth_[v];
  for (int k = 0; k < LOG; k++)            // 1) ยก u ขึ้น diff ชั้น ตามบิตของ diff
    if (diff >> k & 1) u = up[k][u];
  if (u == v) return u;                    // v เป็นบรรพบุรุษของ u อยู่แล้ว
  for (int k = LOG - 1; k >= 0; k--)       // 2) ยกทั้งคู่ จากก้าวใหญ่ไปก้าวเล็ก
    if (up[k][u] != up[k][v]) {            //    ขยับเฉพาะเมื่อยังไม่เจอกัน
      u = up[k][u];
      v = up[k][v];
    }
  return up[0][u];                         // u, v เป็นลูกของ LCA คนละกิ่งพอดี
}

int main() {
  ios::sync_with_stdio(false);
  cin.tie(nullptr);
  int q;
  cin >> n >> q;
  adj.resize(n + 1);
  for (int i = 0; i < n - 1; i++) {
    int u, v;
    cin >> u >> v;
    adj[u].push_back(v);
    adj[v].push_back(u);
  }
  build(1);
  while (q--) {
    int u, v;
    cin >> u >> v;
    int w = lca(u, v);
    cout << "lca " << w << ", distance " << depth_[u] + depth_[v] - 2 * depth_[w] << '\n';
  }
}`;

const at = lineFinder(code, 'LCA');
const LOG = Number(/const int LOG = (\d+);/.exec(code)?.[1]);
const build = at('void build(int root) {');
const bfsLoop = at('for (int i = 0; i < (int)order.size(); i++) {', build);
const ifNew = at('if (!seen[v]) {', bfsLoop);
const lcaFn = at('int lca(int u, int v) {');
const lift1 = at('for (int k = 0; k < LOG; k++)', lcaFn);
const lift2 = at('for (int k = LOG - 1; k >= 0; k--)', lcaFn);
const ifBoth = at('if (up[k][u] != up[k][v]) {', lift2);
const mainFn = at('int main() {');
const queryLoop = at('while (q--) {', mainFn);
const L = {
  depthAssign: at('depth_.assign(n + 1, 0);', build),
  upAssign: at('up.assign(LOG, vector<int>(n + 1, root));', build),
  seenDecl: at('vector<bool> seen(n + 1, false);', build),
  orderDecl: at('vector<int> order = {root};', build),
  seenRoot: at('seen[root] = true;', build),
  bfsLoop,
  pickU: at('int u = order[i];', bfsLoop),
  forAdj: at('for (int v : adj[u])', bfsLoop),
  ifNew,
  seenSet: at('seen[v] = true;', ifNew),
  up0: at('up[0][v] = u;', ifNew),
  depthSet: at('depth_[v] = depth_[u] + 1;', ifNew),
  orderPush: at('order.push_back(v);', ifNew),
  rowLoop: at('for (int k = 1; k < LOG; k++)', build),
  rowCell: at('for (int v = 1; v <= n; v++) up[k][v] = up[k - 1][up[k - 1][v]];', build),
  callBuild: at('build(1);', mainFn),
  queryLoop,
  readUV: at('cin >> u >> v;', queryLoop),
  callLca: at('int w = lca(u, v);', queryLoop),
  swap: at('if (depth_[u] < depth_[v]) swap(u, v);', lcaFn),
  diff: at('int diff = depth_[u] - depth_[v];', lcaFn),
  lift1,
  liftU: at('if (diff >> k & 1) u = up[k][u];', lift1),
  sameCheck: at('if (u == v) return u;', lcaFn),
  lift2,
  ifBoth,
  jumpU: at('u = up[k][u];', ifBoth),
  jumpV: at('v = up[k][v];', ifBoth),
  ret: at('return up[0][u];', lcaFn),
  print: at('cout << "lca "', queryLoop),
};

const INPUT_FORMAT =
  `First line "n q" (1 to ${TREE_MAX_N} nodes, 0 to ${MAX_QUERIES} queries), then n - 1 lines "u v" (the edges of a tree rooted at node 1), then q lines "u v" (a query each).`;

function parse(text: string) {
  const lines = splitLines(text);
  if (lines.length === 0) return { ok: false as const, errors: [{ line: 1, message: 'Enter "n q" on the first line, then n - 1 edges and q queries.' }] };
  const errors: ParseError[] = [];
  const head = tokens(lines[0]);
  let n: number | null = null;
  let q: number | null = null;
  if (head.length !== 2) {
    errors.push({ line: 1, message: 'The first line must be "n q" (two integers).' });
  } else {
    n = parseIntStrict(head[0], { min: 1, max: TREE_MAX_N });
    q = parseIntStrict(head[1], { min: 0, max: MAX_QUERIES });
    if (n === null) errors.push({ line: 1, message: `n must be an integer between 1 and ${TREE_MAX_N}.` });
    if (q === null) errors.push({ line: 1, message: `q must be an integer between 0 and ${MAX_QUERIES}.` });
  }
  const rows = lines.slice(1);
  const countError = n === null || q === null ? null : lineCountError(n - 1 + q, rows.length, 'edge or query');
  if (countError) errors.push(countError);
  const edgeCount = n === null ? 0 : n - 1;
  const edges = readTreeEdges(rows.slice(0, edgeCount), 2, n ?? 1, errors);
  const queries: LcaInput['queries'] = [];
  rows.slice(edgeCount, edgeCount + (q ?? 0)).forEach((row, i) => {
    const lineNo = edgeCount + i + 2;
    const t = tokens(row);
    const max = n ?? TREE_MAX_N;
    const u = t.length === 2 ? parseIntStrict(t[0], { min: 1, max }) : null;
    const v = t.length === 2 ? parseIntStrict(t[1], { min: 1, max }) : null;
    if (t.length !== 2) errors.push({ line: lineNo, message: 'A query line must be "u v" (two integers).' });
    else if (u === null || v === null) errors.push({ line: lineNo, message: `Both nodes of a query must be from 1 to ${max}.` });
    else queries.push({ u, v });
  });
  if (errors.length > 0 || n === null) return { ok: false as const, errors: byLine(errors) };
  return { ok: true as const, value: { n, edges, queries } };
}

function trace(input: LcaInput): Step<RootedTreeView>[] {
  const { n, edges, queries } = input;
  const adj = treeAdj(n, edges);
  const finalParent = parentsOf(n, adj);
  const root = 1;
  const steps: Step<RootedTreeView>[] = [];

  // The table the lesson's build() ends with, computed up front only to know how many rows matter on this tree.
  const finalUp: number[][] = [finalParent.map((p, v) => (v === root ? root : p))];
  for (let k = 1; k < LOG; k++) finalUp.push(finalUp[k - 1].map((_, v) => (v === 0 ? 0 : finalUp[k - 1][finalUp[k - 1][v]])));
  const allRoot = (k: number): boolean => finalUp[k].slice(1).every((x) => x === root);
  /** First row that is all root; from there on every row is, so those k iterations are shown as one. */
  const k0 = finalUp.findIndex((_, k) => allRoot(k));
  const shownRows = Math.min(LOG, k0 + 1);

  const depth_ = Array<number>(n + 1).fill(0);
  const up: number[][] = Array.from({ length: LOG }, () => Array<number>(n + 1).fill(root));
  const seen = new Set<number>([root]);
  const popped = new Set<number>();
  const order: number[] = [root];
  const treeEdge = new Set<number>();

  /** Climbing from `from` up to `to` along parent pointers: the edges (named by child) it crosses. */
  const climb = (from: number, to: number): number[] => {
    const out: number[] = [];
    for (let x = from; x !== to && x !== root; x = finalParent[x]) out.push(x);
    return out;
  };

  type Ctx = {
    state?: (v: number) => RootedNodeState;
    label: (v: number) => string;
    tag?: (v: number) => string;
    active?: Set<number>;
    caption: string;
    highlight?: [number, number][];
  };
  const push = (line: number[], narration: string, extra: Step<RootedTreeView>['vars'], ctx: Ctx) => {
    const { active = new Set<number>() } = ctx;
    steps.push({
      line,
      narration,
      vars: {
        ...extra,
        depth_: arrayVar(withUnusedZero(depth_)),
        up: matrixVar(
          up.slice(0, shownRows).map((row) => row.slice(1)),
          ctx.highlight,
        ),
      },
      view: treeView(n, {
        parent: finalParent,
        state: ctx.state ?? (() => 'settled'),
        label: ctx.label,
        tag: ctx.tag,
        edge: (child) => (active.has(child) ? 'active' : treeEdge.has(child) ? 'tree' : 'idle'),
        caption: ctx.caption,
      }),
    });
  };

  // main reads the tree, then calls build(1).
  push(
    [L.callBuild],
    'main อ่านต้นไม้เสร็จแล้วเรียก build(1) ตั้งรากที่ 1 เพื่อสร้างตาราง up (บรรพบุรุษชั้นที่ 2^k ของทุกจุด) กับ depth_',
    { root },
    { state: () => 'idle', label: () => '', caption: 'build(1): the tree is still unrooted' },
  );
  push(
    [L.depthAssign, L.upAssign, L.seenDecl, L.orderDecl, L.seenRoot],
    `build: depth_ เริ่มเป็น 0 ทุกจุด up ทุกช่องเริ่มเป็น root = ${root} (ทะลุรากแล้วติดอยู่ที่ราก) แล้วเริ่ม BFS จาก ${root} ซึ่งเจอพ่อก่อนลูกเสมอ`,
    { root },
    {
      state: (v) => (v === root ? 'frontier' : 'idle'),
      label: (v) => (v === root ? '0' : ''),
      caption: 'number under a node = depth_[v]',
    },
  );

  const bfsState = (current: number | null) => (v: number): RootedNodeState =>
    v === current ? 'current' : popped.has(v) ? 'settled' : seen.has(v) ? 'frontier' : 'idle';
  for (let i = 0; i < order.length; i++) {
    const u = order[i];
    const found: number[] = [];
    for (const v of adj[u]) {
      if (seen.has(v)) continue;
      seen.add(v);
      up[0][v] = u;
      depth_[v] = depth_[u] + 1;
      order.push(v);
      treeEdge.add(v);
      found.push(v);
    }
    popped.add(u);
    push(
      found.length > 0
        ? [L.bfsLoop, L.pickU, L.forAdj, L.ifNew, L.seenSet, L.up0, L.depthSet, L.orderPush]
        : [L.bfsLoop, L.pickU, L.forAdj, L.ifNew],
      found.length > 0
        ? `BFS หยิบ u = ${u} ออกจาก order: เพื่อนบ้านที่ยังไม่ seen คือ ${found.join(', ')} ตั้ง up[0][v] = ${u} (พ่อ) และ depth_[v] = depth_[${u}] + 1 = ${depth_[u] + 1} แล้วต่อท้าย order`
        : `BFS หยิบ u = ${u} ออกจาก order: เพื่อนบ้านทุกตัว seen แล้ว (มีแต่พ่อของมัน) ไม่มีลูกให้เพิ่ม`,
      { u },
      {
        state: bfsState(u),
        label: (v) => (seen.has(v) ? String(depth_[v]) : ''),
        active: new Set(found),
        caption: 'number under a node = depth_[v]',
        highlight: found.map((v) => [0, v - 1] as [number, number]),
      },
    );
  }

  // Rows k = 1..k0 one by one; the rest are all root, so they are shown as one step.
  const rowLabel = (k: number) => (v: number) => String(up[k][v]);
  const lastRow = Math.min(k0, LOG - 1);
  for (let k = 1; k <= lastRow; k++) {
    for (let v = 1; v <= n; v++) up[k][v] = up[k - 1][up[k - 1][v]];
    const allRootNow = up[k].slice(1).every((x) => x === root);
    push(
      [L.rowLoop, L.rowCell],
      `สร้างแถว k = ${k}: up[${k}][v] = up[${k - 1}][ up[${k - 1}][v] ] คือกระโดด 2^${k} = ${2 ** k} ชั้นด้วยการกระโดด 2^${k - 1} ชั้นสองครั้ง${allRootNow ? ' ตอนนี้ทุกจุดกระโดดไปติดที่รากหมดแล้ว' : ''}`,
      { k },
      {
        label: rowLabel(k),
        caption: `number under a node = up[${k}][v]`,
        highlight: Array.from({ length: n }, (_, c) => [k, c] as [number, number]),
      },
    );
  }
  // Rows past k0 are root already; the loop still runs them, with nothing left to change.
  push(
    [L.rowLoop, L.rowCell],
    k0 + 1 <= LOG - 1
      ? `สร้างตารางเสร็จ: แถว k = ${k0 + 1} ถึง ${LOG - 1} ก็ใช้สูตรเดียวกัน แต่ผลคือรากทุกช่อง (กระโดดไกลกว่าความลึกของต้นไม้) เลยไม่โชว์ในตาราง ต่อไปตอบ query`
      : `สร้างตารางเสร็จ: ตาราง up ครบ ${LOG} แถว ต่อไปตอบ query`,
    { k: LOG - 1 },
    { label: rowLabel(Math.min(k0, LOG - 1)), caption: `number under a node = up[k][v], k = ${Math.min(k0, LOG - 1)}` },
  );

  // Queries.
  queries.forEach(({ u: a, v: b }, qi) => {
    let u = a;
    let v = b;
    const tags = (x: number, y: number) => (id: number): string =>
      id === x && id === y ? 'u, v' : id === x ? 'u' : id === y ? 'v' : '';
    const targets = (x: number, y: number) => (id: number): RootedNodeState => (id === x || id === y ? 'target' : 'idle');
    const depthLabel = (id: number) => String(depth_[id]);

    push(
      [L.queryLoop, L.readUV, L.callLca],
      `คำถามที่ ${qi + 1}: หา lca(${a}, ${b}) main อ่าน u = ${a}, v = ${b} แล้วเรียก lca(u, v) ตัวเลขใต้จุดคือ depth_`,
      { u, v },
      { state: targets(u, v), label: depthLabel, tag: tags(u, v), caption: `query ${qi + 1}: lca(${a}, ${b}); number under a node = depth_[v]` },
    );

    const swapped = depth_[u] < depth_[v];
    if (swapped) [u, v] = [v, u];
    let diff = depth_[u] - depth_[v];
    push(
      [L.swap, L.diff],
      `${swapped ? `depth_[${v}] < depth_[${u}] จึงสลับ u กับ v (ตอนนี้ u = ${u}, v = ${v}) ให้ u ลึกกว่าหรือเท่ากัน ` : `u = ${u} ลึกกว่าหรือเท่ากับ v = ${v} อยู่แล้ว ไม่ต้องสลับ `}diff = depth_[u] - depth_[v] = ${depth_[u]} - ${depth_[v]} = ${diff}`,
      { u, v, diff },
      { state: targets(u, v), label: depthLabel, tag: tags(u, v), caption: `diff = ${diff}; number under a node = depth_[v]` },
    );

    // 1) lift u by diff, one set bit at a time.
    const bits = Array.from({ length: LOG }, (_, k) => k).filter((k) => ((diff >> k) & 1) === 1);
    if (bits.length === 0) {
      push(
        [L.lift1, L.liftU],
        'diff = 0: ไม่มีบิตไหนเป็น 1 จึงไม่ต้องยก u เลย (u กับ v ลึกเท่ากันอยู่แล้ว)',
        { u, v, diff },
        { state: targets(u, v), label: depthLabel, tag: tags(u, v), caption: 'diff = 0; number under a node = depth_[v]' },
      );
    }
    let left = diff;
    for (const k of bits) {
      const from = u;
      u = up[k][u];
      left -= 2 ** k;
      push(
        [L.lift1, L.liftU],
        `บิตที่ ${k} ของ diff เป็น 1 จึงกระโดด 2^${k} = ${2 ** k} ชั้น: u = up[${k}][${from}] = ${u}${left > 0 ? ` (เหลืออีก ${left} ชั้น)` : ' (ลึกเท่า v แล้ว)'}`,
        { u, v, diff, k },
        {
          state: targets(u, v),
          label: depthLabel,
          tag: tags(u, v),
          active: new Set(climb(from, u)),
          caption: `diff = ${diff}; number under a node = depth_[v]`,
          highlight: [[k, from - 1]],
        },
      );
    }
    diff = 0;

    if (u === v) {
      push(
        [L.sameCheck],
        `u == v == ${u}: v เป็นบรรพบุรุษของ u อยู่แล้ว (หรือเป็นจุดเดียวกัน) จึงตอบ ${u} ทันที`,
        { u, v, w: u },
        { state: (id) => (id === u ? 'result' : 'idle'), label: depthLabel, tag: (id) => (id === u ? 'lca' : ''), caption: `lca = ${u}` },
      );
    } else {
      push(
        [L.sameCheck],
        `ตอนนี้ u = ${u}, v = ${v} ลึกเท่ากันแต่ยังไม่ใช่จุดเดียวกัน (u != v) ต้องยกทั้งคู่ขึ้นไปหา LCA ต่อ`,
        { u, v },
        { state: targets(u, v), label: depthLabel, tag: tags(u, v), caption: 'equal depth, u != v; number under a node = depth_[v]' },
      );
      // 2) lift both. k >= k0 rows are all root, so those iterations are one step.
      const groupTop = LOG - 1;
      push(
        [L.lift2, L.ifBoth],
        `ไล่ k จาก ${groupTop} ลงมา: ตั้งแต่ k = ${groupTop} ถึง k = ${k0} up[k][u] กับ up[k][v] เป็นรากทั้งคู่ (เท่ากัน) กระโดดไปแล้วจะเลยจุดบรรจบ จึงไม่ขยับ`,
        { u, v, k: k0 },
        { state: targets(u, v), label: rowLabel(Math.min(k0, LOG - 1)), tag: tags(u, v), caption: `k = ${groupTop}..${k0}: up[k][v] is the root`, highlight: [[Math.min(k0, LOG - 1), u - 1], [Math.min(k0, LOG - 1), v - 1]] },
      );
      for (let k = k0 - 1; k >= 0; k--) {
        const au = up[k][u];
        const av = up[k][v];
        if (au !== av) {
          const fromU = u;
          const fromV = v;
          u = au;
          v = av;
          push(
            [L.lift2, L.ifBoth, L.jumpU, L.jumpV],
            `k = ${k}: up[${k}][${fromU}] = ${au} กับ up[${k}][${fromV}] = ${av} ยังไม่เท่ากัน (ยังไม่เจอกัน) จึงกระโดดทั้งคู่ 2^${k} = ${2 ** k} ชั้น ตอนนี้ u = ${u}, v = ${v}`,
            { u, v, k },
            {
              state: targets(u, v),
              label: rowLabel(k),
              tag: tags(u, v),
              active: new Set([...climb(fromU, u), ...climb(fromV, v)]),
              caption: `k = ${k}: number under a node = up[${k}][v]`,
              highlight: [[k, fromU - 1], [k, fromV - 1]],
            },
          );
        } else {
          push(
            [L.lift2, L.ifBoth],
            `k = ${k}: up[${k}][${u}] = ${au} กับ up[${k}][${v}] = ${av} เท่ากันแล้ว แปลว่ากระโดดไกลไปจนเลยจุดบรรจบ จึงไม่กระโดด`,
            { u, v, k },
            {
              state: targets(u, v),
              label: rowLabel(k),
              tag: tags(u, v),
              caption: `k = ${k}: number under a node = up[${k}][v]`,
              highlight: [[k, u - 1], [k, v - 1]],
            },
          );
        }
      }
      const w = up[0][u];
      push(
        [L.ret],
        `จบลูป: u = ${u} กับ v = ${v} เป็นลูกของ LCA คนละกิ่งพอดี จึงตอบ up[0][${u}] = ${w}`,
        { u, v, w },
        {
          state: (id) => (id === w ? 'result' : id === u || id === v ? 'target' : 'idle'),
          label: depthLabel,
          tag: (id) => (id === w ? 'lca' : tags(u, v)(id)),
          caption: `lca = ${w}`,
          highlight: [[0, u - 1]],
        },
      );
    }

    const w = u === v ? u : up[0][u];
    const distance = depth_[a] + depth_[b] - 2 * depth_[w];
    push(
      [L.print],
      `พิมพ์ lca ${w}, distance ${distance}: ระยะทางคือ depth_[${a}] + depth_[${b}] - 2 * depth_[${w}] = ${depth_[a]} + ${depth_[b]} - ${2 * depth_[w]} = ${distance} เส้น`,
      { w, distance },
      {
        state: (id) => (id === w ? 'result' : 'idle'),
        label: depthLabel,
        tag: (id) => (id === w ? 'lca' : ''),
        caption: `lca(${a}, ${b}) = ${w}, distance = ${distance}`,
      },
    );
  });

  if (queries.length === 0) {
    push(
      [L.callBuild],
      'ไม่มี query ให้ตอบ: ตาราง up ที่สร้างไว้พร้อมใช้ (ลองเพิ่ม query ใน Edit input)',
      {},
      { label: rowLabel(Math.min(k0, LOG - 1)), caption: 'no queries' },
    );
  }
  return steps;
}

const lcaBinaryLifting: AlgorithmModule<LcaInput, RootedTreeView> = {
  code,
  inputFormat: INPUT_FORMAT,
  options: [],
  examples: [
    { name: 'Lesson tree, two queries', input: '9 2\n1 2\n1 3\n2 4\n2 5\n3 6\n5 7\n6 8\n7 9\n9 4\n9 8' },
    { name: 'Lesson tree, v is an ancestor of u', input: '9 1\n1 2\n1 3\n2 4\n2 5\n3 6\n5 7\n6 8\n7 9\n5 9' },
    { name: 'A long path', input: '8 2\n1 2\n2 3\n3 4\n4 5\n5 6\n6 7\n7 8\n8 5\n4 8' },
  ],
  parse,
  trace,
  Renderer: RootedTreeRenderer,
};

export default lcaBinaryLifting;
