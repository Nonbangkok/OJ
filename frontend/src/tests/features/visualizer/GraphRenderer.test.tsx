import { render, screen } from '@testing-library/react';
import { baseFont } from './textBase';
import GraphRenderer, { type GraphView } from '../../../features/visualizer/renderers/GraphRenderer';

const view = (directed: boolean): GraphView => ({
  directed,
  nodes: [
    { id: 1, x: 0.2, y: 0.3, label: '0', state: 'settled' },
    { id: 2, x: 0.6, y: 0.3, label: '4', state: 'current' },
    { id: 3, x: 0.4, y: 0.8, label: '∞', state: 'idle' },
    { id: 4, x: 0.85, y: 0.7, label: '9', state: 'frontier' },
  ],
  edges: [
    { u: 1, v: 2, w: 4, state: 'tree' },
    { u: 2, v: 4, w: 5, state: 'active' },
    { u: 3, v: 3, w: 7, state: 'idle' },
    { u: 1, v: 3, w: 2, state: 'idle' },
    { u: 3, v: 1, w: 8, state: 'idle' },
  ],
});

describe('GraphRenderer', () => {
  it('draws every node with its id and dist label, using the infinity string for unreachable', () => {
    render(<GraphRenderer view={view(false)} />);
    const nodes = screen.getAllByTestId('graph-node');
    expect(nodes).toHaveLength(4);
    expect(nodes[2].textContent).toContain('3');
    expect(nodes[2].textContent).toContain('∞');
    expect(nodes[1].textContent).toContain('4');
  });

  it('exposes node and edge states through data-state', () => {
    render(<GraphRenderer view={view(false)} />);
    expect(screen.getAllByTestId('graph-node').map((el) => el.getAttribute('data-state'))).toEqual([
      'settled', 'current', 'idle', 'frontier',
    ]);
    expect(screen.getAllByTestId('graph-edge').map((el) => el.getAttribute('data-state'))).toEqual([
      'tree', 'active', 'idle', 'idle', 'idle',
    ]);
  });

  it('labels every edge with its weight, self-loops and parallel edges included', () => {
    render(<GraphRenderer view={view(false)} />);
    const weights = screen.getAllByTestId('graph-weight').map((el) => el.textContent);
    expect(weights).toEqual(['4', '5', '7', '2', '8']);
  });

  it('draws parallel edges on distinct paths', () => {
    render(<GraphRenderer view={view(false)} />);
    const paths = screen.getAllByTestId('graph-edge').map((el) => el.querySelector('path')?.getAttribute('d'));
    expect(paths.every((d) => typeof d === 'string' && d.length > 0)).toBe(true);
    expect(paths[3]).not.toEqual(paths[4]);
  });

  it('draws arrowheads only when directed', () => {
    const { container, rerender } = render(<GraphRenderer view={view(false)} />);
    expect(container.querySelectorAll('marker')).toHaveLength(0);
    expect(container.querySelectorAll('[marker-end]')).toHaveLength(0);
    rerender(<GraphRenderer view={view(true)} />);
    expect(container.querySelectorAll('marker').length).toBeGreaterThan(0);
    expect(container.querySelectorAll('[marker-end]').length).toBeGreaterThan(0);
  });

  it('gives each instance its own marker ids', () => {
    const { container } = render(<><GraphRenderer view={view(true)} /><GraphRenderer view={view(true)} /></>);
    const ids = [...container.querySelectorAll('marker')].map((m) => m.id);
    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('describes the graph in an accessible label', () => {
    render(<GraphRenderer view={view(false)} />);
    expect(screen.getByRole('img', { name: /4 nodes/i })).toBeInTheDocument();
  });
});

describe('GraphRenderer bounds', () => {
  /** Half the 14px label text height: a label centred closer to the border would be clipped. */
  const LABEL_MARGIN = 7;
  type Pt = [number, number];

  /** Sample every point a path draws (M, L, Q and C with absolute coordinates). */
  function sample(d: string): Pt[] {
    const t = d.trim().split(/\s+/);
    const pts: Pt[] = [];
    let i = 0;
    let cur: Pt = [0, 0];
    const num = (): number => Number(t[i++]);
    while (i < t.length) {
      const cmd = t[i++];
      if (cmd === 'M' || cmd === 'L') {
        cur = [num(), num()];
        pts.push(cur);
      } else if (cmd === 'Q') {
        const c: Pt = [num(), num()];
        const e: Pt = [num(), num()];
        for (let k = 1; k <= 20; k++) {
          const u = k / 20;
          pts.push([(1 - u) ** 2 * cur[0] + 2 * (1 - u) * u * c[0] + u * u * e[0], (1 - u) ** 2 * cur[1] + 2 * (1 - u) * u * c[1] + u * u * e[1]]);
        }
        cur = e;
      } else if (cmd === 'C') {
        const c1: Pt = [num(), num()];
        const c2: Pt = [num(), num()];
        const e: Pt = [num(), num()];
        for (let k = 1; k <= 20; k++) {
          const u = k / 20;
          const m = 1 - u;
          const f = (a: number, b: number, c: number, e2: number) => m ** 3 * a + 3 * m * m * u * b + 3 * m * u * u * c + u ** 3 * e2;
          pts.push([f(cur[0], c1[0], c2[0], e[0]), f(cur[1], c1[1], c2[1], e[1])]);
        }
        cur = e;
      }
    }
    return pts;
  }

  function expectOnCanvas(container: HTMLElement) {
    const [, , W, H] = (container.querySelector('svg')?.getAttribute('viewBox') ?? '').split(' ').map(Number);
    expect(W).toBeGreaterThan(0);
    expect(H).toBeGreaterThan(0);
    for (const edge of container.querySelectorAll('[data-testid="graph-edge"]')) {
      for (const [x, y] of sample(edge.querySelector('path')?.getAttribute('d') ?? '')) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(W);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThanOrEqual(H);
      }
      const label = edge.querySelector('text');
      const lx = Number(label?.getAttribute('x'));
      const ly = Number(label?.getAttribute('y'));
      expect(lx).toBeGreaterThanOrEqual(LABEL_MARGIN);
      expect(lx).toBeLessThanOrEqual(W - LABEL_MARGIN);
      expect(ly).toBeGreaterThanOrEqual(LABEL_MARGIN);
      expect(ly).toBeLessThanOrEqual(H - LABEL_MARGIN);
    }
    for (const node of container.querySelectorAll('[data-testid="graph-node"]')) {
      const c = node.querySelector('circle') as Element;
      const [cx, cy, r] = ['cx', 'cy', 'r'].map((a) => Number(c.getAttribute(a)));
      expect(cx - r).toBeGreaterThanOrEqual(0);
      expect(cx + r).toBeLessThanOrEqual(W);
      expect(cy - r).toBeGreaterThanOrEqual(0);
      expect(cy + r).toBeLessThanOrEqual(H);
      // The dist label hangs below the node: its baseline plus a descender stays on the canvas.
      const dist = node.querySelectorAll('text')[1];
      expect(Number(dist.getAttribute('y')) + 4).toBeLessThanOrEqual(H);
    }
  }

  const extremes: [number, number][] = [
    [0.06, 0.06], [0.94, 0.06], [0.06, 0.94], [0.94, 0.94], [0.5, 0.06], [0.06, 0.5], [0.94, 0.5], [0.5, 0.94], [0.5, 0.5],
  ];

  it('keeps self-loops and their weights on the canvas at every border, corner and the centre, even stacked', () => {
    for (const [x, y] of extremes) {
      for (const count of [1, 3, 30]) {
        const v: GraphView = {
          directed: false,
          nodes: [{ id: 1, x, y, label: '0', state: 'idle' }],
          edges: Array.from({ length: count }, (_, i) => ({ u: 1, v: 1, w: 90 + (i % 10), state: 'idle' as const })),
        };
        const { container, unmount } = render(<GraphRenderer view={v} />);
        expectOnCanvas(container);
        unmount();
      }
    }
  });

  it('keeps nodes and their dist labels on the canvas at every border and corner', () => {
    const v: GraphView = {
      directed: false,
      nodes: extremes.map(([x, y], i) => ({ id: i + 1, x, y, label: '∞', state: 'idle' as const })),
      edges: [],
    };
    const { container } = render(<GraphRenderer view={v} />);
    expectOnCanvas(container);
  });

  it('keeps text readable: at least ~11px on a 320px-wide phone canvas', () => {
    const { container } = render(<GraphRenderer view={view(true)} />);
    const svg = container.querySelector('svg') as SVGSVGElement;
    const [, , W] = (svg.getAttribute('viewBox') as string).split(' ').map(Number);
    const texts = Array.from(svg.querySelectorAll('text'));
    expect(texts.length).toBeGreaterThan(0);
    for (const t of texts) expect(baseFont(t) * (320 / W)).toBeGreaterThanOrEqual(11);
  });

  it('keeps 30 parallel edges (either direction) and their weights on the canvas, even along a border', () => {
    for (const [a, b] of [[[0.06, 0.06], [0.94, 0.06]], [[0.06, 0.06], [0.06, 0.94]], [[0.3, 0.5], [0.7, 0.5]], [[0.06, 0.94], [0.94, 0.06]]] as [Pt, Pt][]) {
      for (const count of [2, 3, 30]) {
        const v: GraphView = {
          directed: true,
          nodes: [
            { id: 1, x: a[0], y: a[1], label: '0', state: 'idle' },
            { id: 2, x: b[0], y: b[1], label: '1', state: 'idle' },
          ],
          edges: Array.from({ length: count }, (_, i) => (i % 2 ? { u: 2, v: 1, w: 7, state: 'idle' as const } : { u: 1, v: 2, w: 8, state: 'idle' as const })),
        };
        const { container, unmount } = render(<GraphRenderer view={v} />);
        expectOnCanvas(container);
        unmount();
      }
    }
  });
});
