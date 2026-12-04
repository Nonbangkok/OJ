import dijkstra from '../../../features/visualizer/algorithms/dijkstra';
import type { DijkstraInput } from '../../../features/visualizer/algorithms/dijkstra';
import { mulberry32 } from '../../../features/visualizer/rng';
import { VISUALIZER } from '../../../config/constants';

const und: Record<string, string> = { graph: 'undirected' };
const dir: Record<string, string> = { graph: 'directed' };
const errorsOf = (text: string, options = und) => {
  const r = dijkstra.parse(text, options);
  return 'errors' in r ? r.errors : [];
};
const valueOf = (text: string, options = und): DijkstraInput => {
  const r = dijkstra.parse(text, options);
  if (!('value' in r)) throw new Error('parse failed');
  return r.value;
};
const INF = Number.POSITIVE_INFINITY;

function bellmanFord(input: DijkstraInput): number[] {
  const d = Array<number>(input.n + 1).fill(INF);
  d[input.s] = 0;
  for (let round = 0; round < input.n; round++) {
    for (const { u, v, w } of input.edges) {
      if (d[u] + w < d[v]) d[v] = d[u] + w;
      if (!input.directed && d[v] + w < d[u]) d[u] = d[v] + w;
    }
  }
  return d;
}

describe('dijkstra module', () => {
  it('parses every example, including an unreachable node', () => {
    expect(dijkstra.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of dijkstra.examples) {
      const options = { ...Object.fromEntries(dijkstra.options.map((o) => [o.key, o.defaultValue])), ...ex.options };
      expect(errorsOf(ex.input, options)).toEqual([]);
    }
    const unreachable = dijkstra.examples.some((ex) => {
      const options = { ...Object.fromEntries(dijkstra.options.map((o) => [o.key, o.defaultValue])), ...ex.options };
      const steps = dijkstra.trace(valueOf(ex.input, options));
      return steps[steps.length - 1].view.nodes.some((nd) => nd.label === '∞');
    });
    expect(unreachable).toBe(true);
  });

  it('parses a pasted sample with CRLF, trailing spaces and blank lines', () => {
    expect(valueOf('3 2 1 \r\n1 2 5\r\n2 3 0 \r\n\r\n')).toEqual({
      n: 3, s: 1, directed: false, edges: [{ u: 1, v: 2, w: 5 }, { u: 2, v: 3, w: 0 }],
    });
    expect(valueOf('2 1 2\n1 2 3', dir).directed).toBe(true);
  });

  it('rejects limits with the right line', () => {
    expect(errorsOf('').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('1 2').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('0 0 1').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('13 0 1').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('3 31 1').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('3 0 4').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('3 0 0').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('2 1 1\n1 2 100').some((e) => e.line === 2)).toBe(true);
    expect(errorsOf('2 1 1\n1 2 x').some((e) => e.line === 2)).toBe(true);
    expect(errorsOf('2 1 1\n1 2').some((e) => e.line === 2)).toBe(true);
    expect(errorsOf('3 2 1\n1 2 4\n3 1 1 1').some((e) => e.line === 3)).toBe(true);
    expect(valueOf('12 0 12').n).toBe(12);
    const maxEdges = Array.from({ length: 30 }, () => '1 2 99').join('\n');
    expect(dijkstra.parse(`12 30 1\n${maxEdges}`, und).ok).toBe(true);
  });

  it('rejects negative weights with the Bellman-Ford hint on that line', () => {
    expect(errorsOf('3 2 1\n1 2 4\n2 3 -1')).toEqual([
      { line: 3, message: 'Dijkstra ใช้กับน้ำหนักติดลบไม่ได้ (ลอง Bellman–Ford)' },
    ]);
  });

  it('rejects endpoints out of range on that line', () => {
    expect(errorsOf('3 2 1\n1 2 4\n2 4 1')).toEqual([expect.objectContaining({ line: 3 })]);
    expect(errorsOf('3 2 1\n0 2 4\n2 3 1')).toEqual([expect.objectContaining({ line: 2 })]);
    expect(errorsOf('3 1 1\n1 9 4\n').map((e) => e.line)).toEqual([2]);
  });

  it('names the first extra or next missing line on an edge count mismatch', () => {
    expect(errorsOf('3 2 1\n1 2 4')).toEqual([{ line: 3, message: 'Expected 2 edge lines, found 1.' }]);
    expect(errorsOf('3 2 1')).toEqual([{ line: 2, message: 'Expected 2 edge lines, found 0.' }]);
    expect(errorsOf('3 1 1\n1 2 4\n2 3 1\n1 3 1')).toEqual([{ line: 3, message: 'Expected 1 edge line, found 3.' }]);
  });

  it('lists errors in line order', () => {
    // The count error names line 3; the bad endpoint is on line 2, so it comes first.
    expect(errorsOf('3 1 1\n1 9 4\n2 3 1\n1 3 1').map((e) => e.line)).toEqual([2, 3]);
    expect(errorsOf('x 1 1\n1 2 4\n1 2 x').map((e) => e.line)).toEqual([1, 3, 3]);
  });

  it('mentions the green parent edges in the final narration only when there are some', () => {
    const final = (text: string, options = und) => {
      const steps = dijkstra.trace(valueOf(text, options));
      return steps[steps.length - 1];
    };
    const lone = final('3 0 2');
    expect(lone.view.edges.some((e) => e.state === 'tree')).toBe(false);
    expect(lone.narration).not.toContain('เส้นสีเขียว');
    const single = final('1 0 1');
    expect(single.narration).not.toContain('เส้นสีเขียว');
    const partial = final('3 1 1\n1 2 4', dir);
    expect(partial.view.edges.some((e) => e.state === 'tree')).toBe(true);
    expect(partial.narration).toContain('เส้นสีเขียว');
    expect(final('5 6 1\n1 2 7\n1 3 2\n3 2 3\n2 4 1\n3 4 8\n4 5 4').narration).toContain('เส้นสีเขียว');
  });

  it('codeFor changes the adj[v] line only, with the same line count', () => {
    const codeFor = dijkstra.codeFor as (o: Record<string, string>) => string;
    expect(codeFor).toBeDefined();
    const u = codeFor(und);
    const d = codeFor(dir);
    expect(u.split('\n').length).toBe(dijkstra.code.split('\n').length);
    expect(d.split('\n').length).toBe(u.split('\n').length);
    expect(u).toContain('adj[v].push_back({u, w});');
    expect(d).not.toContain('adj[v].push_back({u, w});');
    expect(u).toContain('priority_queue<pair<long long, int>, vector<pair<long long, int>>, greater<>> pq;');
    expect(u).toContain('if (d > dist[u]) continue;');
    expect(u).toContain('cin >> n >> m >> s;');
  });

  it('traces the degenerate graphs without throwing and shows infinity for unreachable nodes', () => {
    const cases: [string, Record<string, string>][] = [
      ['1 0 1', und],
      ['1 1 1\n1 1 5', und],
      ['1 1 1\n1 1 5', dir],
      ['3 0 2', und],
      ['3 1 1\n1 2 4', dir],
      ['2 3 1\n1 2 5\n1 2 2\n2 1 1', dir],
      ['2 3 1\n1 2 5\n1 2 2\n2 1 1', und],
      ['4 3 1\n1 1 0\n2 2 3\n3 4 1', und],
    ];
    for (const [text, options] of cases) {
      const input = valueOf(text, options);
      const steps = dijkstra.trace(input);
      expect(steps.length).toBeGreaterThan(0);
      const last = steps[steps.length - 1];
      const ref = bellmanFord(input);
      last.view.nodes.forEach((nd) => expect(nd.label).toBe(ref[nd.id] === INF ? '∞' : String(ref[nd.id])));
      expect(last.view.nodes).toHaveLength(input.n);
    }
    const lone = dijkstra.trace(valueOf('3 0 2'));
    const last = lone[lone.length - 1];
    expect(last.view.nodes.map((nd) => nd.label)).toEqual(['∞', '0', '∞']);
    expect(last.vars.dist).toEqual({ kind: 'array', items: [null, '∞', 0, '∞'] });
    expect(last.view.edges).toEqual([]);
  });

  it('keeps node positions stable across steps and inside the box', () => {
    const steps = dijkstra.trace(valueOf('4 4 1\n1 2 1\n2 3 1\n3 4 1\n1 4 9'));
    const first = steps[0].view.nodes.map((nd) => [nd.x, nd.y]);
    for (const s of steps) {
      expect(s.view.nodes.map((nd) => [nd.x, nd.y])).toEqual(first);
      for (const nd of s.view.nodes) {
        expect(nd.x).toBeGreaterThanOrEqual(0.06 - 1e-9);
        expect(nd.x).toBeLessThanOrEqual(0.94 + 1e-9);
      }
    }
  });

  it('final distances equal Bellman-Ford on 200 random graphs, both directions', () => {
    const rnd = mulberry32(4);
    for (let t = 0; t < 200; t++) {
      const n = 1 + Math.floor(rnd() * 12);
      const m = Math.floor(rnd() * 31);
      const edges = Array.from({ length: m }, () => ({
        u: 1 + Math.floor(rnd() * n),
        v: 1 + Math.floor(rnd() * n),
        w: Math.floor(rnd() * 100),
      }));
      const s = 1 + Math.floor(rnd() * n);
      for (const directed of [false, true]) {
        const input: DijkstraInput = { n, s, directed, edges };
        const steps = dijkstra.trace(input);
        expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
        const last = steps[steps.length - 1];
        const ref = bellmanFord(input);
        expect(last.view.nodes.map((nd) => nd.label)).toEqual(
          Array.from({ length: n }, (_, i) => (ref[i + 1] === INF ? '∞' : String(ref[i + 1]))),
        );
        // tree edges form a shortest-path tree: one per reached non-source node
        const reached = ref.slice(1).filter((d) => d !== INF).length;
        expect(last.view.edges.filter((e) => e.state === 'tree')).toHaveLength(reached - 1);
        expect(last.view.nodes.every((nd) => nd.state === 'settled' || nd.label === '∞')).toBe(true);
      }
    }
  });

  it('keeps n=12, m=30 under MAX_STEPS in both directions', () => {
    const edges = Array.from({ length: 30 }, (_, i) => ({ u: 1 + (i % 12), v: 1 + ((i * 5 + 3) % 12), w: 99 - i }));
    for (const directed of [false, true]) {
      const steps = dijkstra.trace({ n: 12, s: 1, directed, edges });
      expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
    }
  });

  it('highlights the lines each step kind depicts', () => {
    const rnd = mulberry32(9);
    const lines = (dijkstra.codeFor as (o: Record<string, string>) => string)(und).split('\n');
    const kinds = new Set<string>();
    for (let t = 0; t < 60; t++) {
      const n = 2 + Math.floor(rnd() * 8);
      const m = Math.floor(rnd() * 20);
      const edges = Array.from({ length: m }, () => ({
        u: 1 + Math.floor(rnd() * n), v: 1 + Math.floor(rnd() * n), w: Math.floor(rnd() * 10),
      }));
      const steps = dijkstra.trace({ n, s: 1, directed: false, edges });
      for (const s of steps) {
        expect(s.line.length).toBeGreaterThan(0);
        for (const l of s.line) {
          expect(l).toBeGreaterThanOrEqual(1);
          expect(l).toBeLessThanOrEqual(lines.length);
        }
        expect(new Set(s.line).size).toBe(s.line.length);
        const text = s.line.map((l) => lines[l - 1]).join('\n');
        const activeEdges = s.view.edges.filter((e) => e.state === 'active');
        if (text.includes('parent[v] = u;')) {
          kinds.add('improve');
          expect(text).toContain('dist[v] = dist[u] + w;');
          expect(text).toContain('pq.push({dist[v], v});');
          expect(activeEdges).toHaveLength(1);
        } else if (text.includes('// relax')) {
          kinds.add('no-improve');
          expect(activeEdges).toHaveLength(1);
        } else if (text.includes('pq.pop();')) {
          // Every pop evaluates the stale check, so both kinds light it; vars tell them apart.
          expect(text).toContain('if (d > dist[u]) continue;');
          const { d, u } = s.vars as { d: number; u: number };
          const dist = (s.vars.dist as unknown as { items: (number | string | null)[] }).items;
          kinds.add(d > (dist[u] as number) ? 'stale' : 'pop');
          expect(s.view.nodes.filter((nd) => nd.state === 'current')).toHaveLength(1);
        } else if (text.includes('cout')) {
          kinds.add('final');
          expect(s.view.nodes.some((nd) => nd.state === 'current')).toBe(false);
        } else {
          kinds.add('init');
          expect(text).toContain('pq.push({0, s});');
        }
      }
    }
    expect([...kinds].sort()).toEqual(['final', 'improve', 'init', 'no-improve', 'pop', 'stale']);
  });

  it('uses the lesson terms in narration (relax, lock, heap) and not the old paraphrases', () => {
    const steps = dijkstra.trace(valueOf('3 3 1\n1 2 5\n1 3 1\n3 2 1', dir));
    const text = steps.map((st) => st.narration).join('\n');
    expect(text).toContain('relax');
    expect(text).toContain('ล็อก');
    expect(text).not.toMatch(/ผ่อนคลาย|สุดทางแล้ว|ลงคิว/);
  });

  it('tints the relaxed dist[v] and points u and v at their cells', () => {
    const steps = dijkstra.trace(valueOf('3 3 1\n1 2 5\n1 3 1\n3 2 1', dir));
    type Dist = { kind: 'array'; items: unknown[]; highlight?: number[]; marks?: Record<string, number> };
    for (const s of steps) {
      const dist = s.vars.dist as unknown as Dist;
      expect(dist.kind).toBe('array');
      const improved = /อัปเดต dist\[(\d+)\]/.exec(s.narration);
      expect(dist.highlight).toEqual(improved ? [Number(improved[1])] : undefined);
      if (typeof s.vars.u === 'number') expect(dist.marks?.u).toBe(s.vars.u);
      if (typeof s.vars.v === 'number') expect(dist.marks?.v).toBe(s.vars.v);
    }
    expect(steps.some((s) => (s.vars.dist as unknown as Dist).highlight !== undefined)).toBe(true);
  });

  it('shows the pq as (d, u) pairs, smallest first, and a stale pop is skipped', () => {
    // Triangle 1-2 (5), 1-3 (1), 3-2 (1): (5,2) goes in first, 3 then improves dist[2] to 2, so (5,2) pops stale.
    const input = valueOf('3 3 1\n1 2 5\n1 3 1\n3 2 1', dir);
    const steps = dijkstra.trace(input);
    const pqs = steps.map((s) => (s.vars.pq as unknown as { kind: 'pairs'; items: [number, number][] }).items.map(([d, u]) => `(${d},${u})`));
    expect(steps[0].vars.pq).toEqual({ kind: 'pairs', items: [[0, 1]] });
    expect(pqs.some((q) => q.join() === '(1,3),(5,2)')).toBe(true);
    expect(steps.some((s) => /ของหมดอายุ/.test(s.narration))).toBe(true);
  });
});
