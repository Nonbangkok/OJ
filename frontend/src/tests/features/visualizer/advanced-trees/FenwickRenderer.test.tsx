import { render, screen } from '@testing-library/react';
import { CanvasSizeContext, type CanvasSize } from '../../../../features/visualizer/motion';
import FenwickRenderer, { LABEL_FONT, type FenwickView } from '../../../../features/visualizer/renderers/advanced-trees/FenwickRenderer';
import { baseFont } from '../textBase';
import { bitLength, coverage, lowbit, toBinary } from '../../../../features/visualizer/renderers/advanced-trees/fenwickGeometry';

const view = (n: number, over: Partial<FenwickView> = {}): FenwickView => ({
  n,
  a: Array.from({ length: n }, (_, i) => i + 1),
  t: Array.from({ length: n }, (_, i) => (i + 1) * 3),
  cur: null,
  visited: [],
  lowbit: null,
  next: null,
  dir: null,
  target: null,
  sum: null,
  label: 'test',
  ...over,
});

describe('fenwick geometry', () => {
  it('computes lowbit, binary text and the range a cell covers', () => {
    expect([6, 8, 12, 7].map(lowbit)).toEqual([2, 8, 4, 1]);
    expect(toBinary(6, 4)).toBe('0110');
    expect(bitLength(16)).toBe(5);
    expect(coverage(6)).toEqual([5, 6]);
    expect(coverage(8)).toEqual([1, 8]);
    expect(coverage(7)).toEqual([7, 7]);
  });
});

