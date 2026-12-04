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

  it('draws the optional extras: counters, gap, room labels, a set and query points', () => {
    render(
      <SweepRenderer
        view={{
          ...base,
          counters: [{ label: 'covered', value: 6 }],
          gap: [2, 4],
          labels: [1, 2, null],
          sets: [{ name: 'freeRooms', items: [1, 2] }],
          queries: [{ x: 3, id: 0, answer: 2 }, { x: 9, id: 1, answer: null }],
        }}
      />,
    );
    expect(screen.getByTestId('sweep-counters').textContent).toBe('covered = 6');
    expect(screen.getByTestId('sweep-gap')).toBeTruthy();
    expect(screen.getAllByTestId('sweep-label').map((e) => e.textContent)).toEqual(['1', '2']);
    expect(screen.getByTestId('sweep-set').textContent).toBe('freeRooms12');
    expect(screen.getAllByTestId('sweep-query').map((e) => e.getAttribute('data-state'))).toEqual(['answered', 'pending']);
  });

  it('uses an event label when given and thins the axis labels on a long axis', () => {
    const { container } = render(<SweepRenderer view={{ ...base, intervals: [{ l: 0, r: 40 }], shown: 1, states: ['active'], events: [{ x: 0, type: 0, label: '(0,1,0)' }], processed: 0 }} />);
    expect(screen.getAllByTestId('sweep-event')[0].textContent).toBe('(0,1,0)');
    expect(container.querySelectorAll('svg text').length).toBeLessThan(25);
  });
});
