import stateDijkstra from '../../../../features/visualizer/algorithms/graphs/stateDijkstra';
import type { StateDijkstraInput } from '../../../../features/visualizer/algorithms/graphs/stateDijkstra';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';

const errorsOf = (text: string) => {
  const r = stateDijkstra.parse(text, {});
  return 'errors' in r ? r.errors : [];
};
const valueOf = (text: string): StateDijkstraInput => {
  const r = stateDijkstra.parse(text, {});
  if (!('value' in r)) throw new Error('parse failed');
  return r.value;
};

/** Independent reference: Bellman-Ford over the 2n-state graph (no priority queue). */
function reference(input: StateDijkstraInput): number {
  const { n, shop, edges } = input;
  const d = Array.from({ length: n + 1 }, () => [Infinity, Infinity]);
  d[1][shop[1]] = 0;
  for (let round = 0; round < 2 * n + 2; round++) {
    for (const { u, v, w } of edges) {
      for (const [a, b] of [[u, v], [v, u]]) {
        for (let bit = 0; bit < 2; bit++) {
          const nb = bit | shop[b];
          if (d[a][bit] + w < d[b][nb]) d[b][nb] = d[a][bit] + w;
        }
      }
    }
  }
  return d[n][1] === Infinity ? -1 : d[n][1];
}

describe('state-graph Dijkstra module', () => {
  it('parses every example; the default is the lesson sample and prints 8', () => {
    expect(stateDijkstra.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of stateDijkstra.examples) expect(errorsOf(ex.input)).toEqual([]);
    const steps = stateDijkstra.trace(valueOf(stateDijkstra.examples[0].input));
    expect(steps.at(-1)?.vars.answer).toBe(8);
    expect(steps.length).toBeGreaterThanOrEqual(15);
    expect(steps.length).toBeLessThanOrEqual(80);
    expect(steps.at(-1)?.view.nodes.map((nd) => nd.label)).toEqual(['0|8', '2|10', '3|5', '∞|4*', '4|8']);
  });

  it('parses an input with no shops and rejects limits on the right line', () => {
    expect(valueOf('2 1 0\n1 2 5')).toEqual({ n: 2, shop: [0, 0, 0], edges: [{ u: 1, v: 2, w: 5 }] });
    expect(valueOf('3 1 2\n2 3\n1 2 5\r\n').shop).toEqual([0, 0, 1, 1]);
    expect(errorsOf('').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('9 0 0').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('3 0 4').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('3 1 1\n5\n1 2 3').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('3 1 2\n1\n1 2 3').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('3 1 1').map((e) => e.line)).toEqual([2, 3]);
    expect(errorsOf('3 1 0\n1 2 100').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('3 1 0\n1 2')).toEqual([expect.objectContaining({ line: 2 })]);
    expect(errorsOf('3 2 0\n1 2 1')).toEqual([{ line: 3, message: 'Expected 2 road lines, found 1.' }]);
  });

  it('matches the reference answer on 300 random graphs and stays under MAX_STEPS', () => {
    const rnd = mulberry32(808);
    for (let t = 0; t < 300; t++) {
      const n = 1 + Math.floor(rnd() * 8);
      const shop = [0, ...Array.from({ length: n }, () => (rnd() < 0.3 ? 1 : 0))];
      const edges = Array.from({ length: Math.floor(rnd() * 15) }, () => ({
        u: 1 + Math.floor(rnd() * n), v: 1 + Math.floor(rnd() * n), w: Math.floor(rnd() * 20),
      }));
      const input: StateDijkstraInput = { n, shop, edges };
      const steps = stateDijkstra.trace(input);
      expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
      expect(steps.at(-1)?.vars.answer).toBe(reference(input));
    }
  });

  it('keeps the worst case (8 cities, 20 roads, shops everywhere) under MAX_STEPS', () => {
    const edges = Array.from({ length: 20 }, (_, i) => ({ u: 1 + (i % 8), v: 1 + ((i * 3 + 2) % 8), w: 99 - i * 4 }));
    const shop = [0, 0, 1, 0, 1, 0, 1, 0, 1];
    expect(stateDijkstra.trace({ n: 8, shop, edges }).length).toBeLessThan(VISUALIZER.MAX_STEPS);
  });

  it('highlights the lines each step kind depicts', () => {
    const rnd = mulberry32(42);
    const lines = stateDijkstra.code.split('\n');
    const kinds = new Set<string>();
    for (let t = 0; t < 80; t++) {
      const n = 2 + Math.floor(rnd() * 6);
      const shop = [0, ...Array.from({ length: n }, () => (rnd() < 0.4 ? 1 : 0))];
      const edges = Array.from({ length: Math.floor(rnd() * 12) }, () => ({
        u: 1 + Math.floor(rnd() * n), v: 1 + Math.floor(rnd() * n), w: Math.floor(rnd() * 6),
      }));
      for (const s of stateDijkstra.trace({ n, shop, edges })) {
        expect(s.line.length).toBeGreaterThan(0);
        for (const l of s.line) expect(l >= 1 && l <= lines.length).toBe(true);
        const text = s.line.map((l) => lines[l - 1]).join('\n');
        if (text.includes('dist[v][nb] = d + w;')) {
          kinds.add('improve');
          expect(text).toContain('pq.push({dist[v][nb], v, nb});');
          expect(text).toContain('int nb = b | shop[v];');
          expect(s.view.edges.filter((e) => e.state === 'active')).toHaveLength(1);
        } else if (text.includes('int nb = b | shop[v];')) {
          kinds.add('no-gain');
        } else if (text.includes('if (d > dist[u][b]) continue;')) {
          kinds.add(s.narration.includes('เป็นของหมดอายุ') ? 'stale' : 'pop');
          expect(text).toContain('pq.pop();');
        } else if (text.includes('cout')) {
          kinds.add('print');
        } else {
          kinds.add('init');
          expect(text).toContain('pq.push({0, 1, shop[1]});');
        }
      }
    }
    expect([...kinds].sort()).toEqual(['improve', 'init', 'no-gain', 'pop', 'print', 'stale']);
  });

  it('numbers the dist matrix rows by city, so dist[5] is row 5', () => {
    const input = valueOf(stateDijkstra.examples[0].input);
    const steps = stateDijkstra.trace(input);
    const last = steps[steps.length - 1].vars.dist as unknown as { rows: (number | string | null)[][] };
    expect(last.rows).toHaveLength(input.n + 1);
    expect(last.rows[0]).toEqual([null, null]);
    const hl = steps.map((st) => (st.vars.dist as unknown as { highlight?: [number, number][] }).highlight).find((h) => h && h.length > 0);
    expect(hl?.[0][0]).toBeGreaterThanOrEqual(1);
  });
});