describe('FenwickRenderer', () => {
  it('draws one bar and one array cell per index, with states as data-state', () => {
    render(<FenwickRenderer view={view(8, { cur: 6, lowbit: 2, next: 4, dir: 'down', visited: [{ i: 7, sign: '+' }], sum: 14 })} />);
    expect(screen.getAllByTestId('fenwick-bar')).toHaveLength(8);
    expect(screen.getAllByTestId('fenwick-cell')).toHaveLength(8);
    const bars = screen.getAllByTestId('fenwick-bar');
    expect(bars[5].getAttribute('data-state')).toBe('current');
    expect(bars[6].getAttribute('data-state')).toBe('visited');
    expect(bars[6].getAttribute('data-sign')).toBe('+');
    expect(bars[0].getAttribute('data-state')).toBe('idle');
    // a[5..6] is what t[6] covers; a[7] is covered by the visited t[7].
    const cells = screen.getAllByTestId('fenwick-cell');
    expect(cells[4].getAttribute('data-state')).toBe('cover');
    expect(cells[5].getAttribute('data-state')).toBe('cover');
    expect(cells[6].getAttribute('data-state')).toBe('plus');
    expect(cells[0].getAttribute('data-state')).toBe('idle');
  });

  it('shows i, its binary form, the lowbit and the jump', () => {
    render(<FenwickRenderer view={view(8, { cur: 6, lowbit: 2, next: 4, dir: 'down' })} />);
    const info = screen.getByTestId('fenwick-info').textContent as string;
    expect(info).toContain('i = 6 = 0110');
    expect(info).toContain('i & -i = 0010 = 2');
    expect(info).toContain('i -= i & -i');
    expect(info).toContain('→  4');
  });

  it('marks the add target and a subtracted prefix with a minus sign', () => {
    render(<FenwickRenderer view={view(8, { target: 3, cur: 3, lowbit: 1, next: 4, dir: 'up' })} />);
    expect(screen.getAllByTestId('fenwick-cell')[2].getAttribute('data-state')).toBe('target');
    expect(screen.getByTestId('fenwick-info').textContent).toContain('i += i & -i');
    const { unmount } = render(<FenwickRenderer view={view(8, { visited: [{ i: 4, sign: '-' }] })} />);
    expect(screen.getAllByTestId('fenwick-bar')[3 + 8].getAttribute('data-sign')).toBe('-');
    expect(screen.getAllByTestId('fenwick-bar')[3 + 8].textContent).toContain('−t[4]');
    unmount();
  });

  it('keeps 16 cells inside the viewBox with readable text and no overlap', () => {
    const t = Array.from({ length: 16 }, (_, i) => (i % 2 ? -1587 : 1587));
    const { container } = render(
      <FenwickRenderer view={view(16, { t, a: t, cur: 16, lowbit: 16, next: 32, dir: 'up', visited: Array.from({ length: 15 }, (_, i) => ({ i: i + 1, sign: '-' as const })), sum: -20000 })} />,
    );
    const svg = container.querySelector('svg') as SVGSVGElement;
    const [, , W, H] = (svg.getAttribute('viewBox') as string).split(' ').map(Number);
    const num = (el: Element, a: string) => Number(el.getAttribute(a));
    for (const r of Array.from(svg.querySelectorAll('rect'))) {
      expect(num(r, 'x')).toBeGreaterThanOrEqual(0);
      expect(num(r, 'y')).toBeGreaterThanOrEqual(0);
      expect(num(r, 'x') + num(r, 'width')).toBeLessThanOrEqual(W);
      expect(num(r, 'y') + num(r, 'height')).toBeLessThanOrEqual(H);
    }
    for (const tx of Array.from(svg.querySelectorAll('text'))) {
      expect(num(tx, 'x')).toBeGreaterThan(0);
      expect(num(tx, 'x')).toBeLessThan(W);
      expect(num(tx, 'y')).toBeGreaterThan(0);
      expect(num(tx, 'y')).toBeLessThan(H);
    }
    // Bars of one level never overlap each other.
    const bars = screen.getAllByTestId('fenwick-bar').map((g) => g.querySelector('rect') as Element);
    for (const p of bars) {
      for (const q of bars) {
        if (p === q || num(p, 'y') !== num(q, 'y')) continue;
        const separate = num(p, 'x') + num(p, 'width') <= num(q, 'x') || num(q, 'x') + num(q, 'width') <= num(p, 'x');
        expect(separate).toBe(true);
      }
    }
    // Values that do not fit are squeezed into their bar, never drawn outside it.
    for (const g of screen.getAllByTestId('fenwick-bar')) {
      const rect = g.querySelector('rect') as Element;
      for (const tx of Array.from(g.querySelectorAll('text'))) {
        const len = tx.getAttribute('textLength');
        const width = len ? Number(len) : 0.6 * baseFont(tx) * (tx.textContent ?? '').length;
        expect(width).toBeLessThanOrEqual(num(rect, 'width'));
      }
    }
  });

  it('sizes the drawing to the canvas: values up to 26px, labels from 11px, and only a drawing at its floor scrolls', () => {
    const canvases: CanvasSize[] = [
      { width: 556, height: 500, phone: false, scale: 1.07 },
      { width: 1004, height: 400, phone: false, scale: 1.1 },
      { width: 320, height: 0, phone: true, scale: 1 },
    ];
    for (const canvas of canvases) {
      for (const v of [view(1), view(5), view(8), view(16)]) {
        const { container, unmount } = render(
          <CanvasSizeContext value={canvas}>
            <FenwickRenderer view={v} />
          </CanvasSizeContext>,
        );
        const svg = container.querySelector('svg') as SVGSVGElement;
        const [, , W, H] = (svg.getAttribute('viewBox') as string).split(' ').map(Number);
        const scale = Number(svg.getAttribute('data-fit-scale'));
        expect(Number(svg.getAttribute('width'))).toBe(Math.round(W * scale));
        expect(Number(svg.getAttribute('height'))).toBe(Math.round(H * scale));
        for (const tx of Array.from(svg.querySelectorAll('text'))) {
          // Text roles: a value grows with the drawing to 26px, a label to 16px (motion/text.ts).
          const role = tx.getAttribute('data-viz-text');
          expect(role === 'value' || role === 'label').toBe(true);
          expect(tx.hasAttribute('font-size')).toBe(false);
          const px = baseFont(tx) * scale;
          expect(px).toBeGreaterThanOrEqual(11 - 0.01);
          if (role === 'value') expect(px).toBeLessThanOrEqual(26 + 1e-9);
        }
        // Above its floor the drawing fits the canvas width (phones: the width only).
        if (scale > 11 / LABEL_FONT + 0.01) expect(W * scale).toBeLessThanOrEqual(canvas.width - 16);
        unmount();
      }
    }
  });

  it('draws an optional values row, caption and info override', () => {
    render(<FenwickRenderer view={view(4, { values: [10, 20, 30, 40], caption: 'my caption', info: ['line a', 'line b'] })} />);
    expect(screen.getAllByTestId('fenwick-value').map((el) => el.textContent)).toEqual(['10', '20', '30', '40']);
    const info = screen.getByTestId('fenwick-info').textContent as string;
    expect(info).toContain('line a');
    expect(info).toContain('my caption');
  });

  it('keeps the values row inside the viewBox', () => {
    const { container } = render(<FenwickRenderer view={view(16, { values: Array<number>(16).fill(-99) })} />);
    const svg = container.querySelector('svg') as SVGSVGElement;
    const H = Number((svg.getAttribute('viewBox') as string).split(' ')[3]);
    for (const tx of Array.from(svg.querySelectorAll('text'))) expect(Number(tx.getAttribute('y'))).toBeLessThan(H);
  });
});
