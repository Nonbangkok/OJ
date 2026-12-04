import treeDiameter from '../../../../features/visualizer/algorithms/graphs/treeDiameter';
import type { TreeDiameterInput } from '../../../../features/visualizer/algorithms/graphs/treeDiameter';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';

const errorsOf = (text: string) => {
  const r = treeDiameter.parse(text, {});
  return 'errors' in r ? r.errors : [];
};
const valueOf = (text: string): TreeDiameterInput => {
  const r = treeDiameter.parse(text, {});
  if (!('value' in r)) throw new Error('parse failed');
  return r.value;
};

/** Independent reference: all-pairs distances by Floyd-Warshall; the diameter is the largest. */
function referenceDiameter(input: TreeDiameterInput): number {
  const d = Array.from({ length: input.n }, (_, i) => Array.from({ length: input.n }, (_, j) => (i === j ? 0 : Infinity)));
  for (const { u, v } of input.edges) d[u - 1][v - 1] = d[v - 1][u - 1] = 1;
  for (let k = 0; k < input.n; k++) for (let i = 0; i < input.n; i++) for (let j = 0; j < input.n; j++) d[i][j] = Math.min(d[i][j], d[i][k] + d[k][j]);
  return Math.max(...d.flat());
}

describe('tree diameter module', () => {
  it('parses every example; the default is the lesson tree and reports 5 edges from 6 to 7', () => {
    expect(treeDiameter.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of treeDiameter.examples) expect(errorsOf(ex.input)).toEqual([]);
    const steps = treeDiameter.trace(valueOf(treeDiameter.examples[0].input));
    const last = steps[steps.length - 1];
    expect(last.vars).toMatchObject({ a: 6, b: 7, diameter: 5 });
    expect(steps.length).toBeGreaterThanOrEqual(15);
    expect(steps.length).toBeLessThanOrEqual(60);
  });

  it('rejects limits on the right line, cycles included', () => {
    expect(errorsOf('').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('11').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('3\n1 4\n2 3').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('3\n1 2\n2 3\n3 1').map((e) => e.line)).toEqual([4]);
    expect(errorsOf('3\n1 2')).toEqual([{ line: 3, message: 'Expected 2 edge lines, found 1.' }]);
  });

  it('matches the reference diameter and its endpoints are that far apart, on 300 random trees', () => {
    const rnd = mulberry32(606);
    for (let t = 0; t < 300; t++) {
      const n = 1 + Math.floor(rnd() * 10);
      const edges = Array.from({ length: n - 1 }, (_, i) => {
        const p = 1 + Math.floor(rnd() * (i + 1));
        return rnd() < 0.5 ? { u: p, v: i + 2 } : { u: i + 2, v: p };
      });
      const input: TreeDiameterInput = { n, edges };
      const steps = treeDiameter.trace(input);
      expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
      const last = steps[steps.length - 1];
      expect(last.vars.diameter).toBe(referenceDiameter(input));
      // the green path has exactly `diameter` edges
      expect(last.view.edges.filter((e) => e === 'tree')).toHaveLength(last.vars.diameter as number);
    }
  });

  it('keeps node-10 chains and stars under MAX_STEPS', () => {
    const chain = Array.from({ length: 9 }, (_, i) => ({ u: i + 1, v: i + 2 }));
    const star = Array.from({ length: 9 }, (_, i) => ({ u: 1, v: i + 2 }));
    for (const edges of [chain, star]) expect(treeDiameter.trace({ n: 10, edges }).length).toBeLessThan(VISUALIZER.MAX_STEPS);
  });

  it('highlights the lines each step kind depicts', () => {
    const rnd = mulberry32(31);
    const lines = treeDiameter.code.split('\n');
    const kinds = new Set<string>();
    for (let t = 0; t < 40; t++) {
      const n = 1 + Math.floor(rnd() * 8);
      const edges = Array.from({ length: n - 1 }, (_, i) => ({ u: 1 + Math.floor(rnd() * (i + 1)), v: i + 2 }));
      for (const s of treeDiameter.trace({ n, edges })) {
        expect(s.line.length).toBeGreaterThan(0);
        for (const l of s.line) expect(l >= 1 && l <= lines.length).toBe(true);
        const text = s.line.map((l) => lines[l - 1]).join('\n');
        if (text.includes('dist[v] = dist[u] + 1;')) {
          kinds.add('discover');
          expect(text).toContain('if (dist[v] < 0) {');
          expect(text).toContain('q.push(v);');
          expect(s.view.edges.filter((e) => e === 'active')).toHaveLength(1);
        } else if (text.includes('if (dist[v] < 0) {')) {
          kinds.add('seen');
        } else if (text.includes('if (dist[u] > dist[best]) best = u;')) {
          kinds.add('pop');
          expect(text).toContain('q.pop();');
        } else if (text.includes('int best = s;')) {
          kinds.add('enter');
          expect(text).toContain('dist.assign(n + 1, -1);');
        } else if (text.includes('return best;')) {
          kinds.add('return');
        } else if (text.includes('cout << "diameter "')) {
          kinds.add('print');
        } else {
          kinds.add('assign');
          expect(text).toContain('int a = farthest(1, dist);');
        }
      }
    }
    expect([...kinds].sort()).toEqual(['assign', 'discover', 'enter', 'pop', 'print', 'return', 'seen']);
  });
});
