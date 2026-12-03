import { render, screen } from '@testing-library/react';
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
