import primDense from '../../../../features/visualizer/algorithms/advanced/primDense';
import type { PrimDenseInput } from '../../../../features/visualizer/algorithms/advanced/primDense';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';

const errorsOf = (text: string) => {
  const r = primDense.parse(text, {});
  return 'errors' in r ? r.errors : [];
};
const valueOf = (text: string): PrimDenseInput => {
  const r = primDense.parse(text, {});
  if (!('value' in r)) throw new Error('parse failed');
  return r.value;
};
type ArrVar = { kind: 'array'; items: (number | string)[]; marks?: Record<string, number> };

/** Independent reference: Kruskal over all pairs with a relabelling merge. */
function referenceTotal(points: { x: number; y: number }[]): number {
  const n = points.length;
  const pairs: [number, number, number][] = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    pairs.push([Math.abs(points[i].x - points[j].x) + Math.abs(points[i].y - points[j].y), i, j]);
  }
  pairs.sort((a, b) => a[0] - b[0]);
  const label = Array.from({ length: n }, (_, i) => i);
  let total = 0;
  for (const [w, i, j] of pairs) {
    if (label[i] === label[j]) continue;
    const from = label[j];
    for (let k = 0; k < n; k++) if (label[k] === from) label[k] = label[i];
    total += w;
  }
  return total;
}

