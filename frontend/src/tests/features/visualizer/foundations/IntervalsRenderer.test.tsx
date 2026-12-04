import fs from 'fs';
import path from 'path';
import { render, screen } from '@testing-library/react';
import IntervalsRenderer, { FONT_SIZE, layoutIntervals, VIEW_BOX, type IntervalsView } from '../../../../features/visualizer/renderers/foundations/IntervalsRenderer';

const view = (over: Partial<IntervalsView> = {}): IntervalsView => ({
  rows: [{ id: 2, s: 1, e: 5 }, { id: 3, s: 4, e: 9 }, { id: 1, s: 12, e: 20 }],
  axisMax: 20,
  sorted: true,
  active: null,
  clashAt: [],
  readout: '',
  ...over,
});

describe('IntervalsRenderer', () => {
  it('draws one bar per meeting, labelled with its input number', () => {
    render(<IntervalsRenderer view={view()} />);
    expect(screen.getAllByTestId('interval-bar')).toHaveLength(3);
    expect(screen.getAllByTestId('interval-label').map((el) => el.textContent)).toEqual(['#2', '#3', '#1']);
  });

  it('marks the pair being compared and the pairs that clash through data-state', () => {
    render(<IntervalsRenderer view={view({ active: 0, clashAt: [0] })} />);
    expect(screen.getAllByTestId('interval-bar').map((el) => el.getAttribute('data-state'))).toEqual(['current', 'current', 'idle']);
    expect(screen.getAllByTestId('overlap')).toHaveLength(1);
    expect(screen.getByTestId('overlap').getAttribute('data-state')).toBe('clash');
  });

  it('labels the compared rows i and i + 1', () => {
    render(<IntervalsRenderer view={view({ active: 1 })} />);
    expect(screen.getByTestId('pointer-i').textContent).toBe('i');
    expect(screen.getByTestId('pointer-i1').textContent).toBe('i + 1');
  });

  it('draws no overlap band for a pair that only touches', () => {
    render(<IntervalsRenderer view={view({ rows: [{ id: 1, s: 1, e: 5 }, { id: 2, s: 5, e: 8 }], axisMax: 8, active: 0, clashAt: [] })} />);
    expect(screen.queryByTestId('overlap')).toBeNull();
  });

  it('keeps every drawn box inside the viewBox with 12 meetings up to 99', () => {
    const rows = Array.from({ length: 12 }, (_, i) => ({ id: i + 1, s: i, e: 99 - i }));
    const boxes = layoutIntervals(view({ rows, axisMax: 99, active: 10, clashAt: Array.from({ length: 11 }, (_, i) => i) }));
    expect(boxes.length).toBeGreaterThan(12);
    for (const b of boxes) {
      expect(b.x0).toBeGreaterThanOrEqual(0);
      expect(b.x1).toBeLessThanOrEqual(VIEW_BOX.width);
      expect(b.y0).toBeGreaterThanOrEqual(0);
      expect(b.y1).toBeLessThanOrEqual(VIEW_BOX.height(12));
    }
  });

  it('ends the overlap band at the inner bar for nested meetings', () => {
    const nested = view({ rows: [{ id: 1, s: 0, e: 50 }, { id: 2, s: 10, e: 20 }], axisMax: 50, active: 0, clashAt: [0] });
    const boxes = layoutIntervals(nested);
    const band = boxes.find((b) => b.id === 'overlap-0');
    const inner = boxes.find((b) => b.id === 'bar-1');
    expect(band && inner && band.x1 <= inner.x1 + 0.001 && band.x0 >= inner.x0 - 0.001).toBe(true);
    const { container } = render(<IntervalsRenderer view={nested} />);
    const rect = container.querySelector('[data-testid="overlap"]');
    const bar = container.querySelectorAll('[data-testid="interval-bar"]')[1];
    const end = (el: Element) => Number(el.getAttribute('x')) + Number(el.getAttribute('width'));
    expect(end(rect as Element)).toBeLessThanOrEqual(end(bar) + 0.001);
  });

  it('renders SVG text at 11px or more on the narrowest canvas (340px wide at a 390px viewport)', () => {
    const css = fs.readFileSync(path.join(__dirname, '../../../../features/visualizer/renderers/foundations/IntervalsRenderer.module.css'), 'utf8');
    const font = Number(/\.svg \{[^}]*font-size: ([\d.]+)px/.exec(css)?.[1]);
    expect(font).toBe(FONT_SIZE);
    expect((font * 340) / VIEW_BOX.width).toBeGreaterThanOrEqual(11);
  });
});
