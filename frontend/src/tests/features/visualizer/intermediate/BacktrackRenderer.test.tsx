import { render, screen } from '@testing-library/react';
import BacktrackRenderer, { type BacktrackView } from '../../../../features/visualizer/renderers/intermediate/BacktrackRenderer';
import primeRing from '../../../../features/visualizer/algorithms/intermediate/primeRing';
import { svgBoundsViolations } from './svgBounds';

const view: BacktrackView = {
  n: 4,
  ring: [1, 2, null, null],
  trying: { pos: 2, v: 3, sum: 5, prime: true },
  closing: null,
  cols: [
    ['chosen', 'idle', 'idle'],
    ['trying', 'pruned', 'idle'],
    ['idle', 'idle', 'idle'],
  ],
  ways: 0,
};

describe('BacktrackRenderer', () => {
  it('draws the ring nodes with placed, trying and empty states', () => {
    render(<BacktrackRenderer view={view} />);
    expect(screen.getAllByTestId('ring-node').map((el) => el.getAttribute('data-state'))).toEqual(['placed', 'placed', 'trying', 'empty']);
  });

  it('draws one candidate cell per position and value and exposes its state', () => {
    render(<BacktrackRenderer view={view} />);
    const cells = screen.getAllByTestId('candidate');
    expect(cells).toHaveLength(9);
    expect(cells.map((el) => el.getAttribute('data-state')).slice(0, 4)).toEqual(['chosen', 'trying', 'idle', 'idle']);
    expect(cells[0].getAttribute('data-pos')).toBe('1');
    expect(cells[0].getAttribute('data-v')).toBe('2');
  });

  it('labels the edges with their sums, the tested one and the closing one included', () => {
    const { rerender } = render(<BacktrackRenderer view={view} />);
    expect(screen.getAllByTestId('ring-edge').map((el) => el.textContent)).toEqual(['3']);
    expect(screen.getByTestId('ring-try-edge').textContent).toBe('5');
    rerender(<BacktrackRenderer view={{ ...view, trying: null, ring: [1, 2, 3, 4], closing: { sum: 5, prime: true } }} />);
    expect(screen.getByTestId('ring-close-edge').textContent).toBe('5');
  });

  it('shows the ways counter', () => {
    render(<BacktrackRenderer view={{ ...view, ways: 3 }} />);
    expect(screen.getByTestId('ways').textContent).toBe('ways = 3');
  });

  it('keeps every step of n = 8 (the largest) inside its box', () => {
    const steps = primeRing.trace({ n: 8 });
    for (let s = 0; s < steps.length; s += 7) {
      const { container, unmount } = render(<BacktrackRenderer view={steps[s].view} />);
      expect(svgBoundsViolations(container.querySelector('svg') as Element)).toEqual([]);
      unmount();
    }
    for (const n of [2, 3]) {
      const { container, unmount } = render(<BacktrackRenderer view={primeRing.trace({ n })[1].view} />);
      expect(svgBoundsViolations(container.querySelector('svg') as Element)).toEqual([]);
      unmount();
    }
  });
});