describe('prim O(N^2) module', () => {
  it('parses every example; the lesson points are the default and print 16', () => {
    expect(primDense.examples[0].input).toBe('4\n0 0\n2 2\n3 10\n5 2');
    for (const ex of primDense.examples) expect(errorsOf(ex.input)).toEqual([]);
    const steps = primDense.trace(valueOf(primDense.examples[0].input));
    expect(steps[steps.length - 1].vars.answer).toBe(16);
    expect(steps.length).toBeGreaterThanOrEqual(15);
    expect(steps.length).toBeLessThanOrEqual(40);
  });

  it('rejects limit violations on the right line', () => {
    expect(errorsOf('').map((e) => e.line)).toEqual([1]);
    expect(errorsOf('0').map((e) => e.line)).toEqual([1]);
    expect(errorsOf('11\n').map((e) => e.line)).toContain(1);
    expect(errorsOf('2\n1 1').map((e) => e.line)).toEqual([3]);
    expect(errorsOf('2\n1 1\n1 100').map((e) => e.line)).toEqual([3]);
    expect(errorsOf('2\n1 1\n1 x').map((e) => e.line)).toEqual([3]);
    expect(errorsOf('2\n1 1\n1').map((e) => e.line)).toEqual([3]);
    expect(errorsOf('2\n1 1\n2 2\n3 3').map((e) => e.line)).toEqual([4]);
    expect(errorsOf('2\n1 1\n1 1')).toEqual([{ line: 3, message: 'Points must be distinct (this one repeats line 2).' }]);
    expect(valueOf('2\r\n0 0 \r\n9 9\r\n\r\n').points).toEqual([{ x: 0, y: 0 }, { x: 9, y: 9 }]);
  });

  it('matches an independent reference on 300 random point sets', () => {
    const rnd = mulberry32(66);
    for (let t = 0; t < 300; t++) {
      const n = 1 + Math.floor(rnd() * 10);
      const seen = new Set<string>();
      const points: { x: number; y: number }[] = [];
      while (points.length < n) {
        const p = { x: Math.floor(rnd() * 12), y: Math.floor(rnd() * 12) };
        if (seen.has(`${p.x},${p.y}`)) continue;
        seen.add(`${p.x},${p.y}`);
        points.push(p);
      }
      const steps = primDense.trace({ points });
      expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
      const last = steps[steps.length - 1];
      expect(last.vars.total).toBe(referenceTotal(points));
      expect((last.vars.inTree as unknown as ArrVar).items.every((x) => x === 1)).toBe(true);
      expect(last.view.edges.filter((e) => e.state === 'tree')).toHaveLength(n - 1);
    }
  });

  it('shows key[] with infinity for the unreached and the cheapest edge so far for the rest', () => {
    const steps = primDense.trace(valueOf(primDense.examples[0].input));
    const keyOf = (s: (typeof steps)[number]) => (s.vars.key as unknown as ArrVar).items;
    const init = steps.find((s) => s.line.some((l) => primDense.code.split('\n')[l - 1].includes('key[0] = 0;')));
    expect(keyOf(init as (typeof steps)[number])).toEqual([0, '∞', '∞', '∞']);
    const finalKey = keyOf(steps[steps.length - 1]);
    expect(finalKey).toEqual([0, 4, 9, 3]);
  });

  it('highlights the lines each step kind depicts', () => {
    const lines = primDense.code.split('\n');
    const rnd = mulberry32(31);
    const kinds = new Set<string>();
    for (let t = 0; t < 40; t++) {
      const n = 2 + Math.floor(rnd() * 8);
      const points = Array.from({ length: n }, (_, i) => ({ x: i * 3 + Math.floor(rnd() * 3), y: Math.floor(rnd() * 40) }));
      for (const s of primDense.trace({ points })) {
        expect(s.line.length).toBeGreaterThan(0);
        for (const l of s.line) {
          expect(l).toBeGreaterThanOrEqual(1);
          expect(l).toBeLessThanOrEqual(lines.length);
        }
        expect(new Set(s.line).size).toBe(s.line.length);
        const text = s.line.map((l) => lines[l - 1]).join('\n');
        if (text.includes('cout << total')) {
          kinds.add('final');
        } else if (text.includes('inTree[u] = 1;')) {
          kinds.add('add');
          expect(text).toContain('total += key[u];');
        } else if (text.includes('key[v] = min(key[v], cost(u, v));')) {
          kinds.add('relax');
          expect(text).toContain('if (!inTree[v])');
          expect(s.view.edges.filter((e) => e.state === 'active')).toHaveLength(1);
        } else if (text.includes('key[v] < key[u]')) {
          kinds.add('pick');
          expect(text).toContain('int u = -1;');
        } else if (text.includes('key[0] = 0;')) {
          kinds.add('init');
          expect(text).toContain('vector<long long> key(n, INF);');
        } else {
          kinds.add('read');
          expect(text).toContain('cin >> x[i] >> y[i];');
        }
      }
    }
    expect([...kinds].sort()).toEqual(['add', 'final', 'init', 'pick', 'read', 'relax']);
  });

  it('keeps the worst case (10 points) under MAX_STEPS and node positions stable', () => {
    const points = Array.from({ length: 10 }, (_, i) => ({ x: (i * 37) % 100, y: (i * 61) % 100 }));
    const steps = primDense.trace({ points });
    expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
    expect(steps.length).toBeLessThan(200);
    const first = steps[0].view.nodes.map((nd) => [nd.x, nd.y]);
    for (const s of steps) {
      expect(s.view.nodes.map((nd) => [nd.x, nd.y])).toEqual(first);
      for (const nd of s.view.nodes) {
        expect(nd.x).toBeGreaterThanOrEqual(0.06 - 1e-9);
        expect(nd.x).toBeLessThanOrEqual(0.94 + 1e-9);
        expect(nd.y).toBeGreaterThanOrEqual(0.06 - 1e-9);
        expect(nd.y).toBeLessThanOrEqual(0.94 + 1e-9);
      }
    }
  });

  it('places nodes where the points are (x right, y up)', () => {
    const steps = primDense.trace(valueOf('3\n0 0\n10 0\n0 10'));
    const [a, b, c] = steps[0].view.nodes;
    expect(b.x).toBeGreaterThan(a.x);
    expect(a.y).toBeGreaterThan(c.y === a.y ? a.y - 1 : c.y);
    expect(c.y).toBeLessThan(a.y);
  });

  it('handles a single point', () => {
    const steps = primDense.trace(valueOf('1\n5 5'));
    expect(steps[steps.length - 1].vars.total).toBe(0);
  });
});
