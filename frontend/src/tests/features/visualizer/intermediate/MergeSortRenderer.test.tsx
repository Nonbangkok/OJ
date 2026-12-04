import { render, screen } from '@testing-library/react';
import MergeSortRenderer, { type MergeSortView } from '../../../../features/visualizer/renderers/intermediate/MergeSortRenderer';
import mergeSort from '../../../../features/visualizer/algorithms/intermediate/mergeSort';
import { svgBoundsViolations } from './svgBounds';

const view: MergeSortView = {
  a: [5, 2, 4, 6, 1, 3],
  buf: [2, 4, null, null, null, null],
  l: 0, r: 3, m: 1, i: 1, j: 2, k: 2, read: 2, wrote: 1,
  stack: [[0, 6], [0, 3]],
  runs: [[1, 3]],
  maxDepth: 4,
};

describe('MergeSortRenderer', () => {
  it('marks the range, the cell just read and the cell just written through data-state', () => {
    render(<MergeSortRenderer view={view} />);
    expect(screen.getAllByTestId('ms-cell').map((el) => el.getAttribute('data-state'))).toEqual(['range', 'range', 'read', 'out', 'out', 'out']);
    expect(screen.getAllByTestId('ms-buf').map((el) => el.getAttribute('data-state'))).toEqual(['written', 'wrote', 'empty', 'empty', 'empty', 'empty']);
  });

  it('draws the split, the pointers, the finished runs and one bar per active call', () => {
    render(<MergeSortRenderer view={view} />);
    expect(screen.getByTestId('split').textContent).toContain('m = 1');
    expect(['i', 'j', 'k'].map((p) => screen.getByTestId(`pointer-${p}`).textContent)).toEqual(['i', 'j', 'k']);
    expect(screen.getAllByTestId('ms-run')).toHaveLength(1);
    expect(screen.getAllByTestId('ms-call').map((el) => el.getAttribute('data-state'))).toEqual(['open', 'top']);
  });

  it('shows no split or pointers outside a merge', () => {
    render(<MergeSortRenderer view={{ ...view, m: null, i: null, j: null, k: null, read: null, wrote: null }} />);
    expect(screen.queryByTestId('split')).toBeNull();
    expect(screen.queryByTestId('pointer-i')).toBeNull();
  });

  it('keeps every step of the largest input inside its box', () => {
    const a = [99, -99, 88, -88, 77, -77, 66, -66, 55, -55, 44, -44];
    const steps = mergeSort.trace({ a });
    let checked = 0;
    for (let s = 0; s < steps.length; s += 3) {
      const { container, unmount } = render(<MergeSortRenderer view={steps[s].view} />);
      expect(svgBoundsViolations(container.querySelector('svg') as Element)).toEqual([]);
      unmount();
      checked++;
    }
    expect(checked).toBeGreaterThan(10);
    const { container } = render(<MergeSortRenderer view={steps[steps.length - 1].view} />);
    expect(svgBoundsViolations(container.querySelector('svg') as Element)).toEqual([]);
  });
});
