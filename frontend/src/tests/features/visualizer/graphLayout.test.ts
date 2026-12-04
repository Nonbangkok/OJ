import { layoutGraph } from '../../../features/visualizer/renderers/graphLayout';
import { mulberry32 } from '../../../features/visualizer/rng';

const MIN = 0.06;
const MAX = 0.94;

function minDist(pts: { x: number; y: number }[]): number {
  let best = Infinity;
  for (let i = 0; i < pts.length; i++)
    for (let j = i + 1; j < pts.length; j++) best = Math.min(best, Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y));
  return best;
}

describe('layoutGraph', () => {
  it('is deterministic for the same input and differs by seed', () => {
    const edges: [number, number][] = [[0, 1], [1, 2], [2, 3], [3, 0], [0, 2]];
    expect(layoutGraph(4, edges)).toEqual(layoutGraph(4, edges));
    expect(layoutGraph(4, edges, 7)).toEqual(layoutGraph(4, edges, 7));
    expect(layoutGraph(4, edges, 7)).not.toEqual(layoutGraph(4, edges, 8));
  });

  it('places degenerate graphs inside the box (n=1, no edges, self-loops, parallel edges)', () => {
    const cases: [number, [number, number][]][] = [
      [1, []],
      [1, [[0, 0]]],
      [2, []],
      [2, [[0, 1], [0, 1], [1, 0]]],
      [3, [[0, 0], [1, 1], [2, 2]]],
    ];
    for (const [n, edges] of cases) {
      const pts = layoutGraph(n, edges);
      expect(pts).toHaveLength(n);
      for (const p of pts) {
        expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true);
        expect(p.x).toBeGreaterThanOrEqual(MIN - 1e-9);
        expect(p.x).toBeLessThanOrEqual(MAX + 1e-9);
        expect(p.y).toBeGreaterThanOrEqual(MIN - 1e-9);
        expect(p.y).toBeLessThanOrEqual(MAX + 1e-9);
      }
      if (n > 1) expect(minDist(pts)).toBeGreaterThanOrEqual(0.08);
    }
  });

  it('keeps coordinates in bounds and nodes apart for random graphs with n <= 12', () => {
    const rnd = mulberry32(11);
    for (let t = 0; t < 300; t++) {
      const n = 1 + Math.floor(rnd() * 12);
      const m = Math.floor(rnd() * 31);
      const edges: [number, number][] = [];
      for (let i = 0; i < m; i++) edges.push([Math.floor(rnd() * n), Math.floor(rnd() * n)]);
      const pts = layoutGraph(n, edges);
      for (const p of pts) {
        expect(p.x).toBeGreaterThanOrEqual(MIN - 1e-9);
        expect(p.x).toBeLessThanOrEqual(MAX + 1e-9);
        expect(p.y).toBeGreaterThanOrEqual(MIN - 1e-9);
        expect(p.y).toBeLessThanOrEqual(MAX + 1e-9);
      }
      if (n > 1) expect(minDist(pts)).toBeGreaterThanOrEqual(0.08);
    }
  });

  it('stretches each axis to the box, so a chain-like graph is not a narrow strip', () => {
    // The default Dijkstra example: 1-2, 1-3, 3-2, 2-4, 3-4, 4-5 (0-based here).
    const pts = layoutGraph(5, [[0, 1], [0, 2], [2, 1], [1, 3], [2, 3], [3, 4]]);
    const span = (k: 'x' | 'y') => Math.max(...pts.map((p) => p[k])) - Math.min(...pts.map((p) => p[k]));
    expect(span('x')).toBeGreaterThan(0.8);
    expect(span('y')).toBeGreaterThan(0.8);
  });
});

