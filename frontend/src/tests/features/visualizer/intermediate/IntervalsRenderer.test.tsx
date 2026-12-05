import { render, screen } from '@testing-library/react';
import IntervalsRenderer, { type IntervalsView } from '../../../../features/visualizer/renderers/intermediate/IntervalsRenderer';
import activitySelection from '../../../../features/visualizer/algorithms/intermediate/activitySelection';
import { svgBoundsViolations } from './svgBounds';

const view: IntervalsView = {
  axisMax: 11,
  lastEnd: 4,
  items: [
    { label: 'A', s: 1, e: 4, state: 'taken' },
    { label: 'B', s: 3, e: 5, state: 'skipped' },
    { label: 'D', s: 5, e: 7, state: 'current' },
    { label: 'G', s: 8, e: 11, state: 'pending' },
  ],
};

describe('IntervalsRenderer', () => {
  it('draws one bar per activity and exposes its state through data-state', () => {
    render(<IntervalsRenderer view={view} />);
    expect(screen.getAllByTestId('interval').map((el) => el.getAttribute('data-state'))).toEqual(['taken', 'skipped', 'current', 'pending']);
  });

  it('shows lastEnd as a line once set, and -∞ before', () => {
    const { rerender } = render(<IntervalsRenderer view={view} />);
    expect(screen.getByTestId('last-end').textContent).toContain('lastEnd = 4');
    rerender(<IntervalsRenderer view={{ ...view, lastEnd: null }} />);
    expect(screen.queryByTestId('last-end')).toBeNull();
    expect(screen.getByTestId('last-end-none').textContent).toContain('-∞');
  });

  it('strikes a skipped activity through (a cue besides colour)', () => {
    const { container } = render(<IntervalsRenderer view={view} />);
    expect(container.querySelectorAll('[data-state="skipped"] line')).toHaveLength(1);
  });

  it('keeps every drawing inside its box at the input limit', () => {
    const acts: [number, number][] = Array.from({ length: 12 }, (_, i) => [i * 8, Math.min(99, i * 8 + 12)]);
    const steps = activitySelection.trace({ acts: acts.map(([s, e]) => [s, Math.max(e, s + 1)] as [number, number]) });
    for (const step of [steps[0], steps[Math.floor(steps.length / 2)], steps[steps.length - 1]]) {
      const { container, unmount } = render(<IntervalsRenderer view={step.view} />);
      expect(svgBoundsViolations(container.querySelector('svg') as Element)).toEqual([]);
      unmount();
    }
    const { container } = render(<IntervalsRenderer view={{ ...view, axisMax: 99, lastEnd: 99 }} />);
    expect(svgBoundsViolations(container.querySelector('svg') as Element)).toEqual([]);
  });
});
