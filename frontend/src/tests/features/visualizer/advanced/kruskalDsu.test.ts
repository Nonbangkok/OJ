import kruskal from '../../../../features/visualizer/algorithms/advanced/kruskalDsu';
import type { KruskalView } from '../../../../features/visualizer/renderers/advanced/KruskalRenderer';
import type { MstInput } from '../../../../features/visualizer/algorithms/advanced/mstParse';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';

const errorsOf = (text: string) => {
  const r = kruskal.parse(text, {});
  return 'errors' in r ? r.errors : [];
};
const valueOf = (text: string): MstInput => {
  const r = kruskal.parse(text, {});
  if (!('value' in r)) throw new Error('parse failed');
  return r.value;
};
type ArrVar = { kind: 'array'; items: number[]; highlight?: number[]; marks?: Record<string, number> };
const arr = (v: unknown) => v as ArrVar;

/** Independent reference: sort by (w, u, v, id), merge components by relabelling (no DSU). */
function reference(input: MstInput) {
  const order = input.edges
    .map((e, i) => ({ ...e, id: i + 1 }))
    .sort((a, b) => a.w - b.w || a.u - b.u || a.v - b.v || a.id - b.id);
  const label = Array.from({ length: input.n + 1 }, (_, i) => i);
  let total = 0;
  const chosen: number[] = [];
  for (const e of order) {
    if (label[e.u] === label[e.v]) continue;
    const from = label[e.v];
    for (let x = 1; x <= input.n; x++) if (label[x] === from) label[x] = label[e.u];
    total += e.w;
    chosen.push(e.id);
    if (chosen.length === input.n - 1) break;
  }
  return { total, chosen: chosen.sort((a, b) => a - b) };
}

