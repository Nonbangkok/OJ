import { readFileSync } from 'fs';
import { join } from 'path';
import { render, screen } from '@testing-library/react';
import RootedTreeRenderer, { NODE_FONT, nearestDelta, type RootedTreeView } from '../../../../features/visualizer/renderers/graphs/RootedTreeRenderer';
import { BOTTOM, LABEL_FONT, LABEL_GAP, LEVEL, R, SLOT, TAG_GAP, TOP, layoutRootedTree } from '../../../../features/visualizer/renderers/graphs/rootedTreeLayout';
import { CanvasSizeContext, type CanvasSize } from '../../../../features/visualizer/motion';
import { mulberry32 } from '../../../../features/visualizer/rng';

/** parent[v] for v = 1..n, index 0 unused. */
const fromParents = (...p: number[]): number[] => [0, 0, ...p];

const view = (parent: number[], over: Partial<RootedTreeView> = {}): RootedTreeView => {
  const n = parent.length - 1;
  return {
    parent,
    nodes: Array.from({ length: n }, (_, i) => ({ id: i + 1, state: 'idle' as const, label: String(i), tag: '' })),
    edges: Array.from({ length: n }, () => 'idle' as const),
    caption: 'label = depth',
    ...over,
  };
};

describe('layoutRootedTree', () => {
  it('puts depth on y and spreads leaves on x, a parent midway over its children', () => {
    // 1 -> 2, 3; 3 -> 4, 5
    const g = layoutRootedTree(fromParents(1, 1, 3, 3));
    expect(g.depth.slice(1)).toEqual([0, 1, 1, 2, 2]);
    expect(g.y[4]).toBe(g.y[5]);
    expect(g.y[2]).toBeGreaterThan(g.y[1]);
    expect(g.x[3]).toBeCloseTo((g.x[4] + g.x[5]) / 2);
    expect(g.x[1]).toBeCloseTo((g.x[2] + g.x[3]) / 2);
    expect(g.x[2]).toBeLessThan(g.x[4]);
  });

  it('keeps every node inside the viewBox with room for its tag and label, and nodes of a level apart (random trees to 10 nodes)', () => {
    const rnd = mulberry32(3);
    const shapes: number[][] = [
      fromParents(...Array.from({ length: 9 }, (_, i) => i + 1)), // chain
      fromParents(...Array.from({ length: 9 }, () => 1)), // star
      fromParents(),
    ];
    for (let t = 0; t < 200; t++) {
      const n = 1 + Math.floor(rnd() * 10);
      shapes.push(fromParents(...Array.from({ length: n - 1 }, (_, i) => 1 + Math.floor(rnd() * (i + 1)))));
    }
    for (const parent of shapes) {
      const g = layoutRootedTree(parent);
      const n = parent.length - 1;
      for (let v = 1; v <= n; v++) {
        expect(g.x[v] - R).toBeGreaterThanOrEqual(0);
        expect(g.x[v] + R).toBeLessThanOrEqual(g.W);
        // The tag above a node (its cap height) and the label under it (its baseline and descent) stay inside.
        expect(g.y[v] - R - TAG_GAP - LABEL_FONT).toBeGreaterThanOrEqual(0);
        expect(g.y[v] + R + LABEL_GAP + LABEL_FONT / 4).toBeLessThanOrEqual(g.H);
        for (let u = v + 1; u <= n; u++) {
          if (g.depth[u] === g.depth[v]) expect(Math.abs(g.x[u] - g.x[v])).toBeGreaterThanOrEqual(SLOT - 1e-9);
        }
      }
    }
    expect(TOP).toBeGreaterThanOrEqual(R + 20);
    expect(BOTTOM).toBeGreaterThanOrEqual(R);
    expect(LEVEL).toBeGreaterThan(2 * R + LABEL_GAP);
  });
});

