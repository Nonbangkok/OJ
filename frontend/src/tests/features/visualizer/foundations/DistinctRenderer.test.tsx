import { render, screen } from '@testing-library/react';
import distinct from '../../../../features/visualizer/algorithms/foundations/slidingWindowDistinct';

describe('DistinctRenderer', () => {
  const steps = distinct.trace({ a: [1, 2, 1, 3, 4, 2, 3], k: 4 });

  it('draws no cnt strip before cnt exists, then the strip with the touched cell in data-state', () => {
    const { rerender } = render(<distinct.Renderer view={steps[0].view} />);
    expect(screen.queryAllByTestId('count-cell')).toHaveLength(0);
    const add = steps.find((s) => s.narration.includes('add(')) as (typeof steps)[number];
    rerender(<distinct.Renderer view={add.view} />);
    const cells = screen.getAllByTestId('count-cell');
    expect(cells).toHaveLength(4);
    expect(cells.filter((c) => c.getAttribute('data-state') === 'touched')).toHaveLength(1);
    expect(screen.getByTestId('distinct').textContent).toBe('distinct = 1');
  });

  it('lists the printed values and draws the window bar', () => {
    const last = steps[steps.length - 1];
    render(<distinct.Renderer view={last.view} />);
    expect(screen.getByTestId('printed').textContent).toBe('printed: 3 4 4 3');
    const mid = steps.find((s) => s.view.window && s.view.window[1] - s.view.window[0] === 3) as (typeof steps)[number];
    render(<distinct.Renderer view={mid.view} />);
    // One bar spans the four cells of the window.
    const bar = screen.getByTestId('window-bar');
    expect(Number(bar.getAttribute('data-to')) - Number(bar.getAttribute('data-from'))).toBe(3);
  });

  it('fits twelve distinct values: twelve cnt columns', () => {
    const a = Array.from({ length: 12 }, (_, i) => i * 8);
    const s = distinct.trace({ a, k: 3 });
    render(<distinct.Renderer view={s[s.length - 1].view} />);
    expect(screen.getAllByTestId('count-cell')).toHaveLength(12);
  });
});
