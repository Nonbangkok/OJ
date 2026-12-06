import treeDfs from '../../../../features/visualizer/algorithms/graphs/treeDfs';
import type { TreeDfsInput } from '../../../../features/visualizer/algorithms/graphs/treeDfs';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';

const errorsOf = (text: string) => {
  const r = treeDfs.parse(text, {});
  return 'errors' in r ? r.errors : [];
};
const valueOf = (text: string): TreeDfsInput => {
  const r = treeDfs.parse(text, {});
  if (!('value' in r)) throw new Error('parse failed');
  return r.value;
};
const items = (v: unknown): (number | string | null)[] => (v as { items: (number | string | null)[] }).items;

/** Independent reference: recursive parent / depth / subtree size from node 1. */
function reference(input: TreeDfsInput) {
  const adj: number[][] = Array.from({ length: input.n + 1 }, () => []);
  for (const { u, v } of input.edges) {
    adj[u].push(v);
    adj[v].push(u);
  }
  const parent = Array<number>(input.n + 1).fill(0);
  const depth = Array<number>(input.n + 1).fill(0);
  const sz = Array<number>(input.n + 1).fill(1);
  const go = (u: number, p: number): void => {
    for (const v of adj[u]) {
      if (v === p) continue;
      parent[v] = u;
      depth[v] = depth[u] + 1;
      go(v, u);
      sz[u] += sz[v];
    }
  };
  go(1, 0);
  return { parent, depth, sz };
}

