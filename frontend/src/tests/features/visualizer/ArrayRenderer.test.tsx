import { render, screen } from '@testing-library/react';
import ArrayRenderer from '../../../features/visualizer/renderers/ArrayRenderer';

describe('ArrayRenderer', () => {
  it('draws n cells and a mid pointer label', () => {
    render(<ArrayRenderer view={{ values: [1, 3, 5, 7], pointers: [{ name: 'mid', index: 2 }], range: [0, 4], highlight: [2], result: null }} />);
    expect(screen.getAllByTestId('array-cell')).toHaveLength(4);
    expect(screen.queryByTestId('array-ghost')).toBeNull();
    expect(screen.getByTestId('pointer-mid').closest('[data-index]')?.getAttribute('data-index')).toBe('2');
  });

  it('draws a ghost cell when a pointer sits at n', () => {
    render(<ArrayRenderer view={{ values: [1, 3], pointers: [{ name: 'hi', index: 2 }], range: [0, 2], highlight: [], result: null }} />);
    expect(screen.getAllByTestId('array-cell')).toHaveLength(2);
    expect(screen.getByTestId('array-ghost')).toBeTruthy();
    expect(screen.getByTestId('pointer-hi')).toBeTruthy();
  });

  it('marks a result of n on the ghost cell', () => {
    render(<ArrayRenderer view={{ values: [1, 3], pointers: [{ name: 'lo', index: 2 }], range: [2, 2], highlight: [], result: 2 }} />);
    expect(screen.getByTestId('array-ghost').className).toMatch(/result/);
  });

  it('shows a not-found cue when the result is -1', () => {
    render(<ArrayRenderer view={{ values: [1, 3], pointers: [], range: null, highlight: [], result: -1 }} />);
    expect(screen.getByTestId('not-found').textContent).toBe('not found');
  });
});
