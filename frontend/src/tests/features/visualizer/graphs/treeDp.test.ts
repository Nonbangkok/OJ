import treeDp from '../../../../features/visualizer/algorithms/graphs/treeDp';
import type { TreeDpInput } from '../../../../features/visualizer/algorithms/graphs/treeDp';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';

const errorsOf = (text: string) => {
  const r = treeDp.parse(text, {});
  return 'errors' in r ? r.errors : [];
};
const valueOf = (text: string): TreeDpInput => {
  const r = treeDp.parse(text, {});
  if (!('value' in r)) throw new Error('parse failed');
  return r.value;
};

/** Independent reference: try every subset of guards, keep the smallest one that covers every road. */
function bruteForce(input: TreeDpInput): number {
  let best = Infinity;
  for (let mask = 0; mask < 1 << input.n; mask++) {
    if (input.edges.every(({ u, v }) => ((mask >> (u - 1)) & 1) === 1 || ((mask >> (v - 1)) & 1) === 1)) {
      best = Math.min(best, mask.toString(2).replace(/0/g, '').length);
    }
  }
  return best;
}

describe('tree DP (guards) module', () => {
  it('parses every example; the default is the lesson tree and prints 3 with in/out 4 and 3 at the root', () => {
    expect(treeDp.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of treeDp.examples) expect(errorsOf(ex.input)).toEqual([]);
    const steps = treeDp.trace(valueOf(treeDp.examples[0].input));
    const last = steps[steps.length - 1];
    expect(last.vars.answer).toBe(3);
    expect(last.view.nodes[0].label).toBe('4/3');
    expect(last.view.nodes.map((nd) => nd.label)).toEqual(['4/3', '1/1', '2/2', '1/0', '1/1', '1/0', '1/0']);
    expect(steps.length).toBeGreaterThanOrEqual(15);
    expect(steps.length).toBeLessThanOrEqual(50);
  });

  it('rejects limits on the right line, cycles included', () => {
    expect(errorsOf('0').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('3\n1 2\n1 2').map((e) => e.line)).toEqual([3]);
    expect(errorsOf('3\n1 2 3\n2 3').map((e) => e.line)).toEqual([2]);
  });

  it('matches the brute-force minimum on 300 random trees and stays under MAX_STEPS', () => {
    const rnd = mulberry32(909);
    for (let t = 0; t < 300; t++) {
      const n = 1 + Math.floor(rnd() * 10);
      const edges = Array.from({ length: n - 1 }, (_, i) => {
        const p = 1 + Math.floor(rnd() * (i + 1));
        return rnd() < 0.5 ? { u: p, v: i + 2 } : { u: i + 2, v: p };
      });
      const input: TreeDpInput = { n, edges };
      const steps = treeDp.trace(input);
      expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
      expect(steps[steps.length - 1].vars.answer).toBe(bruteForce(input));
    }
  });

  it('keeps node-10 chains and stars under MAX_STEPS', () => {
    const chain = Array.from({ length: 9 }, (_, i) => ({ u: i + 1, v: i + 2 }));
    const star = Array.from({ length: 9 }, (_, i) => ({ u: 1, v: i + 2 }));
    for (const edges of [chain, star]) expect(treeDp.trace({ n: 10, edges }).length).toBeLessThan(VISUALIZER.MAX_STEPS);
  });

  it('highlights the lines each step kind depicts', () => {
    const rnd = mulberry32(12);
    const lines = treeDp.code.split('\n');
    const kinds = new Set<string>();
    for (let t = 0; t < 40; t++) {
      const n = 1 + Math.floor(rnd() * 8);
      const edges = Array.from({ length: n - 1 }, (_, i) => ({ u: 1 + Math.floor(rnd() * (i + 1)), v: i + 2 }));
      for (const s of treeDp.trace({ n, edges })) {
        expect(s.line.length).toBeGreaterThan(0);
        for (const l of s.line) expect(l >= 1 && l <= lines.length).toBe(true);
        const text = s.line.map((l) => lines[l - 1]).join('\n');
        if (text.includes('in[p] += min(in[v], out[v]);')) {
          kinds.add('fold');
          expect(text).toContain('out[p] += in[v];');
          expect(text).toContain('if (p != 0) {');
          expect(s.view.nodes.filter((nd) => nd.state === 'current')).toHaveLength(1);
          expect(s.view.nodes.filter((nd) => nd.state === 'target')).toHaveLength(1);
        } else if (text.includes('int p = parent[v];')) {
          kinds.add('root');
        } else if (text.includes('parent[v] = u;')) {
          kinds.add('push');
          expect(text).toContain('st.push_back(v);');
        } else if (text.includes('if (v != parent[u]) {')) {
          kinds.add('skip-parent');
        } else if (text.includes('order.push_back(u);')) {
          kinds.add('pop');
        } else if (text.includes('vector<long long> in(n + 1, 1), out(n + 1, 0);')) {
          kinds.add('in-out-init');
        } else if (text.includes('cout << min(in[1], out[1])')) {
          kinds.add('print');
        } else {
          kinds.add('init');
          expect(text).toContain('vector<int> st = {1};');
        }
      }
    }
    expect([...kinds].sort()).toEqual(['fold', 'in-out-init', 'init', 'pop', 'print', 'push', 'root', 'skip-parent']);
  });
});