describe('RootedTreeRenderer', () => {
  it('draws one node per id, an edge per non-root node, and the caption', () => {
    render(<RootedTreeRenderer view={view(fromParents(1, 1, 3))} />);
    expect(screen.getAllByTestId('tree-node')).toHaveLength(4);
    expect(screen.getAllByTestId('tree-edge')).toHaveLength(3);
    expect(screen.getByTestId('tree-caption').textContent).toBe('label = depth');
    expect(screen.getByRole('img', { name: /4 nodes/ })).toBeInTheDocument();
  });

  it('exposes node and edge states, labels and tags through data attributes and text', () => {
    const parent = fromParents(1, 1);
    const v = view(parent, {
      nodes: [
        { id: 1, state: 'settled', label: '3', tag: '' },
        { id: 2, state: 'target', label: '', tag: 'u' },
        { id: 3, state: 'result', label: '1', tag: 'lca' },
      ],
      edges: ['idle', 'active', 'tree'],
    });
    render(<RootedTreeRenderer view={v} />);
    expect(screen.getAllByTestId('tree-node').map((el) => el.getAttribute('data-state'))).toEqual(['settled', 'target', 'result']);
    expect(screen.getAllByTestId('tree-edge').map((el) => el.getAttribute('data-state'))).toEqual(['active', 'tree']);
    expect(screen.getAllByTestId('tree-label').map((el) => el.textContent)).toEqual(['3', '1']);
    expect(screen.getAllByTestId('tree-tag').map((el) => el.textContent)).toEqual(['u', 'lca']);
  });

  it('draws the largest allowed view (10 nodes, a chain) with every circle inside its viewBox', () => {
    const parent = fromParents(...Array.from({ length: 9 }, (_, i) => i + 1));
    const { container } = render(<RootedTreeRenderer view={view(parent)} />);
    const [, , W, H] = (container.querySelector('svg')?.getAttribute('viewBox') ?? '').split(' ').map(Number);
    for (const c of container.querySelectorAll('circle')) {
      const [cx, cy, r] = ['cx', 'cy', 'r'].map((a) => Number(c.getAttribute(a)));
      expect(cx - r).toBeGreaterThanOrEqual(0);
      expect(cx + r).toBeLessThanOrEqual(W);
      expect(cy - r).toBeGreaterThanOrEqual(0);
      expect(cy + r).toBeLessThanOrEqual(H);
    }
  });
});

describe('RootedTreeRenderer on-screen scale', () => {
  const css = readFileSync(join(__dirname, '../../../../features/visualizer/renderers/graphs/RootedTreeRenderer.module.css'), 'utf8');
  const rule = (sel: string) => new RegExp(`(^|\\n)${sel.replace('.', '\\.')}\\s*\\{([^}]*)\\}`).exec(css)?.[2] ?? '';

  it('never shrinks a deep chain with the canvas height: no max-height on the svg, the root scrolls instead', () => {
    expect(rule('.svg')).not.toMatch(/max-height/);
    expect(rule('.root')).toMatch(/overflow:\s*auto/);
  });

  it('sizes the drawing to the canvas: ids up to 26px, growing with a roomy canvas, a deep chain scrolling at the 11px floor', () => {
    const chain = fromParents(...Array.from({ length: 9 }, (_, i) => i + 1));
    const g = layoutRootedTree(chain);
    const drawn = (canvas: CanvasSize) => {
      const { container, unmount } = render(
        <CanvasSizeContext value={canvas}>
          <RootedTreeRenderer view={view(chain)} />
        </CanvasSizeContext>,
      );
      const svg = container.querySelector('svg') as SVGSVGElement;
      const scale = Number(svg.getAttribute('data-fit-scale'));
      expect(Number(svg.getAttribute('width'))).toBe(Math.round(g.W * scale));
      expect(Number(svg.getAttribute('height'))).toBe(Math.round(g.H * scale));
      unmount();
      return scale;
    };
    const roomy = drawn({ width: 1000, height: 1400, phone: false, scale: 2.25 });
    expect(roomy).toBeGreaterThan(1.25);
    expect(NODE_FONT * roomy).toBeLessThanOrEqual(26 + 1e-9);
    // A canvas the chain cannot fit: the floor keeps the 12-unit labels at 11px and the root scrolls.
    const tight = drawn({ width: 556, height: 300, phone: false, scale: 1 });
    expect(tight).toBeCloseTo(11 / LABEL_FONT, 2);
    expect(LABEL_FONT * tight).toBeGreaterThanOrEqual(11 - 0.01);
  });

  it('keys nodes, edges, labels and tags once each, tags by their text so they travel', () => {
    const tree = fromParents(1, 1, 3);
    const v = view(tree, {
      nodes: view(tree).nodes.map((nd) => ({ ...nd, tag: nd.id === 2 ? 'u' : nd.id === 4 ? 'lca' : '' })),
    });
    const { container } = render(<RootedTreeRenderer view={v} />);
    const keys = Array.from(container.querySelectorAll('[data-motion-key]')).map((el) => el.getAttribute('data-motion-key'));
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toEqual(expect.arrayContaining(['node-1', 'edge-2', 'label-3', 'tag-u', 'tag-lca']));
    expect(container.querySelector('[data-motion-key] [data-motion-key]')).toBeNull();
    expect(container.querySelector('[data-motion-key="node-2"]')?.getAttribute('data-motion-value')).toBe('idle');
  });
});

