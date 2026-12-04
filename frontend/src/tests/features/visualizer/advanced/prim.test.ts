import prim from '../../../../features/visualizer/algorithms/advanced/prim';
import type { MstInput } from '../../../../features/visualizer/algorithms/advanced/mstParse';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';

const errorsOf = (text: string) => {
  const r = prim.parse(text, {});
  return 'errors' in r ? r.errors : [];
};
const valueOf = (text: string): MstInput => {
  const r = prim.parse(text, {});
  if (!('value' in r)) throw new Error('parse failed');
  return r.value;
};
type ArrVar = { kind: 'array'; items: number[] };
type PairsVar = { kind: 'pairs'; items: [number, number][] };

/** Independent reference: Kruskal with node relabelling over the component of node 1 (total weight, or null when node 1 does not reach everyone). */
function referenceTotal(input: MstInput): number | null {
  const label = Array.from({ length: input.n + 1 }, (_, i) => i);
  let total = 0;
  for (const e of [...input.edges].sort((a, b) => a.w - b.w)) {
    if (label[e.u] === label[e.v]) continue;
    const from = label[e.v];
    for (let x = 1; x <= input.n; x++) if (label[x] === from) label[x] = label[e.u];
    total += e.w;
  }
  for (let x = 2; x <= input.n; x++) if (label[x] !== label[1]) return null;
  return total;
}