describe('tree DFS module', () => {
  it('parses every example; the default runs 15 to 50 steps', () => {
    expect(treeDfs.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of treeDfs.examples) expect(errorsOf(ex.input)).toEqual([]);
    const n = treeDfs.trace(valueOf(treeDfs.examples[0].input)).length;
    expect(n).toBeGreaterThanOrEqual(15);
    expect(n).toBeLessThanOrEqual(50);
  });

  it('parses a pasted sample and rejects limits on the right line', () => {
    expect(valueOf('3 \r\n1 2 \r\n2 3\r\n\r\n')).toEqual({ n: 3, edges: [{ u: 1, v: 2 }, { u: 2, v: 3 }] });
    expect(valueOf('1').edges).toEqual([]);
    expect(errorsOf('').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('0').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('11').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('2 2').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('3\n1 4\n2 3').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('3\n1 2 3\n2 3').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('3\n2 2\n2 3').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('3\n1 2')).toEqual([{ line: 3, message: 'Expected 2 edge lines, found 1.' }]);
    expect(errorsOf('3\n1 2\n2 3\n1 3')).toEqual([{ line: 4, message: 'Expected 2 edge lines, found 3.' }]);
  });

  it('rejects an edge that closes a cycle, naming that line', () => {
    const errors = errorsOf('4\n1 2\n2 3\n3 1');
    expect(errors).toHaveLength(1);
    expect(errors[0].line).toBe(4);
    expect(errors[0].message).toContain('cycle');
    expect(errorsOf('3\n1 2\n2 1').map((e) => e.line)).toEqual([3]);
  });

  it('matches the reference parent, depth and subtree size on 300 random trees', () => {
    const rnd = mulberry32(1);
    for (let t = 0; t < 300; t++) {
      const n = 1 + Math.floor(rnd() * 10);
      const parentOf = Array.from({ length: n - 1 }, (_, i) => 1 + Math.floor(rnd() * (i + 1)));
      const edges = parentOf.map((p, i) => (rnd() < 0.5 ? { u: p, v: i + 2 } : { u: i + 2, v: p }));
      const input: TreeDfsInput = { n, edges };
      const steps = treeDfs.trace(input);
      expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
      const last = steps[steps.length - 1];
      const ref = reference(input);
      expect(items(last.vars.parent)).toEqual([null, ...ref.parent.slice(1)]);
      expect(items(last.vars.depth)).toEqual([null, ...ref.depth.slice(1)]);
      expect(items(last.vars.sz)).toEqual([null, ...ref.sz.slice(1)]);
      expect(last.view.nodes.map((nd) => nd.label)).toEqual(ref.sz.slice(1).map(String));
      expect(last.view.parent).toEqual(ref.parent);
      // order has parents before children
      const order = items(last.vars.order) as number[];
      expect(order).toHaveLength(n);
      order.forEach((v, i) => expect(i === 0 || order.indexOf(ref.parent[v]) < i).toBe(true));
    }
  });

  it('keeps node 10 chains and stars under MAX_STEPS', () => {
    const chain = Array.from({ length: 9 }, (_, i) => ({ u: i + 1, v: i + 2 }));
    const star = Array.from({ length: 9 }, (_, i) => ({ u: 1, v: i + 2 }));
    for (const edges of [chain, star]) expect(treeDfs.trace({ n: 10, edges }).length).toBeLessThan(VISUALIZER.MAX_STEPS);
  });

  it("follows the lesson's hand trace on its 7-node tree", () => {
    const steps = treeDfs.trace(valueOf('7\n1 2\n1 3\n3 4\n3 5\n5 6\n2 7'));
    const pops = steps.filter((s) => s.narration.startsWith('หยิบ')).map((s) => s.vars.u);
    expect(pops).toEqual([1, 3, 5, 6, 4, 2, 7]);
    const last = steps[steps.length - 1];
    expect(items(last.vars.sz)).toEqual([null, 7, 2, 4, 1, 2, 1, 1]);
    // the stack column of the lesson's table: after popping 1, push 2 3
    const afterFirst = steps.find((s) => s.narration.startsWith('หยิบ'));
    expect(afterFirst).toBeDefined();
    expect((steps[0].vars.st as { kind: string }).kind).toBe('stack');
  });

  it('highlights the lines each step kind depicts, and keeps the drawing fixed', () => {
    const rnd = mulberry32(6);
    const lines = treeDfs.code.split('\n');
    const kinds = new Set<string>();
    for (let t = 0; t < 40; t++) {
      const n = 2 + Math.floor(rnd() * 8);
      const edges = Array.from({ length: n - 1 }, (_, i) => ({ u: 1 + Math.floor(rnd() * (i + 1)), v: i + 2 }));
      const steps = treeDfs.trace({ n, edges });
      for (const s of steps) {
        expect(s.view.parent).toEqual(steps[0].view.parent);
        expect(s.line.length).toBeGreaterThan(0);
        for (const l of s.line) expect(l >= 1 && l <= lines.length).toBe(true);
        const text = s.line.map((l) => lines[l - 1]).join('\n');
        const active = s.view.edges.filter((e) => e === 'active');
        if (text.includes('parent[v] = u;')) {
          kinds.add('push');
          expect(text).toContain('depth[v] = depth[u] + 1;');
          expect(text).toContain('st.push_back(v);');
          expect(active).toHaveLength(1);
        } else if (text.includes('if (v == parent[u]) continue;')) {
          kinds.add('skip-parent');
          expect(active).toHaveLength(1);
        } else if (text.includes('order.push_back(u);')) {
          kinds.add('pop');
          expect(text).toContain('st.pop_back();');
        } else if (text.includes('sz[parent[v]] += sz[v];')) {
          kinds.add('fold');
          expect(text).toContain('int v = order[i];');
          expect(active).toHaveLength(1);
          expect(s.view.nodes.filter((nd) => nd.state === 'current')).toHaveLength(1);
          expect(s.view.nodes.filter((nd) => nd.state === 'target')).toHaveLength(1);
        } else if (text.includes('vector<int> sz(n + 1, 1);')) {
          kinds.add('sz-init');
        } else if (text.includes('": parent "')) {
          kinds.add('print');
        } else {
          kinds.add('init');
          expect(text).toContain('vector<int> st = {1};');
        }
      }
    }
    expect([...kinds].sort()).toEqual(['fold', 'init', 'pop', 'print', 'push', 'skip-parent', 'sz-init']);
  });
});
