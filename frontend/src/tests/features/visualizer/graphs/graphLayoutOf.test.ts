import { layoutOf, type GraphInput } from '../../../../features/visualizer/algorithms/graphs/graphInput';

const input = (n: number, pairs: [number, number][]): GraphInput => ({
  n, s: 1, directed: false, edges: pairs.map(([u, v]) => ({ u, v })),
}) as unknown as GraphInput;

describe('layoutOf', () => {
  it('gives each connected component its own horizontal band, inside the layout box', () => {
    // the lesson graph: {1..5} and {6, 7}
    const pos = layoutOf(input(7, [[1, 2], [1, 3], [2, 4], [3, 4], [4, 5], [6, 7]]));
    expect(pos).toHaveLength(7);
    const big = pos.slice(0, 5).map((p) => p.y);
    const small = pos.slice(5).map((p) => p.y);
    expect(Math.max(...big)).toBeLessThan(Math.min(...small));
    for (const p of pos) {
      expect(p.x).toBeGreaterThanOrEqual(0.06 - 1e-9);
      expect(p.x).toBeLessThanOrEqual(0.94 + 1e-9);
      expect(p.y).toBeGreaterThanOrEqual(0.06 - 1e-9);
      expect(p.y).toBeLessThanOrEqual(0.94 + 1e-9);
    }
  });

  it('lays out isolated nodes and a connected graph without NaN', () => {
    for (const pos of [layoutOf(input(4, [])), layoutOf(input(3, [[1, 2], [2, 3]])), layoutOf(input(1, []))]) {
      for (const p of pos) {
        expect(Number.isFinite(p.x)).toBe(true);
        expect(Number.isFinite(p.y)).toBe(true);
      }
    }
  });
});
