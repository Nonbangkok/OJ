import graphBfs from '../../../../features/visualizer/algorithms/graphs/graphBfs';
import type { GraphInput } from '../../../../features/visualizer/algorithms/graphs/graphInput';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';

const und = { graph: 'undirected' };
const dir = { graph: 'directed' };
const errorsOf = (text: string, options: Record<string, string> = und) => {
  const r = graphBfs.parse(text, options);
  return 'errors' in r ? r.errors : [];
};
const valueOf = (text: string, options: Record<string, string> = und): GraphInput => {
  const r = graphBfs.parse(text, options);
  if (!('value' in r)) throw new Error('parse failed');
  return r.value;
};

/** Independent reference: repeated relaxation over the edge list, no queue. */
function referenceDist(input: GraphInput): number[] {
  const d = Array<number>(input.n + 1).fill(-1);
  d[input.s] = 0;
  for (let round = 0; round < input.n; round++) {
    for (const { u, v } of input.edges) {
      const both = input.directed ? [[u, v]] : [[u, v], [v, u]];
      for (const [a, b] of both) if (d[a] !== -1 && (d[b] === -1 || d[a] + 1 < d[b])) d[b] = d[a] + 1;
    }
  }
  return d;
}

const items = (v: unknown): (number | string | null)[] => (v as { items: (number | string | null)[] }).items;

