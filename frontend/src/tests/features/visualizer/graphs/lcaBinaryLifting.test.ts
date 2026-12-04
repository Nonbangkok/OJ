import lca from '../../../../features/visualizer/algorithms/graphs/lcaBinaryLifting';
import type { LcaInput } from '../../../../features/visualizer/algorithms/graphs/lcaBinaryLifting';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';

const LESSON = '9 3\n1 2\n1 3\n2 4\n2 5\n3 6\n5 7\n6 8\n7 9\n9 4\n9 8\n5 9';
const errorsOf = (text: string) => {
  const r = lca.parse(text, {});
  return 'errors' in r ? r.errors : [];
};
const valueOf = (text: string): LcaInput => {
  const r = lca.parse(text, {});
  if (!('value' in r)) throw new Error('parse failed');
  return r.value;
};
const items = (v: unknown): (number | string | null)[] => (v as { items: (number | string | null)[] }).items;
const rowsOf = (v: unknown): number[][] => (v as { rows: number[][] }).rows;

/** Independent reference: climb the parent pointers (the lesson's naive version). */
function reference(input: LcaInput) {
  const adj: number[][] = Array.from({ length: input.n + 1 }, () => []);
  for (const { u, v } of input.edges) {
    adj[u].push(v);
    adj[v].push(u);
  }
  const parent = Array<number>(input.n + 1).fill(0);
  const depth = Array<number>(input.n + 1).fill(0);
  const walk = (u: number, p: number): void => {
    for (const v of adj[u]) if (v !== p) {
      parent[v] = u;
      depth[v] = depth[u] + 1;
      walk(v, u);
    }
  };
  walk(1, 0);
  const answer = (a: number, b: number) => {
    let x = a;
    let y = b;
    while (depth[x] > depth[y]) x = parent[x];
    while (depth[y] > depth[x]) y = parent[y];
    while (x !== y) {
      x = parent[x];
      y = parent[y];
    }
    return { lca: x, distance: depth[a] + depth[b] - 2 * depth[x] };
  };
  return { parent, depth, answer };
}

