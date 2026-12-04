import { render, screen } from '@testing-library/react';
import SweepRenderer, { type SweepView } from '../../../../features/visualizer/renderers/strings/SweepRenderer';

const base: SweepView = {
  intervals: [{ l: 1, r: 3 }, { l: 2, r: 4 }, { l: 6, r: 7 }],
  shown: 3,
  events: [{ x: 1, type: 0 }, { x: 2, type: 0 }, { x: 3, type: 1 }, { x: 4, type: 1 }, { x: 6, type: 0 }, { x: 7, type: 1 }],
  sorted: true,
  processed: 2,
  sweepX: 3,
  cur: 1,
  best: 2,
  states: ['done', 'active', 'future'],
};

describe('SweepRenderer', () => {
  it('draws one bar per interval, with a state that is not only colour', () => {
    render(<SweepRenderer view={base} />);
    const bars = screen.getAllByTestId('sweep-interval');
    expect(bars.map((b) => b.getAttribute('data-state'))).toEqual(['done', 'active', 'future']);
  });

  it('draws the sweep position and the counters', () => {
    render(<SweepRenderer view={base} />);
    expect(screen.getByTestId('sweep-position').getAttribute('data-x')).toBe('3');
    expect(screen.getByTestId('sweep-counters').textContent).toContain('cur = 1');
    expect(screen.getByTestId('sweep-counters').textContent).toContain('best = 2');
  });

  it('lists the events sorted and marks the one just handled', () => {
    render(<SweepRenderer view={base} />);
    const chips = screen.getAllByTestId('sweep-event');
    expect(chips.map((c) => c.textContent)).toEqual(['(1,0)', '(2,0)', '(3,1)', '(4,1)', '(6,0)', '(7,1)']);
    expect(chips.map((c) => c.getAttribute('data-state'))).toEqual(['done', 'done', 'current', 'next', 'next', 'next']);
  });

  it('draws the largest allowed view (8 intervals over 0..20) inside its viewBox', () => {
    const intervals = Array.from({ length: 8 }, (_, i) => ({ l: i, r: 20 - i }));
    const events = intervals.flatMap((p) => [{ x: p.l, type: 0 as const }, { x: p.r, type: 1 as const }]);
    const { container } = render(<SweepRenderer view={{ ...base, intervals, shown: 8, events, processed: -1, sweepX: null, states: intervals.map(() => 'future' as const) }} />);
    const svg = container.querySelector('svg') as SVGSVGElement;
    const [, , w, h] = (svg.getAttribute('viewBox') ?? '').split(' ').map(Number);
    expect(screen.getAllByTestId('sweep-interval')).toHaveLength(8);
    for (const el of Array.from(svg.querySelectorAll('[data-x2]'))) {
      expect(Number(el.getAttribute('data-x2'))).toBeLessThanOrEqual(w);
      expect(Number(el.getAttribute('data-y2'))).toBeLessThanOrEqual(h);
    }
    expect(w).toBeGreaterThan(0);
  });
});
