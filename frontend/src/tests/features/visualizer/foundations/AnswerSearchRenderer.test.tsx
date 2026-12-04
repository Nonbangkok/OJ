import fs from 'fs';
import path from 'path';
import { render, screen } from '@testing-library/react';
import AnswerSearchRenderer, { FONT_SIZE, layoutAnswerLine, VIEW_BOX, type AnswerSearchView } from '../../../../features/visualizer/renderers/foundations/AnswerSearchRenderer';

const base: AnswerSearchView = {
  max: 20,
  lo: 0,
  hi: 20,
  mid: null,
  history: [],
  check: null,
  answer: null,
};

describe('AnswerSearchRenderer', () => {
  it('draws the false side, the unknown stretch and the true side', () => {
    render(<AnswerSearchRenderer view={{ ...base, lo: 10, hi: 15, mid: 12, history: [{ value: 10, ok: false }, { value: 15, ok: true }] }} />);
    expect(screen.getByTestId('zone-false')).toBeTruthy();
    expect(screen.getByTestId('zone-unknown')).toBeTruthy();
    expect(screen.getByTestId('zone-true')).toBeTruthy();
    expect(screen.getByTestId('mid-marker').textContent).toContain('12');
    expect(screen.getAllByTestId('probe').map((p) => p.getAttribute('data-ok'))).toEqual(['false', 'true']);
  });

  it('leaves out an empty zone and the mid marker when there is none', () => {
    render(<AnswerSearchRenderer view={base} />);
    expect(screen.queryByTestId('zone-false')).toBeNull();
    expect(screen.queryByTestId('zone-true')).toBeNull();
    expect(screen.queryByTestId('mid-marker')).toBeNull();
  });

  it('marks the answer when the search has finished', () => {
    render(<AnswerSearchRenderer view={{ ...base, lo: 11, hi: 12, answer: 12 }} />);
    expect(screen.getByTestId('answer-marker').textContent).toContain('12');
  });

  it('draws the check as a table with the state of every machine in data-state', () => {
    const check = {
      T: 10,
      rows: [
        { t: 2, made: 5, state: 'done' as const },
        { t: 3, made: 3, state: 'current' as const },
        { t: 7, made: null, state: 'pending' as const },
      ],
      total: 8,
      goal: 10,
      verdict: null,
    };
    render(<AnswerSearchRenderer view={{ ...base, mid: 10, check }} />);
    expect(screen.getAllByTestId('check-row').map((r) => r.getAttribute('data-state'))).toEqual(['done', 'current', 'pending']);
    expect(screen.getByTestId('check-total').textContent).toContain('8');
  });

  it('keeps every drawn coordinate inside the viewBox at the largest range (1800) and 4-digit labels', () => {
    for (const [lo, hi] of [[0, 1800], [1799, 1800], [900, 901], [0, 1], [1800, 1800]] as const) {
      const boxes = layoutAnswerLine({ ...base, max: 1800, lo, hi, mid: Math.floor((lo + hi) / 2), answer: hi, history: [{ value: lo, ok: false }, { value: hi, ok: true }] });
      for (const b of boxes) {
        expect(b.x0).toBeGreaterThanOrEqual(0);
        expect(b.x1).toBeLessThanOrEqual(VIEW_BOX.width);
        expect(b.y0).toBeGreaterThanOrEqual(0);
        expect(b.y1).toBeLessThanOrEqual(VIEW_BOX.height);
      }
    }
  });

  it('never overlaps the lo and hi labels, even when they are one apart', () => {
    const boxes = layoutAnswerLine({ ...base, max: 1800, lo: 1000, hi: 1001 });
    const lo = boxes.find((b) => b.id === 'label-lo');
    const hi = boxes.find((b) => b.id === 'label-hi');
    expect(lo && hi && lo.x1 <= hi.x0).toBe(true);
  });

  it('renders SVG text at 11px or more on the narrowest canvas (340px wide at a 390px viewport)', () => {
    const css = fs.readFileSync(path.join(__dirname, '../../../../features/visualizer/renderers/foundations/AnswerSearchRenderer.module.css'), 'utf8');
    const font = Number(/\.svg \{[^}]*font-size: ([\d.]+)px/.exec(css)?.[1]);
    expect(font).toBe(FONT_SIZE);
    expect((font * 340) / VIEW_BOX.width).toBeGreaterThanOrEqual(11);
  });
});