describe('LCA by binary lifting module', () => {
  it('parses every example; the default runs 15 to 45 steps', () => {
    expect(lca.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of lca.examples) expect(errorsOf(ex.input)).toEqual([]);
    const n = lca.trace(valueOf(lca.examples[0].input)).length;
    expect(n).toBeGreaterThanOrEqual(15);
    expect(n).toBeLessThanOrEqual(45);
  });

  it('parses a pasted sample and rejects limits on the right line', () => {
    expect(valueOf('3 1 \r\n1 2 \r\n2 3\r\n3 1 \r\n\r\n')).toEqual({
      n: 3, edges: [{ u: 1, v: 2 }, { u: 2, v: 3 }], queries: [{ u: 3, v: 1 }],
    });
    expect(valueOf('1 1\n1 1').queries).toEqual([{ u: 1, v: 1 }]);
    expect(errorsOf('').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('3').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('11 1').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('3 5').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('3 0').some((e) => e.line === 1)).toBe(false);
    expect(errorsOf('3 1\n1 2\n2 4\n1 3').map((e) => e.line)).toEqual([3]);
    expect(errorsOf('3 1\n1 2\n2 3\n1 4').map((e) => e.line)).toEqual([4]);
    expect(errorsOf('3 1\n1 2\n2 3\n1').map((e) => e.line)).toEqual([4]);
    expect(errorsOf('3 1\n1 2\n2 3')).toEqual([{ line: 4, message: 'Expected 3 edge or query lines, found 2.' }]);
    expect(errorsOf('3 1\n1 2\n2 3\n1 3\n1 2')).toEqual([{ line: 5, message: 'Expected 3 edge or query lines, found 4.' }]);
  });

  it('rejects an edge that closes a cycle on its line', () => {
    const errors = errorsOf('4 1\n1 2\n2 3\n3 1\n1 2');
    expect(errors).toHaveLength(1);
    expect(errors[0].line).toBe(4);
  });

  it("builds the lesson's up table and answers its three queries", () => {
    const steps = lca.trace(valueOf(LESSON));
    const afterBuild = steps.find((s) => s.narration.startsWith('สร้างตารางเสร็จ')) as (typeof steps)[number];
    expect(afterBuild).toBeDefined();
    const up = rowsOf(afterBuild.vars.up);
    expect(up[0]).toEqual([1, 1, 1, 2, 2, 3, 5, 6, 7]);
    expect(up[1]).toEqual([1, 1, 1, 1, 1, 1, 2, 3, 5]);
    expect(up[2]).toEqual([1, 1, 1, 1, 1, 1, 1, 1, 1]);
    const answers = steps.filter((s) => s.vars.w !== undefined && s.narration.startsWith('พิมพ์'));
    expect(answers.map((s) => [s.vars.w, s.vars.distance])).toEqual([[2, 4], [1, 7], [5, 2]]);
  });

  it('matches the naive reference (lca and distance) on 300 random trees and queries, and stays under MAX_STEPS', () => {
    const rnd = mulberry32(2025);
    for (let t = 0; t < 300; t++) {
      const n = 1 + Math.floor(rnd() * 10);
      const edges = Array.from({ length: n - 1 }, (_, i) => {
        const p = 1 + Math.floor(rnd() * (i + 1));
        return rnd() < 0.5 ? { u: p, v: i + 2 } : { u: i + 2, v: p };
      });
      const queries = Array.from({ length: 1 + Math.floor(rnd() * 4) }, () => ({ u: 1 + Math.floor(rnd() * n), v: 1 + Math.floor(rnd() * n) }));
      const input: LcaInput = { n, edges, queries };
      const steps = lca.trace(input);
      expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
      const ref = reference(input);
      const printed = steps.filter((s) => s.narration.startsWith('พิมพ์'));
      expect(printed).toHaveLength(queries.length);
      printed.forEach((s, i) => {
        const want = ref.answer(queries[i].u, queries[i].v);
        expect(s.vars.w).toBe(want.lca);
        expect(s.vars.distance).toBe(want.distance);
        expect(s.view.nodes[want.lca - 1].state).toBe('result');
      });
      const last = steps[steps.length - 1];
      expect(last.view.parent).toEqual(ref.parent);
      expect(items(last.vars.depth_)).toEqual([null, ...ref.depth.slice(1)]);
    }
  });

  it('keeps the worst case (10-node chain, 4 queries) under MAX_STEPS', () => {
    const edges = Array.from({ length: 9 }, (_, i) => ({ u: i + 1, v: i + 2 }));
    const queries = [{ u: 10, v: 1 }, { u: 10, v: 9 }, { u: 7, v: 10 }, { u: 5, v: 8 }];
    expect(lca.trace({ n: 10, edges, queries }).length).toBeLessThan(VISUALIZER.MAX_STEPS);
  });

  it('draws u and v on their nodes, lifts them, and groups the k iterations that cannot matter', () => {
    const steps = lca.trace(valueOf(LESSON));
    const first = steps.find((s) => s.narration.startsWith('คำถามที่ 1')) as (typeof steps)[number];
    expect(first).toBeDefined();
    expect(first.view.nodes.filter((nd) => nd.tag !== '').map((nd) => [nd.id, nd.tag])).toEqual([[4, 'v'], [9, 'u']]);
    const jump = steps.find((s) => s.narration.includes('กระโดด') && s.narration.includes('up[1][9]')) as (typeof steps)[number];
    expect(jump.vars.u).toBe(5);
    expect(jump.view.edges.filter((e) => e === 'active').length).toBe(2);
    const grouped = steps.filter((s) => s.narration.includes('k = 17'));
    expect(grouped.length).toBeGreaterThanOrEqual(2);
  });

  it('highlights the lines each step kind depicts', () => {
    const lines = lca.code.split('\n');
    const kinds = new Set<string>();
    const inputs = [LESSON, '1 1\n1 1', '3 2\n1 2\n1 3\n2 3\n2 2'];
    for (const text of inputs) {
      for (const s of lca.trace(valueOf(text))) {
        expect(s.line.length).toBeGreaterThan(0);
        for (const l of s.line) expect(l >= 1 && l <= lines.length).toBe(true);
        const t = s.line.map((l) => lines[l - 1]).join('\n');
        if (t.includes('up[k][v] = up[k - 1][up[k - 1][v]];')) {
          kinds.add('row');
          expect(t).toContain('for (int k = 1; k < LOG; k++)');
        } else if (t.includes('up[0][v] = u;')) {
          kinds.add('bfs-found');
          expect(t).toContain('depth_[v] = depth_[u] + 1;');
          expect(t).toContain('order.push_back(v);');
        } else if (t.includes('int u = order[i];')) {
          kinds.add('bfs-pop');
        } else if (t.includes('up.assign(LOG, vector<int>(n + 1, root));')) {
          kinds.add('init');
        } else if (t.includes('swap(u, v);')) {
          kinds.add('depth-diff');
          expect(t).toContain('int diff = depth_[u] - depth_[v];');
        } else if (t.includes('if (diff >> k & 1) u = up[k][u];')) {
          kinds.add('lift-u');
          expect(t).toContain('for (int k = 0; k < LOG; k++)');
        } else if (t.includes('if (u == v) return u;')) {
          kinds.add('same');
        } else if (t.includes('if (up[k][u] != up[k][v]) {')) {
          kinds.add(t.includes('u = up[k][u];') ? 'lift-both' : 'keep');
          expect(t).toContain('for (int k = LOG - 1; k >= 0; k--)');
        } else if (t.includes('return up[0][u];')) {
          kinds.add('return');
        } else if (t.includes('cout << "lca "')) {
          kinds.add('print');
        } else if (t.includes('cin >> u >> v;')) {
          kinds.add('query');
          expect(t).toContain('int w = lca(u, v);');
        } else if (t.includes('build(1);')) {
          kinds.add('call-build');
        } else {
          kinds.add('other');
        }
      }
    }
    expect([...kinds].sort()).toEqual([
      'bfs-found', 'bfs-pop', 'call-build', 'depth-diff', 'init', 'keep', 'lift-both', 'lift-u', 'print', 'query', 'return', 'row', 'same',
    ]);
  });
});
