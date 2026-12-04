import bellmanFord from '../../../../features/visualizer/algorithms/graphs/bellmanFord';
import type { BellmanFordInput } from '../../../../features/visualizer/algorithms/graphs/bellmanFord';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';

const errorsOf = (text: string) => {
  const r = bellmanFord.parse(text, {});
  return 'errors' in r ? r.errors : [];
};
const valueOf = (text: string): BellmanFordInput => {
  const r = bellmanFord.parse(text, {});
  if (!('value' in r)) throw new Error('parse failed');
  return r.value;
};
const items = (v: unknown): (number | string | null)[] => (v as { items: (number | string | null)[] }).items;
const INF = Number.POSITIVE_INFINITY;

/** Independent reference: n - 1 passes, then ask whether any edge still relaxes. */
function reference(input: BellmanFordInput): { dist: number[]; negativeCycle: boolean } {
  const d = Array<number>(input.n + 1).fill(INF);
  d[1] = 0;
  const relaxable = () => input.edges.some(({ u, v, w }) => d[u] !== INF && d[u] + w < d[v]);
  for (let pass = 1; pass < input.n; pass++) {
    for (const { u, v, w } of input.edges) if (d[u] !== INF && d[u] + w < d[v]) d[v] = d[u] + w;
  }
  return { dist: d, negativeCycle: relaxable() };
}