describe('kruskal + DSU module', () => {
  it('parses every example and the lesson sample is the default', () => {
    expect(kruskal.examples.length).toBeGreaterThanOrEqual(2);
    expect(kruskal.examples[0].input).toBe('5 7\n1 2 4\n1 3 1\n2 3 2\n2 4 5\n3 4 8\n3 5 6\n4 5 3');
    for (const ex of kruskal.examples) expect(errorsOf(ex.input)).toEqual([]);
    const steps = kruskal.trace(valueOf(kruskal.examples[0].input));
    expect(steps.length).toBeGreaterThanOrEqual(15);
    expect(steps.length).toBeLessThanOrEqual(40);
  });

  it('parses a pasted sample with CRLF, trailing spaces and blank lines', () => {
    expect(valueOf('3 2 \r\n1 2 5\r\n2 3 1 \r\n\r\n')).toEqual({ n: 3, edges: [{ u: 1, v: 2, w: 5 }, { u: 2, v: 3, w: 1 }] });
  });

  it('rejects limit violations on the right line', () => {
    expect(errorsOf('').map((e) => e.line)).toEqual([1]);
    expect(errorsOf('3').map((e) => e.line)).toEqual([1]);
    expect(errorsOf('0 0').map((e) => e.line)).toEqual([1]);
    expect(errorsOf('13 0').map((e) => e.line)).toEqual([1]);
    expect(errorsOf('3 25').map((e) => e.line)).toContain(1);
    expect(errorsOf('2 1\n1 2 0').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('2 1\n1 2 100').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('2 1\n1 3 4').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('2 1\n1 2').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('2 2\n1 2 4')).toEqual([{ line: 3, message: 'Expected 2 edge lines, found 1.' }]);
    expect(errorsOf('3 1\n1 2 4\n2 3 1').map((e) => e.line)).toEqual([3]);
    expect(errorsOf('x 1\n1 2 4\n1 2 x').map((e) => e.line)).toEqual([1, 3, 3]);
    const full = Array.from({ length: 24 }, () => '1 2 99').join('\n');
    expect(kruskal.parse(`12 24\n${full}`, {}).ok).toBe(true);
  });

  it('matches an independent reference on 300 random graphs (total, chosen ids, DSU roots)', () => {
    const rnd = mulberry32(61);
    for (let t = 0; t < 300; t++) {
      const n = 1 + Math.floor(rnd() * 12);
      const m = Math.floor(rnd() * 25);
      const edges = Array.from({ length: m }, () => ({
        u: 1 + Math.floor(rnd() * n),
        v: 1 + Math.floor(rnd() * n),
        w: 1 + Math.floor(rnd() * (t % 2 ? 4 : 99)),
      }));
      const input = { n, edges };
      const steps = kruskal.trace(input);
      expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
      const last = steps[steps.length - 1];
      const ref = reference(input);
      expect(last.vars.total).toBe(ref.total);
      expect([...(arr(last.vars.chosen).items)].sort((a, b) => a - b)).toEqual(ref.chosen);
      const accepted = last.view.graph.edges.filter((e) => e.state === 'tree').length;
      expect(accepted).toBe(ref.chosen.length);
      expect(last.view.sorted.filter((s) => s.state === 'accepted').map((s) => s.id).sort((a, b) => a - b)).toEqual(ref.chosen);
    }
  });

  it('keeps the forest and the parent array in agreement, and union by size holds', () => {
    const rnd = mulberry32(5);
    for (let t = 0; t < 100; t++) {
      const n = 2 + Math.floor(rnd() * 11);
      const edges = Array.from({ length: Math.floor(rnd() * 25) }, () => ({
        u: 1 + Math.floor(rnd() * n), v: 1 + Math.floor(rnd() * n), w: 1 + Math.floor(rnd() * 20),
      }));
      for (const s of kruskal.trace({ n, edges })) {
        const parent = arr(s.vars.parent).items;
        expect(parent).toHaveLength(n + 1);
        expect(parent[0]).toBe(0);
        expect(s.view.forest.parent).toEqual(parent);
        const sz = arr(s.vars.sz).items;
        // every root's size equals its tree's node count
        for (let r = 1; r <= n; r++) {
          if (parent[r] !== r) continue;
          let count = 0;
          for (let x = 1; x <= n; x++) {
            let y = x;
            while (parent[y] !== y) y = parent[y];
            if (y === r) count++;
          }
          expect(sz[r]).toBe(count);
        }
      }
    }
  });

  it('compresses a path: find of a deep node points it straight at the root', () => {
    // 1-2 (1), 3-4 (1), 1-3 (2) build two trees of size 2 then join (node 5 stays out, so no early break); 2-4 (3) finds through a depth-2 path.
    const steps = kruskal.trace({ n: 5, edges: [{ u: 1, v: 2, w: 1 }, { u: 3, v: 4, w: 1 }, { u: 1, v: 3, w: 2 }, { u: 2, v: 4, w: 3 }] });
    const finds = steps.filter((s) => s.line.some((l) => kruskal.code.split('\n')[l - 1].includes('return parent[x] = find(parent[x]);')));
    expect(finds.length).toBeGreaterThan(0);
    const compressing = finds.find((s) => s.view.forest.hot.length > 0);
    expect(compressing).toBeDefined();
    const forest = (compressing as typeof steps[number]).view.forest;
    for (const x of forest.hot) expect(forest.parent[x]).toBe(forest.root);
    expect(compressing?.narration).toContain('path compression');
  });

  it('highlights the lines each step kind depicts', () => {
    const lines = kruskal.code.split('\n');
    const rnd = mulberry32(17);
    const kinds = new Set<string>();
    for (let t = 0; t < 60; t++) {
      const n = 2 + Math.floor(rnd() * 8);
      const edges = Array.from({ length: Math.floor(rnd() * 16) }, () => ({
        u: 1 + Math.floor(rnd() * n), v: 1 + Math.floor(rnd() * n), w: 1 + Math.floor(rnd() * 9),
      }));
      for (const s of kruskal.trace({ n, edges })) {
        expect(s.line.length).toBeGreaterThan(0);
        for (const l of s.line) {
          expect(l).toBeGreaterThanOrEqual(1);
          expect(l).toBeLessThanOrEqual(lines.length);
        }
        expect(new Set(s.line).size).toBe(s.line.length);
        const text = s.line.map((l) => lines[l - 1]).join('\n');
        const current = s.view.sorted.filter((e) => e.state === 'current');
        if (text.includes('sz[a] += sz[b];')) {
          kinds.add('union');
          expect(text).toContain('if (sz[a] < sz[b]) swap(a, b);');
          expect(text).toContain('parent[b] = a;');
          expect(text).toContain('return true;');
        } else if (text.includes('total += w;')) {
          kinds.add('accept');
          expect(text).toContain('chosen.push_back(id);');
          expect(text).toContain('if ((int)chosen.size() == n - 1) break;');
        } else if (text.includes('return false;')) {
          kinds.add('compare');
          expect(text).toContain('if (a == b) return false;');
          expect(current).toHaveLength(1);
        } else if (text.includes('a = find(a);')) {
          kinds.add('find-a');
          expect(current).toHaveLength(1);
        } else if (text.includes('b = find(b);')) {
          kinds.add('find-b');
          expect(current).toHaveLength(1);
        } else if (text.includes('if (dsu.unite(u, v)) {')) {
          kinds.add('take');
          expect(text).toContain('for (auto [w, u, v, id] : edges)');
          expect(current).toHaveLength(1);
        } else if (text.includes('sort(edges.begin(), edges.end());')) {
          kinds.add('sort');
        } else if (text.includes('cout << total')) {
          kinds.add('final');
          expect(text).toContain('sort(chosen.begin(), chosen.end());');
        } else if (text.includes('DSU dsu(n);')) {
          kinds.add('dsu-init');
          expect(text).toContain('iota(parent.begin(), parent.end(), 0);');
        } else {
          kinds.add('read');
          expect(text).toContain('cin >> n >> m;');
        }
      }
    }
    expect([...kinds].sort()).toEqual(
      ['accept', 'compare', 'dsu-init', 'final', 'find-a', 'find-b', 'read', 'sort', 'take', 'union'],
    );
  });

  it('keeps the worst case under MAX_STEPS (12 nodes, 24 edges, every edge looked at)', () => {
    // A path 1-2-...-12 of cheap edges, then 13 heavier edges that all get rejected: nothing breaks early.
    const edges: MstInput['edges'] = [];
    for (let i = 1; i < 12; i++) edges.push({ u: i, v: i + 1, w: 1 + i });
    for (let i = 0; i < 13; i++) edges.push({ u: 1 + (i % 12), v: 1 + ((i * 5 + 3) % 12), w: 50 + i });
    expect(edges).toHaveLength(24);
    const steps = kruskal.trace({ n: 12, edges });
    expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
    expect(steps.length).toBeLessThan(200);
  });

  it('handles degenerate graphs: one node, no edges, only self-loops, disconnected', () => {
    for (const text of ['1 0', '3 0', '2 2\n1 1 5\n2 2 3', '4 2\n1 2 5\n3 4 2']) {
      const input = valueOf(text);
      const steps = kruskal.trace(input);
      const ref = reference(input);
      expect(steps[steps.length - 1].vars.total).toBe(ref.total);
    }
    const disconnected = kruskal.trace(valueOf('4 2\n1 2 5\n3 4 2'));
    expect(disconnected[disconnected.length - 1].narration).toContain('ไม่ครบ');
  });

  it('keeps node positions stable across steps', () => {
    const steps = kruskal.trace(valueOf(kruskal.examples[0].input));
    const first = steps[0].view.graph.nodes.map((nd) => [nd.x, nd.y]);
    for (const s of steps) expect(s.view.graph.nodes.map((nd) => [nd.x, nd.y])).toEqual(first);
  });

  it('uses the lesson terms in narration', () => {
    const text = kruskal.examples
      .flatMap((ex) => kruskal.trace(valueOf(ex.input)))
      .map((s) => s.narration)
      .join('\n');
    for (const term of ['unite', 'find', 'path compression', 'union by size', 'วง', 'กลุ่ม']) expect(text).toContain(term);
  });
});