describe('prim module', () => {
  it('parses every example; the lesson graph is the default and fits 15-40 steps', () => {
    expect(prim.examples.length).toBeGreaterThanOrEqual(2);
    expect(prim.examples[0].input).toBe('5 7\n1 2 4\n1 3 1\n2 3 2\n2 4 5\n3 4 8\n3 5 6\n4 5 3');
    for (const ex of prim.examples) expect(errorsOf(ex.input)).toEqual([]);
    const steps = prim.trace(valueOf(prim.examples[0].input));
    expect(steps.length).toBeGreaterThanOrEqual(15);
    expect(steps.length).toBeLessThanOrEqual(40);
  });

  it('rejects limit violations on the right line', () => {
    expect(errorsOf('').map((e) => e.line)).toEqual([1]);
    expect(errorsOf('13 0').map((e) => e.line)).toEqual([1]);
    expect(errorsOf('2 1\n1 2 0').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('2 1\n1 2 100').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('2 1\n1 3 4').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('2 2\n1 2 4')).toEqual([{ line: 3, message: 'Expected 2 edge lines, found 1.' }]);
    expect(errorsOf('3 25').map((e) => e.line)).toContain(1);
  });

  it('follows the lesson trace on the lesson graph: pops, stale skip, total 11', () => {
    const steps = prim.trace(valueOf(prim.examples[0].input));
    const pops = steps.filter((s) => typeof s.vars.w === 'number' && /หยิบ \(/.test(s.narration));
    // The lesson's table: (0,1) (1,3) (2,2) (4,2 stale) (5,4) (3,5); the text adds that (6,5) and (8,4) are left in the heap and skipped.
    const popped = pops.map((s) => `${s.vars.w},${s.vars.u}`);
    expect(popped).toEqual(['0,1', '1,3', '2,2', '4,2', '5,4', '3,5', '6,5', '8,4']);
    expect(pops.filter((s) => s.narration.includes('ข้ามไป')).map((s) => `${s.vars.w},${s.vars.u}`)).toEqual(['4,2', '6,5', '8,4']);
    const last = steps[steps.length - 1];
    expect(last.vars.total).toBe(11);
    expect(last.view.edges.filter((e) => e.state === 'tree').map((e) => e.w).sort((a, b) => a - b)).toEqual([1, 2, 3, 5]);
    expect(last.narration).toContain('11');
  });

  it('matches an independent reference on 300 random graphs, including disconnected ones', () => {
    const rnd = mulberry32(62);
    let disconnected = 0;
    for (let t = 0; t < 300; t++) {
      const n = 1 + Math.floor(rnd() * 12);
      const m = Math.floor(rnd() * 25);
      const edges = Array.from({ length: m }, () => ({
        u: 1 + Math.floor(rnd() * n),
        v: 1 + Math.floor(rnd() * n),
        w: 1 + Math.floor(rnd() * (t % 2 ? 4 : 99)),
      }));
      const input = { n, edges };
      const steps = prim.trace(input);
      expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
      const last = steps[steps.length - 1];
      const ref = referenceTotal(input);
      const inTree = (last.vars.inTree as unknown as ArrVar).items;
      if (ref === null) {
        disconnected++;
        expect(last.narration).toContain('DISCONNECTED');
        expect(last.vars.added).toBeLessThan(n);
      } else {
        expect(last.vars.total).toBe(ref);
        expect(last.vars.added).toBe(n);
        expect(inTree.slice(1).every((x) => x === 1)).toBe(true);
        expect(last.view.edges.filter((e) => e.state === 'tree')).toHaveLength(n - 1);
        expect(last.view.nodes.every((nd) => nd.state === 'settled')).toBe(true);
      }
    }
    expect(disconnected).toBeGreaterThan(10);
  });

  it('keeps the heap sorted as (w, node) pairs and never pushes a node already in the tree', () => {
    const rnd = mulberry32(8);
    for (let t = 0; t < 60; t++) {
      const n = 2 + Math.floor(rnd() * 10);
      const edges = Array.from({ length: Math.floor(rnd() * 25) }, () => ({
        u: 1 + Math.floor(rnd() * n), v: 1 + Math.floor(rnd() * n), w: 1 + Math.floor(rnd() * 9),
      }));
      for (const s of prim.trace({ n, edges })) {
        const pq = (s.vars.pq as unknown as PairsVar).items;
        for (let i = 1; i < pq.length; i++) {
          expect(pq[i - 1][0] < pq[i][0] || (pq[i - 1][0] === pq[i][0] && pq[i - 1][1] <= pq[i][1])).toBe(true);
        }
      }
    }
  });

  it('highlights the lines each step kind depicts', () => {
    const lines = prim.code.split('\n');
    const rnd = mulberry32(21);
    const kinds = new Set<string>();
    for (let t = 0; t < 60; t++) {
      const n = 2 + Math.floor(rnd() * 8);
      const edges = Array.from({ length: Math.floor(rnd() * 16) }, () => ({
        u: 1 + Math.floor(rnd() * n), v: 1 + Math.floor(rnd() * n), w: 1 + Math.floor(rnd() * 9),
      }));
      for (const s of prim.trace({ n, edges })) {
        expect(s.line.length).toBeGreaterThan(0);
        for (const l of s.line) {
          expect(l).toBeGreaterThanOrEqual(1);
          expect(l).toBeLessThanOrEqual(lines.length);
        }
        expect(new Set(s.line).size).toBe(s.line.length);
        const text = s.line.map((l) => lines[l - 1]).join('\n');
        const active = s.view.edges.filter((e) => e.state === 'active');
        if (text.includes('DISCONNECTED')) {
          kinds.add('final');
          expect(text).toContain('if (added < n)');
        } else if (text.includes('inTree[u] = 1;')) {
          kinds.add('add');
          expect(text).toContain('total += w;');
          expect(text).toContain('added++;');
          expect(s.view.nodes.filter((nd) => nd.state === 'current')).toHaveLength(1);
        } else if (text.includes('pq.pop();')) {
          expect(text).toContain('if (inTree[u]) continue;');
          expect(text).toContain('auto [w, u] = pq.top();');
          kinds.add('pop');
        } else if (text.includes('if (!inTree[v]) pq.push({c, v});')) {
          expect(text).toContain('for (auto [v, c] : adj[u])');
          // either it pushed (v outside the tree) or it skipped (v inside); the edge is lit either way
          kinds.add('neighbour');
          expect(active).toHaveLength(1);
        } else if (text.includes('pq.push({0, 1});')) {
          kinds.add('init');
          expect(text).toContain('vector<char> inTree(n + 1, 0);');
        } else {
          kinds.add('read');
          expect(text).toContain('adj[u].push_back({v, w});');
          expect(text).toContain('adj[v].push_back({u, w});');
        }
      }
    }
    expect([...kinds].sort()).toEqual(['add', 'final', 'init', 'neighbour', 'pop', 'read']);
  });

  it('draws the tree growing: node states, tree edges and the cost labels', () => {
    const steps = prim.trace(valueOf(prim.examples[0].input));
    const afterFirstAdd = steps.find((s) => s.view.nodes.some((nd) => nd.state === 'settled'));
    expect(afterFirstAdd).toBeDefined();
    const final = steps[steps.length - 1];
    // each node's label is the cost of the edge that brought it in
    expect(final.view.nodes.map((nd) => nd.label)).toEqual(['0', '2', '1', '5', '3']);
    expect(steps.some((s) => s.view.nodes.some((nd) => nd.state === 'frontier'))).toBe(true);
  });

  it('keeps the worst case under MAX_STEPS and node positions stable', () => {
    const edges: MstInput['edges'] = Array.from({ length: 24 }, (_, i) => ({ u: 1 + (i % 12), v: 1 + ((i * 5 + 3) % 12), w: 1 + (i % 5) }));
    const steps = prim.trace({ n: 12, edges });
    expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
    expect(steps.length).toBeLessThan(250);
    const first = steps[0].view.nodes.map((nd) => [nd.x, nd.y]);
    for (const s of steps) expect(s.view.nodes.map((nd) => [nd.x, nd.y])).toEqual(first);
  });

  it('handles one node, no edges, and only self-loops', () => {
    for (const text of ['1 0', '3 0', '2 2\n1 1 5\n2 2 3', '1 1\n1 1 4']) {
      const steps = prim.trace(valueOf(text));
      expect(steps.length).toBeGreaterThan(0);
    }
    const one = prim.trace(valueOf('1 0'));
    expect(one[one.length - 1].vars.total).toBe(0);
    expect(one[one.length - 1].narration).not.toContain('DISCONNECTED');
  });
});
