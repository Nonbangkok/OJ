import { render, screen } from '@testing-library/react';
import KruskalRenderer, { type KruskalView } from '../../../../features/visualizer/renderers/advanced/KruskalRenderer';
import DsuForest, { FOREST_H, FOREST_R, FOREST_W, forestHeight, layoutForest } from '../../../../features/visualizer/renderers/advanced/DsuForest';
import kruskal from '../../../../features/visualizer/algorithms/advanced/kruskalDsu';
import { mulberry32 } from '../../../../features/visualizer/rng';

const view: KruskalView = {
  graph: {
    directed: false,
    nodes: [
      { id: 1, x: 0.2, y: 0.3, label: 'r1', state: 'settled' },
      { id: 2, x: 0.7, y: 0.3, label: 'r1', state: 'current' },
      { id: 3, x: 0.5, y: 0.8, label: 'r3', state: 'idle' },
    ],
    edges: [
      { u: 1, v: 2, w: 4, state: 'tree' },
      { u: 2, v: 3, w: 5, state: 'active' },
    ],
  },
  sorted: [
    { id: 1, u: 1, v: 2, w: 4, state: 'accepted' },
    { id: 2, u: 2, v: 3, w: 5, state: 'current' },
    { id: 3, u: 1, v: 3, w: 6, state: 'rejected' },
    { id: 4, u: 3, v: 3, w: 9, state: 'pending' },
  ],
  forest: { parent: [0, 1, 1, 3], path: [2, 1], root: 1, hot: [2] },
};

describe('KruskalRenderer', () => {
  it('draws the graph, the forest and every sorted edge with its state', () => {
    render(<KruskalRenderer view={view} />);
    expect(screen.getAllByTestId('graph-node')).toHaveLength(3);
    expect(screen.getAllByTestId('dsu-node')).toHaveLength(3);
    expect(screen.getAllByTestId('sorted-edge').map((el) => el.getAttribute('data-state'))).toEqual([
      'accepted', 'current', 'rejected', 'pending',
    ]);
  });

  it('carries state in text as well as colour (take / skip words)', () => {
    render(<KruskalRenderer view={view} />);
    const chips = screen.getAllByTestId('sorted-edge').map((el) => el.textContent);
    expect(chips[0]).toContain('take');
    expect(chips[2]).toContain('skip');
  });

  it('marks roots, path nodes and rewritten links through data-state', () => {
    render(<DsuForest view={view.forest} />);
    expect(screen.getAllByTestId('dsu-node').map((el) => el.getAttribute('data-state'))).toEqual(['root', 'path', 'idle']);
    expect(screen.getAllByTestId('dsu-link').map((el) => el.getAttribute('data-state'))).toEqual(['changed']);
  });
});

describe('DSU forest layout', () => {
  const inside = (parent: number[]) => {
    for (const p of layoutForest(parent)) {
      expect(p.x - FOREST_R).toBeGreaterThanOrEqual(0);
      expect(p.x + FOREST_R).toBeLessThanOrEqual(FOREST_W);
      expect(p.y - FOREST_R).toBeGreaterThanOrEqual(0);
      expect(p.y + FOREST_R).toBeLessThanOrEqual(forestHeight(parent));
    }
  };

  it('keeps 12 singletons, one star and a deep chain inside the box', () => {
    inside([0, ...Array.from({ length: 12 }, (_, i) => i + 1)]);
    inside([0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]);
    inside([0, 1, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  });

  it('never overlaps two nodes at the node limit, however deep the random tree is', () => {
    const rnd = mulberry32(3);
    for (let t = 0; t < 100; t++) {
      const n = 12;
      const parent = [0, ...Array.from({ length: n }, (_, i) => i + 1)];
      for (let x = 2; x <= n; x++) if (rnd() < 0.7) parent[x] = 1 + Math.floor(rnd() * (x - 1));
      const places = layoutForest(parent);
      for (let i = 0; i < places.length; i++) {
        for (let j = i + 1; j < places.length; j++) {
          expect(Math.hypot(places[i].x - places[j].x, places[i].y - places[j].y)).toBeGreaterThan(2 * FOREST_R);
        }
      }
      inside(parent);
    }
  });

  it('stretches the box for a chain deeper than the default height holds, so circles never touch', () => {
    const chain = [0, 1, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    expect(forestHeight(chain)).toBeGreaterThan(FOREST_H);
    inside(chain);
    const places = layoutForest(chain);
    for (let i = 1; i < places.length; i++) expect(places[i].y - places[i - 1].y).toBeGreaterThanOrEqual(2 * FOREST_R);
    // a real DSU stays within the default box
    expect(forestHeight([0, 1, 1, 1, 3, 3])).toBe(FOREST_H);
  });

  it('draws every forest the algorithm produces at the limit inside the box', () => {
    const edges = Array.from({ length: 24 }, (_, i) => ({ u: 1 + (i % 12), v: 1 + ((i * 5 + 3) % 12), w: 1 + (i % 7) }));
    for (const s of kruskal.trace({ n: 12, edges })) inside(s.view.forest.parent);
  });
});