describe('RootedTreeRenderer text clearance', () => {
  it('keeps a node label (under the parent) clear of the tag (over its child) one level down', () => {
    const labelBottom = R + LABEL_GAP + 4; // baseline + descender
    const tagTop = LEVEL - (R + TAG_GAP) - LABEL_FONT; // baseline - font height
    expect(tagTop).toBeGreaterThanOrEqual(labelBottom);
  });
});

describe('RootedTreeRenderer auto-scroll', () => {
  const chain = fromParents(...Array.from({ length: 9 }, (_, i) => i + 1));
  const withCurrent = (id: number) =>
    view(chain, { nodes: view(chain).nodes.map((nd) => ({ ...nd, state: nd.id === id ? ('current' as const) : ('idle' as const) })) });
  const rect = (top: number, bottom: number) => ({ top, bottom, left: 50, right: 90, width: 40, height: bottom - top, x: 0, y: top, toJSON: () => ({}) }) as DOMRect;

  it('computes the nearest-edge delta', () => {
    expect(nearestDelta(100, 140, 0, 300, 20)).toBe(0);
    expect(nearestDelta(400, 440, 0, 300, 20)).toBe(160);
    expect(nearestDelta(-50, -10, 0, 300, 20)).toBe(-70);
  });

  it('scrolls an active node below the fold into view inside its own scroller, not the window', () => {
    const scrollTo = jest.fn();
    const windowScroll = jest.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    const orig = Element.prototype.getBoundingClientRect;
    Element.prototype.scrollTo = scrollTo as unknown as typeof Element.prototype.scrollTo;
    Element.prototype.getBoundingClientRect = function (this: Element) {
      if (this.getAttribute('data-testid') === 'tree-node') return rect(Number(this.getAttribute('data-id')) * 100, Number(this.getAttribute('data-id')) * 100 + 40);
      return { ...rect(0, 348), left: 0, right: 400 } as DOMRect;
    };
    try {
      const { rerender } = render(<RootedTreeRenderer view={withCurrent(1)} />);
      expect(scrollTo).not.toHaveBeenCalled(); // node 1 is already visible
      rerender(<RootedTreeRenderer view={withCurrent(8)} />);
      expect(scrollTo).toHaveBeenCalledTimes(1);
      expect(scrollTo.mock.calls[0][0].top).toBe(800 + 40 + 28 - 348);
      expect(windowScroll).not.toHaveBeenCalled();
      // an unrelated re-render (same node, same tree) keeps a manual scroll
      rerender(<RootedTreeRenderer view={{ ...withCurrent(8), caption: 'other' }} />);
      expect(scrollTo).toHaveBeenCalledTimes(1);
    } finally {
      Element.prototype.getBoundingClientRect = orig;
      windowScroll.mockRestore();
    }
  });
});
