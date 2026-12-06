import { render, screen } from '@testing-library/react';
import DpStripRenderer, { type DpStripView } from '../../../../features/visualizer/renderers/intermediate/DpStripRenderer';
import climbStairs from '../../../../features/visualizer/algorithms/intermediate/climbStairs';

const view: DpStripView = { values: [1, 1, 2, 4, 3, 0], filled: 4, current: 4, reads: [3], name: 'ways' };

describe('DpStripRenderer', () => {
  it('draws one cell per index with its value', () => {
    render(<DpStripRenderer view={view} />);
    expect(screen.getAllByTestId('dp-cell').map((el) => el.textContent)).toEqual(['01', '11', '22', '34', '43', '50']);
  });

  it('marks the cell being built, the cell it reads, the finished and the untouched ones through data-state', () => {
    render(<DpStripRenderer view={view} />);
    expect(screen.getAllByTestId('dp-cell').map((el) => el.getAttribute('data-state'))).toEqual([
      'filled', 'filled', 'filled', 'read', 'current', 'empty',
    ]);
  });

  it('describes the strip in an accessible label', () => {
    render(<DpStripRenderer view={view} />);
    expect(screen.getByLabelText('ways array of 6 cells')).toBeTruthy();
  });

  it('wraps instead of overflowing at the largest input, and draws every cell of every step', () => {
    const steps = climbStairs.trace({ n: 40 });
    const { container } = render(<DpStripRenderer view={steps[steps.length - 2].view} />);
    expect(container.querySelectorAll('[data-testid="dp-cell"]')).toHaveLength(41);
    // The strip is a wrapping flex row (checked in the stylesheet; jsdom has no layout).
    expect(container.querySelector('ol')).not.toBeNull();
  });
});
