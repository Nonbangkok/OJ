import { render, screen } from '@testing-library/react';
import { CanvasSizeContext } from '../../../../features/visualizer/motion';
import KruskalRenderer, { kruskalLayout, listHeight, SIDE_MIN_WIDTH, type KruskalView } from '../../../../features/visualizer/renderers/advanced/KruskalRenderer';
import DsuForest, { FOREST_H, FOREST_R, FOREST_W, depthOfForest, forestHeight, layoutForest } from '../../../../features/visualizer/renderers/advanced/DsuForest';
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

  it('gives every text a role: forest ids are values, the edge chips labels (motion/text.ts)', () => {
    const { container } = render(<KruskalRenderer view={view} />);
    for (const tx of Array.from(container.querySelectorAll('[data-testid="dsu-node"] text'))) {
      expect(tx.getAttribute('data-viz-text')).toBe('value');
      expect(tx.hasAttribute('font-size')).toBe(false);
    }
    for (const chip of screen.getAllByTestId('sorted-edge')) expect(chip.getAttribute('data-viz-text')).toBe('label');
  });

  it('marks roots, path nodes and rewritten links through data-state', () => {
    render(<DsuForest view={view.forest} />);
    expect(screen.getAllByTestId('dsu-node').map((el) => el.getAttribute('data-state'))).toEqual(['root', 'path', 'idle']);
    expect(screen.getAllByTestId('dsu-link').map((el) => el.getAttribute('data-state'))).toEqual(['changed']);
  });
});

describe('DSU forest layout', () => {
  const inside = (parent: number[], depth?: number) => {
    for (const p of layoutForest(parent, depth)) {
      expect(p.x - FOREST_R).toBeGreaterThanOrEqual(0);
      expect(p.x + FOREST_R).toBeLessThanOrEqual(FOREST_W);
      expect(p.y - FOREST_R).toBeGreaterThanOrEqual(0);
      expect(p.y + FOREST_R).toBeLessThanOrEqual(forestHeight(parent, depth));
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
    for (const s of kruskal.trace({ n: 12, edges })) {
      inside(s.view.forest.parent);
      inside(s.view.forest.parent, s.view.forest.depth);
    }
  });

  it('keeps one forest height all trace long: the depth reserve is the deepest step, and no taller than it needs', () => {
    const parsed = kruskal.parse(kruskal.examples[0].input, {});
    if (!parsed.ok) throw new Error('default example does not parse');
    const steps = kruskal.trace(parsed.value);
    const heights = new Set(steps.map((st) => forestHeight(st.view.forest.parent, st.view.forest.depth)));
    expect(heights.size).toBe(1);
    expect(Math.max(...steps.map((st) => depthOfForest(st.view.forest.parent)))).toBe(steps[0].view.forest.depth);
    expect([...heights][0]).toBeLessThan(FOREST_H);
  });
});

describe('kruskalLayout', () => {
  const canvas = (width: number, height: number, phone = false) => ({ width, height, phone, scale: 1 });

  it('leaves the natural flow to a phone and to an unmeasured canvas', () => {
    expect(kruskalLayout(canvas(358, 600, true)).mode).toBe('free');
    expect(kruskalLayout(canvas(0, 0)).mode).toBe('free');
  });

  it('stacks graph, forest and list in a narrow canvas, the three heights adding up to the canvas', () => {
    const l = kruskalLayout(canvas(416, 514), 7);
    expect(l.mode).toBe('stack');
    expect(l.graph.height + l.forest.height + l.list.height + 2 * 4 + 2 * 2).toBeLessThanOrEqual(514);
    expect(l.graph.height).toBeGreaterThanOrEqual(323);
  });

  it('keeps the graph at its readable height (the canvas scrolls) when the canvas is too short for all three', () => {
    expect(kruskalLayout(canvas(416, 300), 7).graph.height).toBe(323);
  });

  it('puts the forest over the list beside the graph in a wide canvas', () => {
    const l = kruskalLayout(canvas(SIDE_MIN_WIDTH + 244, 400));
    expect(l.mode).toBe('side');
    expect(l.graph.width + l.forest.width + 8).toBe(SIDE_MIN_WIDTH + 244);
    expect(l.forest.height + l.list.height + 4).toBeLessThanOrEqual(400 - 4);
  });

  it('gives each part a nested canvas, so the graph is fitted to its box and not the whole canvas', () => {
    const { container } = render(
      <CanvasSizeContext value={canvas(416, 514)}>
        <KruskalRenderer view={view} />
      </CanvasSizeContext>,
    );
    const svgs = container.querySelectorAll('svg');
    const graphSvg = svgs[0];
    const box = kruskalLayout(canvas(416, 514)).graph;
    expect(Number(graphSvg.getAttribute('height'))).toBeLessThanOrEqual(box.height);
    expect(Number(graphSvg.getAttribute('width'))).toBeLessThanOrEqual(box.width);
    const keys = Array.from(container.querySelectorAll('[data-motion-key]')).map((el) => {
      const scope = el.closest('[data-motion-scope]')?.getAttribute('data-motion-scope');
      return `${scope}/${el.getAttribute('data-motion-key')}`;
    });
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('sizes the list to hold every edge of the default example, at the 1440 and 1280 canvases', () => {
    const parsed = kruskal.parse(kruskal.examples[0].input, {});
    if (!parsed.ok) throw new Error('default example does not parse');
    const edges = kruskal.trace(parsed.value)[0].view.sorted.length;
    expect(edges).toBe(7);
    for (const c of [canvas(416, 514), canvas(1004, 400)]) {
      const l = kruskalLayout(c, edges);
      expect(l.list.height).toBe(listHeight(edges, l.list.width));
      // 104px chips 22px tall (12px labels, line-height 1.3, a 3px border): three per row in the 416px stack (3 rows),
      // five per row beside the graph (2 rows).
      const perRow = Math.floor((l.list.width - 16 + 4) / 108);
      expect(l.list.height).toBeGreaterThanOrEqual(Math.ceil(edges / perRow) * 22 + (Math.ceil(edges / perRow) - 1) * 4);
    }
  });
});