describe('Bellman-Ford module', () => {
  it('parses every example; the default runs 15 to 40 steps; one example has a negative cycle', () => {
    expect(bellmanFord.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of bellmanFord.examples) expect(errorsOf(ex.input)).toEqual([]);
    const n = bellmanFord.trace(valueOf(bellmanFord.examples[0].input)).length;
    expect(n).toBeGreaterThanOrEqual(15);
    expect(n).toBeLessThanOrEqual(40);
    const cycle = bellmanFord.examples.some((ex) => reference(valueOf(ex.input)).negativeCycle);
    expect(cycle).toBe(true);
  });

  it('parses a pasted sample and rejects limits on the right line', () => {
    expect(valueOf('3 2 \r\n1 2 -4 \r\n2 3 5\r\n\r\n')).toEqual({ n: 3, edges: [{ u: 1, v: 2, w: -4 }, { u: 2, v: 3, w: 5 }] });
    expect(errorsOf('').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('1').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('11 0').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('3 25').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('3 2\n1 2 21\n2 3 1').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('3 2\n1 2 x\n2 3 1').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('3 2\n1 2\n2 3 1').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('3 2\n1 4 1\n2 3 1').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('3 2\n1 2 1')).toEqual([{ line: 3, message: 'Expected 2 edge lines, found 1.' }]);
    expect(errorsOf('3 1\n1 2 -20\n').length).toBe(0);
    const maxEdges = Array.from({ length: 24 }, () => '1 2 -20').join('\n');
    expect(bellmanFord.parse(`10 24\n${maxEdges}`, {}).ok).toBe(true);
  });

  it('matches the reference on 300 random graphs: distances, or the negative-cycle verdict', () => {
    const rnd = mulberry32(2024);
    for (let t = 0; t < 300; t++) {
      const n = 1 + Math.floor(rnd() * 10);
      const m = Math.floor(rnd() * 25);
      const edges = Array.from({ length: m }, () => ({
        u: 1 + Math.floor(rnd() * n),
        v: 1 + Math.floor(rnd() * n),
        w: Math.floor(rnd() * 25) - 8,
      }));
      const input: BellmanFordInput = { n, edges };
      const steps = bellmanFord.trace(input);
      expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
      const last = steps[steps.length - 1];
      const ref = reference(input);
      expect(last.vars.negativeCycle).toBe(ref.negativeCycle);
      if (ref.negativeCycle) {
        expect(last.narration).toContain('NEGATIVE CYCLE');
      } else {
        expect(items(last.vars.dist)).toEqual([null, ...ref.dist.slice(1).map((d) => (d === INF ? '∞' : d))]);
        expect(last.view.nodes.map((nd) => nd.label)).toEqual(ref.dist.slice(1).map((d) => (d === INF ? '∞' : String(d))));
        expect(last.view.nodes.every((nd) => nd.state === 'settled' || nd.label === '∞')).toBe(true);
      }
    }
  });

  it('keeps the worst case (10 nodes, 24 negative edges) under MAX_STEPS', () => {
    const edges = Array.from({ length: 24 }, (_, i) => ({ u: 1 + (i % 10), v: 1 + ((i + 1) % 10), w: -20 }));
    const steps = bellmanFord.trace({ n: 10, edges });
    expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
    expect(steps[steps.length - 1].vars.negativeCycle).toBe(true);
  });

  it('runs a Nth round that checks for a negative cycle and stops early when nothing changes', () => {
    const rounds = (text: string) => bellmanFord.trace(valueOf(text)).filter((s) => s.narration.startsWith('รอบที่')).length;
    expect(rounds('4 4\n1 2 4\n2 3 -2\n3 4 3\n4 2 -2')).toBe(4);
    // dist settles after one pass, the second pass changes nothing and breaks
    expect(rounds('3 2\n1 2 1\n2 3 1')).toBe(2);
    const cycle = bellmanFord.trace(valueOf('4 4\n1 2 4\n2 3 -2\n3 4 3\n4 2 -2'));
    expect(cycle.some((s) => s.narration.includes('รอบที่ 4') && s.narration.includes('วงจรลบ'))).toBe(true);
  });

  it('highlights the changed dist cell and lights the lines each step kind depicts', () => {
    const rnd = mulberry32(15);
    const lines = bellmanFord.code.split('\n');
    const kinds = new Set<string>();
    for (let t = 0; t < 60; t++) {
      const n = 2 + Math.floor(rnd() * 7);
      const edges = Array.from({ length: Math.floor(rnd() * 14) }, () => ({
        u: 1 + Math.floor(rnd() * n), v: 1 + Math.floor(rnd() * n), w: Math.floor(rnd() * 15) - 4,
      }));
      for (const s of bellmanFord.trace({ n, edges })) {
        expect(s.line.length).toBeGreaterThan(0);
        for (const l of s.line) expect(l >= 1 && l <= lines.length).toBe(true);
        const text = s.line.map((l) => lines[l - 1]).join('\n');
        const active = s.view.edges.filter((e) => e.state === 'active');
        const dist = s.vars.dist as { highlight?: number[] };
        if (text.includes('dist[v] = dist[u] + w;')) {
          kinds.add('relax');
          expect(text).toContain('changed = true;');
          expect(text).toContain('dist[u] != INF && dist[u] + w < dist[v]');
          expect(active).toHaveLength(1);
          expect(dist.highlight).toEqual([s.vars.v]);
        } else if (text.includes('dist[u] != INF')) {
          kinds.add(s.narration.includes('ยังไปไม่ถึง') ? 'unreached' : 'no-gain');
          expect(active).toHaveLength(1);
          expect(dist.highlight).toBeUndefined();
        } else if (text.includes('if (!changed) break;')) {
          kinds.add('round-end');
        } else if (text.includes('NEGATIVE CYCLE')) {
          kinds.add('cycle');
        } else if (text.includes('cout << "INF "')) {
          kinds.add('print');
        } else if (text.includes('int round = 1')) {
          kinds.add('round-start');
          expect(text).toContain('changed = false;');
        } else {
          kinds.add('init');
          expect(text).toContain('dist[1] = 0;');
        }
      }
    }
    expect([...kinds].sort()).toEqual(['cycle', 'init', 'no-gain', 'print', 'relax', 'round-end', 'round-start', 'unreached']);
  });

  it('shows dist and changed as variables and keeps the nodes still', () => {
    const steps = bellmanFord.trace(valueOf('3 3\n1 2 2\n1 3 5\n3 2 -4'));
    const first = steps[0].view.nodes.map((nd) => [nd.x, nd.y]);
    for (const s of steps) {
      expect(s.view.nodes.map((nd) => [nd.x, nd.y])).toEqual(first);
      expect(s.vars.dist).toBeDefined();
    }
    expect(steps.some((s) => typeof s.vars.changed === 'boolean')).toBe(true);
  });
});
