import floydWarshall from '../../../../features/visualizer/algorithms/graphs/floydWarshall';
import type { FloydInput } from '../../../../features/visualizer/algorithms/graphs/floydWarshall';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';

const errorsOf = (text: string) => {
  const r = floydWarshall.parse(text, {});
  return 'errors' in r ? r.errors : [];
};
const valueOf = (text: string): FloydInput => {
  const r = floydWarshall.parse(text, {});
  if (!('value' in r)) throw new Error('parse failed');
  return r.value;
};
const INF = Number.POSITIVE_INFINITY;

/** Independent reference: Bellman-Ford from every source over the two-way edges. */
function referenceMatrix(input: FloydInput): number[][] {
  return Array.from({ length: input.n }, (_, s) => {
    const d = Array<number>(input.n).fill(INF);
    d[s] = 0;
    for (let round = 0; round < input.n; round++) {
      for (const { u, v, w } of input.edges) {
        if (d[u - 1] + w < d[v - 1]) d[v - 1] = d[u - 1] + w;
        if (d[v - 1] + w < d[u - 1]) d[u - 1] = d[v - 1] + w;
      }
    }
    return d;
  });
}

describe('Floyd-Warshall module', () => {
  it('parses every example; the default runs 15 to 40 steps', () => {
    expect(floydWarshall.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of floydWarshall.examples) expect(errorsOf(ex.input)).toEqual([]);
    const n = floydWarshall.trace(valueOf(floydWarshall.examples[0].input)).length;
    expect(n).toBeGreaterThanOrEqual(15);
    expect(n).toBeLessThanOrEqual(40);
  });

  it('parses a pasted sample and rejects limits on the right line', () => {
    expect(valueOf('2 1 \r\n1 2 5 \r\n\r\n')).toEqual({ n: 2, edges: [{ u: 1, v: 2, w: 5 }] });
    expect(errorsOf('').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('9 8').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('0 0').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('3 17').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('3 2\n1 2 100\n2 3 1').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('3 2\n1 2 -1\n2 3 1').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('3 2\n1 2\n2 3 1').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('3 2\n1 4 1\n2 3 1').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('3 2\n1 2 1')).toEqual([{ line: 3, message: 'Expected 2 road lines, found 1.' }]);
  });

  it('rejects a graph that is not connected, because the lesson code assumes it', () => {
    expect(errorsOf('3 1\n1 2 4')).toEqual([expect.objectContaining({ line: 0 })]);
    expect(errorsOf('2 0')).toEqual([expect.objectContaining({ line: 0 })]);
    expect(errorsOf('1 0')).toEqual([]);
  });

  it('final matrix equals the reference on 150 random connected graphs, and best/bestFar match the scan', () => {
    const rnd = mulberry32(99);
    for (let t = 0; t < 150; t++) {
      const n = 1 + Math.floor(rnd() * 6);
      // a random spanning tree keeps the graph connected, then a few extra edges
      const edges: FloydInput['edges'] = [];
      for (let v = 2; v <= n; v++) edges.push({ u: 1 + Math.floor(rnd() * (v - 1)), v, w: Math.floor(rnd() * 20) });
      for (let e = Math.floor(rnd() * 5); e > 0; e--) edges.push({ u: 1 + Math.floor(rnd() * n), v: 1 + Math.floor(rnd() * n), w: Math.floor(rnd() * 20) });
      const input: FloydInput = { n, edges };
      const steps = floydWarshall.trace(input);
      expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
      const ref = referenceMatrix(input);
      const last = steps[steps.length - 1];
      expect(last.view.cells).toEqual(ref);
      const fars = ref.map((row) => Math.max(...row));
      const bestFar = Math.min(...fars);
      expect(last.vars.bestFar).toBe(bestFar);
      expect(last.vars.best).toBe(fars.indexOf(bestFar) + 1);
      const matrix = last.vars.d as unknown as { rows: number[][] };
      expect(matrix.rows).toEqual(ref);
    }
  });

  it('keeps the worst case (8 cities) under MAX_STEPS', () => {
    const extra = Array.from({ length: 9 }, (_, i) => ({ u: 1 + (i % 8), v: 1 + ((i + 3) % 8), w: 99 - i }));
    const chain = Array.from({ length: 7 }, (_, i) => ({ u: i + 1, v: i + 2, w: 99 }));
    const steps = floydWarshall.trace({ n: 8, edges: [...chain, ...extra] });
    expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
    expect(steps.length).toBeGreaterThan(8 * 8 * 8);
  });

  it('marks the k line and the (i, j) cell, and tells an improvement from a keep', () => {
    const steps = floydWarshall.trace(valueOf('4 4\n1 2 3\n2 3 4\n3 4 2\n1 4 10'));
    const loopSteps = steps.filter((s) => s.view.current !== null);
    expect(loopSteps).toHaveLength(64);
    for (const s of loopSteps) {
      const [i, j] = s.view.current as [number, number];
      expect(s.view.k).not.toBeNull();
      expect(s.vars.k).toBe((s.view.k as number) + 1);
      expect(s.vars.i).toBe(i + 1);
      expect(s.vars.j).toBe(j + 1);
    }
    // the lesson's hand trace: k = 1 improves d[2][4] to 13, k = 3 improves d[1][4] to 9 and d[2][4] to 6
    const improved = loopSteps.filter((s) => s.view.improved).map((s) => {
      const [i, j] = s.view.current as [number, number];
      return `k${(s.view.k as number) + 1} ${i + 1}-${j + 1}=${s.view.cells[i][j]}`;
    });
    expect(improved).toEqual(expect.arrayContaining(['k1 2-4=13', 'k1 4-2=13', 'k2 1-3=7', 'k3 1-4=9', 'k3 2-4=6']));
    expect(improved.some((s) => s.startsWith('k4'))).toBe(false);
    const last = steps[steps.length - 1];
    expect(last.vars.best).toBe(2);
    expect(last.vars.bestFar).toBe(6);
  });

  it('highlights the lines each step kind depicts', () => {
    const lines = floydWarshall.code.split('\n');
    const kinds = new Set<string>();
    for (const input of ['3 3\n1 2 4\n2 3 1\n1 3 9', '4 4\n1 2 3\n2 3 4\n3 4 2\n1 4 10', '1 0']) {
      for (const s of floydWarshall.trace(valueOf(input))) {
        expect(s.line.length).toBeGreaterThan(0);
        for (const l of s.line) expect(l >= 1 && l <= lines.length).toBe(true);
        const text = s.line.map((l) => lines[l - 1]).join('\n');
        if (text.includes('d[i][j] = min(d[i][j], d[i][k] + d[k][j]);')) {
          kinds.add('update');
          expect(text).toContain('for (int k = 1; k <= n; k++)');
          expect(text).toContain('for (int j = 1; j <= n; j++)');
          expect(s.view.current).not.toBeNull();
        } else if (text.includes('far = max(far, d[i][j])')) {
          kinds.add('scan');
          expect(text).toContain('long long far = 0;');
          expect(s.view.scanRow).not.toBeNull();
        } else if (text.includes("cout << best << ' '")) {
          kinds.add('print');
        } else if (text.includes('for (int k = 1; k <= n; k++)')) {
          kinds.add('k-pass');
          expect(s.view.k).not.toBeNull();
          expect(s.view.current).toBeNull();
        } else {
          kinds.add('init');
          expect(text).toContain('d[i][i] = 0;');
          expect(text).toContain('d[u][v] = min(d[u][v], w);');
        }
      }
    }
    expect([...kinds].sort()).toEqual(['init', 'k-pass', 'print', 'scan', 'update']);
  });

  it('explains the k-i-j order with the lesson terms', () => {
    const text = floydWarshall.trace(valueOf('3 3\n1 2 4\n2 3 1\n1 3 9')).map((s) => s.narration).join('\n');
    expect(text).toContain('จุดกลางทาง');
    expect(text).toContain('d[i][k] + d[k][j]');
  });
});
