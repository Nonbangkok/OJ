import graphBipartite from '../../../../features/visualizer/algorithms/graphs/graphBipartite';
import type { BipartiteInput } from '../../../../features/visualizer/algorithms/graphs/graphBipartite';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';

const errorsOf = (text: string) => {
  const r = graphBipartite.parse(text, {});
  return 'errors' in r ? r.errors : [];
};
const valueOf = (text: string): BipartiteInput => {
  const r = graphBipartite.parse(text, {});
  if (!('value' in r)) throw new Error('parse failed');
  return r.value;
};

/** Independent reference: a graph is bipartite iff it has no odd cycle; check by recursive parity colouring. */
function referenceYes(input: BipartiteInput): boolean {
  const adj: number[][] = Array.from({ length: input.n + 1 }, () => []);
  for (const { u, v } of input.edges) {
    adj[u].push(v);
    adj[v].push(u);
  }
  const side = Array<number>(input.n + 1).fill(-1);
  const paint = (u: number, c: number): boolean => {
    side[u] = c;
    return adj[u].every((v) => (side[v] === -1 ? paint(v, 1 - c) : side[v] !== c));
  };
  return Array.from({ length: input.n }, (_, i) => i + 1).every((s) => side[s] !== -1 || paint(s, 0));
}

describe('bipartite module', () => {
  it('parses every example; the default (the 4-cycle) runs 15 to 40 steps and says YES', () => {
    expect(graphBipartite.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of graphBipartite.examples) expect(errorsOf(ex.input)).toEqual([]);
    const steps = graphBipartite.trace(valueOf(graphBipartite.examples[0].input));
    expect(steps.length).toBeGreaterThanOrEqual(15);
    expect(steps.length).toBeLessThanOrEqual(40);
    expect(steps[steps.length - 1].vars.answer).toBe('YES');
    expect(graphBipartite.trace(valueOf(graphBipartite.examples[1].input)).at(-1)?.vars.answer).toBe('NO');
  });

  it('rejects limits on the right line and tolerates CRLF', () => {
    expect(valueOf('2 1 \r\n1 2 \r\n\r\n').edges).toEqual([{ u: 1, v: 2 }]);
    expect(errorsOf('').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('13 0').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('3 31').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('3 1\n1 4').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('3 1\n1 2 3').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('3 2\n1 2')).toEqual([{ line: 3, message: 'Expected 2 edge lines, found 1.' }]);
  });

  it('matches the reference verdict on 300 random graphs and stays under MAX_STEPS', () => {
    const rnd = mulberry32(404);
    let yes = 0;
    for (let t = 0; t < 300; t++) {
      const n = 1 + Math.floor(rnd() * 12);
      const edges = Array.from({ length: Math.floor(rnd() * 16) }, () => ({ u: 1 + Math.floor(rnd() * n), v: 1 + Math.floor(rnd() * n) }));
      const input: BipartiteInput = { n, directed: false, edges };
      const steps = graphBipartite.trace(input);
      expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
      const want = referenceYes(input);
      if (want) yes++;
      expect(steps[steps.length - 1].vars.answer).toBe(want ? 'YES' : 'NO');
      expect(steps[steps.length - 1].vars.ok).toBe(want);
    }
    expect(yes).toBeGreaterThan(20);
    expect(yes).toBeLessThan(280);
  });

  it('keeps the worst case under MAX_STEPS', () => {
    const edges = Array.from({ length: 30 }, (_, i) => ({ u: 1 + (i % 12), v: 1 + ((i * 5 + 3) % 12) }));
    expect(graphBipartite.trace({ n: 12, directed: false, edges }).length).toBeLessThan(VISUALIZER.MAX_STEPS);
  });

  it('highlights the lines each step kind depicts', () => {
    const rnd = mulberry32(21);
    const lines = graphBipartite.code.split('\n');
    const kinds = new Set<string>();
    for (let t = 0; t < 80; t++) {
      const n = 2 + Math.floor(rnd() * 8);
      const edges = Array.from({ length: Math.floor(rnd() * 12) }, () => ({ u: 1 + Math.floor(rnd() * n), v: 1 + Math.floor(rnd() * n) }));
      for (const s of graphBipartite.trace({ n, directed: false, edges })) {
        expect(s.line.length).toBeGreaterThan(0);
        for (const l of s.line) expect(l >= 1 && l <= lines.length).toBe(true);
        const text = s.line.map((l) => lines[l - 1]).join('\n');
        const active = s.view.edges.filter((e) => e.state === 'active');
        if (text.includes('ok = false;')) {
          kinds.add('conflict');
          expect(text).toContain('} else if (color[v] == color[u]) {');
          expect(active).toHaveLength(1);
        } else if (text.includes('color[v] = 1 - color[u];')) {
          kinds.add('paint');
          expect(text).toContain('q.push(v);');
          expect(active).toHaveLength(1);
        } else if (text.includes('} else if (color[v] == color[u]) {')) {
          kinds.add('fine');
        } else if (text.includes('q.pop();')) {
          kinds.add('pop');
        } else if (text.includes('color[s] = 0;')) {
          kinds.add('new-component');
          expect(text).toContain('q.push(s);');
        } else if (text.includes('if (color[s] != -1) continue;')) {
          kinds.add('skip');
        } else if (text.includes('cout')) {
          kinds.add('print');
        } else {
          kinds.add('init');
          expect(text).toContain('bool ok = true;');
        }
      }
    }
    expect([...kinds].sort()).toEqual(['conflict', 'fine', 'init', 'new-component', 'paint', 'pop', 'print', 'skip']);
  });
});