describe('graph BFS module', () => {
  it('parses every example, and the default shows an unreachable node', () => {
    expect(graphBfs.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of graphBfs.examples) {
      expect(errorsOf(ex.input, { ...und, ...ex.options })).toEqual([]);
    }
    const first = graphBfs.examples[0];
    const steps = graphBfs.trace(valueOf(first.input, { ...und, ...first.options }));
    expect(steps.length).toBeGreaterThanOrEqual(15);
    expect(steps.length).toBeLessThanOrEqual(40);
  });

  it('parses a pasted sample with CRLF, trailing spaces and blank lines', () => {
    expect(valueOf('3 2 1 \r\n1 2\r\n2 3 \r\n\r\n')).toEqual({ n: 3, s: 1, directed: false, edges: [{ u: 1, v: 2 }, { u: 2, v: 3 }] });
    expect(valueOf('2 1 2\n1 2', dir).directed).toBe(true);
  });

  it('rejects limits on the right line', () => {
    expect(errorsOf('').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('1 2').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('0 0 1').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('13 0 1').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('3 31 1').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('3 0 4').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('3 1 1\n1 4').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('3 1 1\n1 2 5').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('3 2 1\n1 2')).toEqual([{ line: 3, message: 'Expected 2 edge lines, found 1.' }]);
    expect(valueOf('12 0 12').n).toBe(12);
    const maxEdges = Array.from({ length: 30 }, () => '1 2').join('\n');
    expect(graphBfs.parse(`12 30 1\n${maxEdges}`, und).ok).toBe(true);
  });

  it('codeFor only swaps the adj[v] line and keeps the line count', () => {
    const codeFor = graphBfs.codeFor as (o: Record<string, string>) => string;
    const u = codeFor(und);
    const d = codeFor(dir);
    expect(u).toBe(graphBfs.code);
    expect(d.split('\n')).toHaveLength(u.split('\n').length);
    expect(u).toContain('adj[v].push_back(u);');
    expect(d).not.toContain('adj[v].push_back(u);');
    expect(u).toContain('if (dist[v] == -1) {');
    expect(u).toContain('cin >> n >> m >> s;');
  });

  it('final dist equals the reference on 200 random graphs, both directions, and stays under MAX_STEPS', () => {
    const rnd = mulberry32(31);
    for (let t = 0; t < 200; t++) {
      const n = 1 + Math.floor(rnd() * 12);
      const m = Math.floor(rnd() * 31);
      const edges = Array.from({ length: m }, () => ({ u: 1 + Math.floor(rnd() * n), v: 1 + Math.floor(rnd() * n) }));
      const s = 1 + Math.floor(rnd() * n);
      for (const directed of [false, true]) {
        const input: GraphInput = { n, s, directed, edges };
        const steps = graphBfs.trace(input);
        expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
        const last = steps[steps.length - 1];
        const ref = referenceDist(input);
        expect(items(last.vars.dist)).toEqual([null, ...ref.slice(1)]);
        expect(last.view.nodes.map((nd) => nd.label)).toEqual(ref.slice(1).map(String));
        // popped order is by non-decreasing distance and covers exactly the reached nodes
        const order = items(last.vars.order) as number[];
        expect(order.map((v) => ref[v])).toEqual([...order.map((v) => ref[v])].sort((a, b) => a - b));
        expect([...order].sort((a, b) => a - b)).toEqual(ref.map((d, v) => (d >= 0 && v > 0 ? v : 0)).filter(Boolean));
        // one tree edge per reached node other than s
        expect(last.view.edges.filter((e) => e.state === 'tree')).toHaveLength(order.length - 1);
      }
    }
  });

  it('keeps the worst case (12 nodes, 30 edges) well under MAX_STEPS', () => {
    const edges = Array.from({ length: 30 }, (_, i) => ({ u: 1 + (i % 12), v: 1 + ((i * 5 + 3) % 12) }));
    for (const directed of [false, true]) {
      expect(graphBfs.trace({ n: 12, s: 1, directed, edges }).length).toBeLessThan(VISUALIZER.MAX_STEPS);
    }
  });

  it('highlights the lines each step kind depicts', () => {
    const rnd = mulberry32(5);
    const lines = graphBfs.code.split('\n');
    const kinds = new Set<string>();
    for (let t = 0; t < 60; t++) {
      const n = 2 + Math.floor(rnd() * 8);
      const edges = Array.from({ length: Math.floor(rnd() * 14) }, () => ({ u: 1 + Math.floor(rnd() * n), v: 1 + Math.floor(rnd() * n) }));
      const steps = graphBfs.trace({ n, s: 1, directed: false, edges });
      for (const s of steps) {
        expect(s.line.length).toBeGreaterThan(0);
        for (const l of s.line) expect(l >= 1 && l <= lines.length).toBe(true);
        const text = s.line.map((l) => lines[l - 1]).join('\n');
        const active = s.view.edges.filter((e) => e.state === 'active');
        if (text.includes('dist[v] = dist[u] + 1;')) {
          kinds.add('discover');
          expect(text).toContain('q.push(v);');
          expect(text).toContain('if (dist[v] == -1) {');
          expect(active).toHaveLength(1);
        } else if (text.includes('if (dist[v] == -1) {')) {
          kinds.add('seen');
          expect(active).toHaveLength(1);
        } else if (text.includes('q.pop();')) {
          kinds.add('pop');
          expect(text).toContain('int u = q.front();');
          expect(s.view.nodes.filter((nd) => nd.state === 'current')).toHaveLength(1);
        } else if (text.includes('cout')) {
          kinds.add('final');
          expect(s.view.nodes.some((nd) => nd.state === 'current')).toBe(false);
        } else {
          kinds.add('init');
          expect(text).toContain('q.push(s);');
        }
      }
    }
    expect([...kinds].sort()).toEqual(['discover', 'final', 'init', 'pop', 'seen']);
  });

  it('draws no weights, keeps the nodes still, and shows the queue as a queue variable', () => {
    const steps = graphBfs.trace(valueOf('4 3 1\n1 2\n1 3\n3 4'));
    const first = steps[0].view.nodes.map((nd) => [nd.x, nd.y]);
    for (const s of steps) {
      expect(s.view.nodes.map((nd) => [nd.x, nd.y])).toEqual(first);
      for (const e of s.view.edges) expect(String(e.w)).toBe('');
    }
    expect(steps[0].vars.q).toEqual({ kind: 'queue', items: [1] });
    const popped = steps.find((s) => s.narration.includes('หยิบ'));
    expect(popped?.vars.u).toBe(1);
  });

  it('narrates with the lesson terms (queue, ชั้น) and never the old paraphrases', () => {
    const text = graphBfs.trace(valueOf('3 2 1\n1 2\n2 3')).map((s) => s.narration).join('\n');
    expect(text).toContain('queue');
    expect(text).toContain('dist');
    expect(text).not.toMatch(/ผ่อนคลาย|คิว /);
  });
});
