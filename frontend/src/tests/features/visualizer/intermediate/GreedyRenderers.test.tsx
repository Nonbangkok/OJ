import type { ReactElement } from 'react';
import { render, screen } from '@testing-library/react';
import JobsRenderer from '../../../../features/visualizer/renderers/intermediate/JobsRenderer';
import RoadRenderer from '../../../../features/visualizer/renderers/intermediate/RoadRenderer';
import PotionsRenderer from '../../../../features/visualizer/renderers/intermediate/PotionsRenderer';
import FractionalRenderer from '../../../../features/visualizer/renderers/intermediate/FractionalRenderer';
import deadlineJobs from '../../../../features/visualizer/algorithms/intermediate/deadlineJobs';
import refuelStops from '../../../../features/visualizer/algorithms/intermediate/refuelStops';
import potions from '../../../../features/visualizer/algorithms/intermediate/potions';
import fractionalKnapsack from '../../../../features/visualizer/algorithms/intermediate/fractionalKnapsack';
import { svgBoundsViolations } from './svgBounds';

const svgOf = (c: HTMLElement) => c.querySelector('svg') as Element;

describe('greedy family renderers', () => {
  it('JobsRenderer: states, lateness with a + sign, worst', () => {
    render(
      <JobsRenderer
        view={{
          axisMax: 12,
          worst: 1,
          jobs: [
            { label: 'A', t: 3, d: 6, start: 0, finish: 3, state: 'done' },
            { label: 'B', t: 4, d: 9, start: 3, finish: 10, state: 'current' },
            { label: 'C', t: 1, d: 9, start: null, finish: null, state: 'pending' },
          ],
        }}
      />,
    );
    expect(screen.getAllByTestId('job').map((e) => e.getAttribute('data-state'))).toEqual(['done', 'current', 'pending']);
    expect(screen.getAllByTestId('lateness').map((e) => e.textContent)).toEqual(['-3', '+1']);
    expect(screen.getByTestId('worst').textContent).toBe('worst = 1');
  });

  it('RoadRenderer: station states and the reach bar', () => {
    render(<RoadRenderer view={{ target: 100, reach: 70, stops: 1, axisMax: 140, stations: [{ x: 10, f: 60, state: 'used' }, { x: 20, f: 30, state: 'passed' }, { x: 60, f: 40, state: 'ahead' }] }} />);
    expect(screen.getAllByTestId('station').map((e) => e.getAttribute('data-state'))).toEqual(['used', 'passed', 'ahead']);
    expect(screen.getByTestId('reach').textContent).toBe('reach = 70');
  });

  it('PotionsRenderer: bottle states and the heap, smallest first', () => {
    render(<PotionsRenderer view={{ hp: 2, heap: [-3, 1], bottles: [{ a: 4, state: 'thrown' }, { a: -3, state: 'drunk' }, { a: 1, state: 'current' }] }} />);
    expect(screen.getAllByTestId('bottle').map((e) => e.getAttribute('data-state'))).toEqual(['thrown', 'drunk', 'current']);
    expect(screen.getAllByTestId('heap-item').map((e) => e.textContent)).toEqual(['-3', '1']);
  });

  it('FractionalRenderer: pieces of the bag and per-item take', () => {
    render(<FractionalRenderer view={{ cap: 10, left: 0, total: 14.6, axisMax: 10, items: [{ label: 'A', w: 6, v: 9, take: 6, state: 'done' }, { label: 'B', w: 5, v: 7, take: 4, state: 'done' }, { label: 'C', w: 5, v: 7, take: 0, state: 'pending' }] }} />);
    expect(screen.getAllByTestId('bag-piece')).toHaveLength(2);
    expect(screen.getAllByTestId('item-take')).toHaveLength(2);
    expect(screen.getByTestId('total').textContent).toBe('total = 14.6');
  });

  it('RoadRenderer keeps station labels at least 20 units apart at the limit (target 200, a station every 25)', () => {
    const stations: [number, number][] = Array.from({ length: 8 }, (_, i) => [1 + i * 25, 99]);
    const steps = refuelStops.trace({ target: 200, fuel: 1, stations });
    const { container } = render(<RoadRenderer view={steps[steps.length - 1].view} />);
    const xs = [...container.querySelectorAll('[data-testid="station"] circle')].map((c) => Number(c.getAttribute('cx')));
    expect(xs).toHaveLength(8);
    const gaps = xs.slice(1).map((x, i) => x - xs[i]);
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(20);
  });

  it('every step of the largest inputs stays inside the viewBox', () => {
    const cases: [string, { view: unknown }[], (v: any) => ReactElement][] = [
      ['jobs', deadlineJobs.trace({ jobs: Array.from({ length: 10 }, (_, i) => [20, 99 - i] as [number, number]) }), (v) => <JobsRenderer view={v} />],
      ['road', refuelStops.trace({ target: 99, fuel: 99, stations: Array.from({ length: 8 }, (_, i) => [92 + i, 99] as [number, number]) }), (v) => <RoadRenderer view={v} />],
      ['road far', refuelStops.trace({ target: 99, fuel: 1, stations: Array.from({ length: 8 }, (_, i) => [1 + i, 99] as [number, number]) }), (v) => <RoadRenderer view={v} />],
      ['potions', potions.trace({ a: [-99, 99, -99, 99, -99, 99, -99, 99, -99, 99, -99, 99] }), (v) => <PotionsRenderer view={v} />],
      ['fractional', fractionalKnapsack.trace({ cap: 30, items: Array.from({ length: 8 }, (_, i) => [20, 99 - i] as [number, number]) }), (v) => <FractionalRenderer view={v} />],
    ];
    for (const [name, steps, make] of cases) {
      expect(steps.length).toBeGreaterThan(3);
      for (const step of steps) {
        const { container, unmount } = render(make(step.view));
        expect({ name, v: svgBoundsViolations(svgOf(container)) }).toEqual({ name, v: [] });
        unmount();
      }
    }
  });
});
