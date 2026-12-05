import { render, screen } from '@testing-library/react';
import RecursionTreeRenderer, { type RecursionView } from '../../../../features/visualizer/renderers/foundations-b/RecursionTreeRenderer';
import recursionTree from '../../../../features/visualizer/algorithms/foundations-b/recursionTree';
import { baseFont } from '../textBase';

const view = (): RecursionView => ({
  cols: 2,
  levels: 2,
  nodes: [
    { id: 0, parent: null, label: 'i=0', value: '{}', edge: null, state: 'waiting', x: 0.5, depth: 0 },
    { id: 1, parent: 0, label: 'i=1', value: '{1}', edge: 'take', state: 'active', x: 0, depth: 1 },
  ],
});

describe('RecursionTreeRenderer', () => {
  it('draws one box per call with its state and value', () => {
    render(<RecursionTreeRenderer view={view()} />);
    const nodes = screen.getAllByTestId('rec-node');
    expect(nodes).toHaveLength(2);
    expect(nodes[0].getAttribute('data-state')).toBe('waiting');
    expect(nodes[1].getAttribute('data-state')).toBe('active');
    expect(screen.getAllByTestId('rec-value')[1].textContent).toBe('{1}');
    expect(screen.getAllByTestId('rec-edge')).toHaveLength(1);
    expect(screen.getByText('take')).toBeTruthy();
  });

  it('draws the whole tree of the largest input inside its viewBox', () => {
    const steps = recursionTree.trace({ fn: 'subsets', n: 4, a: [1, 2, 3, 4] });
    const { container } = render(<RecursionTreeRenderer view={steps[steps.length - 1].view} />);
    const svg = container.querySelector('svg') as SVGSVGElement;
    const [, , w, h] = (svg.getAttribute('viewBox') ?? '').split(' ').map(Number);
    expect(screen.getAllByTestId('rec-node')).toHaveLength(31);
    for (const rect of Array.from(container.querySelectorAll('rect'))) {
      const x = Number(rect.getAttribute('x'));
      const y = Number(rect.getAttribute('y'));
      expect(x).toBeGreaterThanOrEqual(0);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(x + Number(rect.getAttribute('width'))).toBeLessThanOrEqual(w);
      expect(y + Number(rect.getAttribute('height'))).toBeLessThanOrEqual(h);
    }
  });

  it('keeps text at or above 11px, with a role and no font-size attribute: box text is a value, edge text a label', () => {
    const { container } = render(<RecursionTreeRenderer view={view()} />);
    for (const t of Array.from(container.querySelectorAll('text'))) {
      expect(baseFont(t)).toBeGreaterThanOrEqual(11);
      expect(t.hasAttribute('font-size')).toBe(false);
      expect(t.getAttribute('data-viz-text')).toBe(t.closest('[data-testid="rec-node"]') ? 'value' : 'label');
    }
  });
});
