import { render, screen } from '@testing-library/react';
import { CanvasSizeContext, type CanvasSize } from '../../../../features/visualizer/motion';
import AnswerSearchRenderer, {
  answerLineGeometry,
  FONT_SIZE,
  layoutAnswerLine,
  lineLabelUnits,
  VIEW_BOX,
  type AnswerSearchView,
} from '../../../../features/visualizer/renderers/foundations/AnswerSearchRenderer';
import { baseFont } from '../textBase';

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

  it('keeps every drawn coordinate inside the viewBox at the largest range (1800) and 4-digit labels, at every label size', () => {
    for (const units of [FONT_SIZE, lineLabelUnits(1.5), lineLabelUnits(2.25)]) {
      const { height } = answerLineGeometry(1800, units);
      for (const [lo, hi] of [[0, 1800], [1799, 1800], [900, 901], [0, 1], [1800, 1800]] as const) {
        const view = { ...base, max: 1800, lo, hi, mid: Math.floor((lo + hi) / 2), answer: hi, history: [{ value: lo, ok: false }, { value: hi, ok: true }] };
        for (const b of layoutAnswerLine(view, units)) {
          expect(b.x0).toBeGreaterThanOrEqual(0);
          expect(b.x1).toBeLessThanOrEqual(VIEW_BOX.width);
          expect(b.y0).toBeGreaterThanOrEqual(0);
          expect(b.y1).toBeLessThanOrEqual(height);
        }
      }
    }
  });

  it('keeps the line labels at the 16px label cap: smaller in drawing units as the drawing grows, never larger', () => {
    expect(lineLabelUnits(1)).toBe(FONT_SIZE);
    expect(lineLabelUnits(2) * 2).toBeCloseTo(16);
    expect(answerLineGeometry(20, lineLabelUnits(2)).height).toBeLessThan(answerLineGeometry(20).height);
  });

  it('gives every text a role: the table values are values, the line and the table head labels, the legend and caption notes', () => {
    const check = { T: 10, rows: [{ t: 2, made: 5, state: 'done' as const }], total: 5, goal: 10, verdict: null };
    const { container } = render(<AnswerSearchRenderer view={{ ...base, mid: 10, check, machines: 1 }} />);
    const role = (text: string) => screen.getByText(text).closest('[data-viz-text]')?.getAttribute('data-viz-text');
    expect(role('mid = 10')).toBe('label');
    expect(role('made = 5, M = 10')).toBe('label');
    expect(role('machine')).toBe('label');
    expect(role('5')).toBe('value');
    expect(role('ok = false')).toBe('note');
    expect(role('ok(10): items made in 10 seconds')).toBe('note');
    for (const t of Array.from(container.querySelectorAll('svg[role="img"] text'))) {
      expect(baseFont(t)).toBe(FONT_SIZE);
      expect(t.hasAttribute('font-size')).toBe(false);
    }
  });

  it('never overlaps the lo and hi labels, even when they are one apart', () => {
    const boxes = layoutAnswerLine({ ...base, max: 1800, lo: 1000, hi: 1001 });
    const lo = boxes.find((b) => b.id === 'label-lo');
    const hi = boxes.find((b) => b.id === 'label-hi');
    expect(lo && hi && lo.x1 <= hi.x0).toBe(true);
  });

  it('renders SVG text at 11px or more on the narrowest canvas (340px wide at a 390px viewport)', () => {
    expect((FONT_SIZE * 340) / VIEW_BOX.width).toBeGreaterThanOrEqual(11);
  });

  it('keeps the legend 13px and reserves its lines from the canvas width, so a narrow canvas does not overflow', () => {
    const narrow: CanvasSize = { width: 414, height: 560, scale: 1, phone: false };
    const wide: CanvasSize = { width: 1002, height: 398, scale: 1.1, phone: false };
    const fitAt = (canvas: CanvasSize) => {
      const { container } = render(
        <CanvasSizeContext value={canvas}>
          <AnswerSearchRenderer view={{ ...base, machines: 3 }} />
        </CanvasSizeContext>,
      );
      return Number((container.firstElementChild as HTMLElement).style.getPropertyValue('--viz-fit'));
    };
    expect(fitAt(wide)).toBeGreaterThan(1.4);
    expect(fitAt(narrow)).toBeLessThan(1);
  });
});
