import { render, screen } from '@testing-library/react';
import { baseFont } from '../textBase';
import BufferRenderer, { GLYPH_WIDTH, SMALLEST_FONT, bufferLayoutSize, type BufferCell, type BufferPanel, type BufferView, type CellState } from '../../../../features/visualizer/renderers/data-structures/BufferRenderer';

const cells = (n: number, value: number | null = 1, state: CellState = 'used'): BufferCell[] => Array.from({ length: n }, () => ({ value, state }));
const panel = (name: string, n: number, over: Partial<BufferPanel> = {}): BufferPanel => ({
  name,
  cells: cells(n),
  marks: [{ name: 'mSize', index: 0 }],
  ...over,
});
const view = (over: Partial<BufferView> = {}): BufferView => ({
  layout: 'grid',
  panels: [panel('mData', 8)],
  facts: [{ label: 'mSize', value: 3 }, { label: 'mCap', value: 8 }],
  held: null,
  op: 'push 1',
  ...over,
});
const num = (el: Element, a: string) => Number(el.getAttribute(a));
/** A text's base size (its role's --viz-font), 0 for a text without one. */
const font = (el: Element) => baseFont(el);

/** Every shape and text of the drawing lies inside the viewBox, and text is big enough. */
function expectInsideViewBox(container: HTMLElement) {
  const svg = container.querySelector('svg') as SVGSVGElement;
  const [, , W, H] = (svg.getAttribute('viewBox') as string).split(' ').map(Number);
  for (const c of Array.from(svg.querySelectorAll('circle'))) {
    expect(num(c, 'cx') - num(c, 'r')).toBeGreaterThanOrEqual(0);
    expect(num(c, 'cx') + num(c, 'r')).toBeLessThanOrEqual(W);
    expect(num(c, 'cy') - num(c, 'r')).toBeGreaterThanOrEqual(0);
    expect(num(c, 'cy') + num(c, 'r')).toBeLessThanOrEqual(H);
  }
  for (const r of Array.from(svg.querySelectorAll('rect'))) {
    expect(num(r, 'x')).toBeGreaterThanOrEqual(0);
    expect(num(r, 'y')).toBeGreaterThanOrEqual(0);
    expect(num(r, 'x') + num(r, 'width')).toBeLessThanOrEqual(W);
    expect(num(r, 'y') + num(r, 'height')).toBeLessThanOrEqual(H);
  }
  for (const t of Array.from(svg.querySelectorAll('text'))) {
    const size = font(t) || 14;
    const half = (0.6 * size * (t.textContent ?? '').length) / 2;
    const anchor = t.getAttribute('text-anchor');
    const x = num(t, 'x');
    const [left, right] = anchor === 'middle' ? [x - half, x + half] : anchor === 'end' ? [x - 2 * half, x] : [x, x + 2 * half];
    // a text with no text-anchor and no own font-size (the facts line) only has to start inside
    if (t.getAttribute('data-testid') !== 'buffer-facts') {
      expect(left).toBeGreaterThanOrEqual(0);
      expect(right).toBeLessThanOrEqual(W);
    }
    expect(num(t, 'y')).toBeGreaterThan(0);
    expect(num(t, 'y')).toBeLessThan(H);
    if (font(t)) expect(font(t)).toBeGreaterThanOrEqual(11);
  }
  return { W, H };
}

describe('BufferRenderer', () => {
  it('draws one cell per slot of the capacity with its state and index', () => {
    render(
      <BufferRenderer
        view={view({
          panels: [panel('mData', 4, { cells: [{ value: 7, state: 'used' }, { value: 3, state: 'read' }, { value: 5, state: 'write' }, { value: null, state: 'spare' }] })],
        })}
      />,
    );
    const all = screen.getAllByTestId('buffer-cell');
    expect(all.map((c) => c.getAttribute('data-state'))).toEqual(['used', 'read', 'write', 'spare']);
    expect(all.map((c) => c.getAttribute('data-index'))).toEqual(['0', '1', '2', '3']);
    expect(all[0].textContent).toContain('7');
    expect(all[3].textContent).toBe('3'); // an empty spare cell shows only its index
  });

  it('wraps a grid every 8 cells and keeps a short array on the same left edge', () => {
    const { container } = render(<BufferRenderer view={view({ panels: [panel('mData', 12)] })} />);
    const rects = Array.from(container.querySelectorAll('[data-testid="buffer-cell"] rect'));
    expect(rects).toHaveLength(12);
    expect(num(rects[8], 'x')).toBe(num(rects[0], 'x'));
    expect(num(rects[8], 'y')).toBeGreaterThan(num(rects[0], 'y'));
    const { container: small } = render(<BufferRenderer view={view({ panels: [panel('mData', 2)] })} />);
    expect(small.querySelector('svg')?.getAttribute('viewBox')).toBe(
      (container.querySelector('svg') as SVGSVGElement).getAttribute('viewBox')?.replace(/ [\d.]+$/, '') + ' ' + (small.querySelector('svg')?.getAttribute('viewBox') as string).split(' ')[3],
    );
  });

  it('shows marks next to their cell, the counters, and the held copy', () => {
    render(
      <BufferRenderer
        view={view({
          panels: [panel('mData', 8, { marks: [{ name: 'pos', index: 2 }, { name: 'i', index: 2 }] })],
          held: { label: 'value', value: 9 },
        })}
      />,
    );
    expect(screen.getAllByTestId('buffer-mark').map((m) => [m.getAttribute('data-name'), (m.closest('[data-testid="buffer-cell"]') as Element).getAttribute('data-index')])).toEqual([
      ['pos', '2'],
      ['i', '2'],
    ]);
    expect(screen.getByTestId('buffer-facts').textContent).toBe('mSize = 3mCap = 8');
    expect(screen.getByTestId('buffer-held').getAttribute('data-state')).toBe('held');
    expect(screen.getByTestId('buffer-held-value').textContent).toBe('9');
  });

  it('draws an empty held box as dashed, and no box when the code holds nothing', () => {
    const { rerender } = render(<BufferRenderer view={view({ held: { label: 'value', value: null } })} />);
    expect(screen.getByTestId('buffer-held').getAttribute('data-state')).toBe('empty');
    rerender(<BufferRenderer view={view()} />);
    expect(screen.queryByTestId('buffer-held')).toBeNull();
  });

  it('keeps the largest grid (an old 8-slot array and a new 16-slot one, with marks, held and counters) inside its box', () => {
    const { container } = render(
      <BufferRenderer
        view={view({
          panels: [
            panel('mData', 8, { note: 'delete[]-ed', cells: cells(8, -999, 'spare') }),
            panel('arr', 16, { cells: cells(16, -999) }),
          ],
          held: { label: 'value', value: -999 },
          facts: [{ label: 'mSize', value: 16 }, { label: 'mCap', value: 16 }],
        })}
      />,
    );
    expectInsideViewBox(container);
    expect(screen.getAllByTestId('buffer-panel')).toHaveLength(2);
  });

  it('fits a four-digit value like -999 in every cell', () => {
    const { container } = render(<BufferRenderer view={view({ panels: [panel('mData', 16, { cells: cells(16, -999) })] })} />);
    for (const cell of Array.from(container.querySelectorAll('[data-testid="buffer-cell"]'))) {
      const rect = cell.querySelector('rect') as Element;
      const text = cell.querySelector('text') as Element;
      expect(GLYPH_WIDTH * font(text) * (text.textContent ?? '').length).toBeLessThanOrEqual(num(rect, 'width'));
    }
  });

  it('fits -999 in every ring slot', () => {
    const { container } = render(<BufferRenderer view={view({ layout: 'ring', panels: [panel('mData', 16, { cells: cells(16, -999) })] })} />);
    for (const cell of Array.from(container.querySelectorAll('[data-testid="buffer-cell"]'))) {
      const circle = cell.querySelector('circle') as Element;
      const text = cell.querySelector('text') as Element;
      expect(GLYPH_WIDTH * font(text) * (text.textContent ?? '').length).toBeLessThanOrEqual(2 * num(circle, 'r'));
    }
  });

  it('puts ring slots on a circle, slot 0 at the top, going clockwise', () => {
    const { container } = render(<BufferRenderer view={view({ layout: 'ring', panels: [panel('mData', 4)] })} />);
    const circles = Array.from(container.querySelectorAll('[data-testid="buffer-cell"] circle'));
    expect(circles).toHaveLength(4);
    const [c0, c1, c2, c3] = circles.map((c) => [num(c, 'cx'), num(c, 'cy')]);
    expect(c0[0]).toBeCloseTo(c2[0]);
    expect(c0[1]).toBeLessThan(c2[1]); // 0 above 2
    expect(c1[0]).toBeGreaterThan(c3[0]); // 1 to the right of 3
  });

  it('keeps two rings (an old 8-slot one beside a new 16-slot one, marks stacked) inside the box', () => {
    const marks = [{ name: 'front', index: 3 }, { name: 'back', index: 3 }, { name: 'i', index: 15 }, { name: 'i', index: 0 }];
    const { container } = render(
      <BufferRenderer
        view={view({
          layout: 'ring',
          panels: [panel('mData', 8, { cells: cells(8, -999), marks }), panel('arr', 16, { cells: cells(16, -999), marks })],
          facts: [{ label: 'mFront', value: 12 }, { label: 'mSize', value: 16 }, { label: 'mCap', value: 16 }],
        })}
      />,
    );
    expectInsideViewBox(container);
  });

  it('keeps its smallest text at 11px or more at the smallest fit, and says how big the drawing is', () => {
    const wide = view({
      layout: 'ring',
      panels: [panel('mData', 8), panel('arr', 16)],
    });
    for (const v of [view({ panels: [panel('mData', 16)] }), wide]) {
      const { container, unmount } = render(<BufferRenderer view={v} />);
      const svg = container.querySelector('svg') as SVGSVGElement;
      // FitSvg never goes below the scale that keeps its smallest font at 11px.
      const minScale = 11 / SMALLEST_FONT;
      expect(Number(svg.getAttribute('data-fit-scale'))).toBeGreaterThanOrEqual(minScale);
      for (const t of Array.from(svg.querySelectorAll('text'))) {
        const size = font(t) || 14;
        expect(size * minScale).toBeGreaterThanOrEqual(10.99);
      }
      expect(svg.getAttribute('aria-label')).toContain('mData');
      unmount();
    }
  });
});

describe('BufferRenderer motion keys', () => {
  it('keys slots by position and values by value, so a shifted value slides and equal ones stay apart', () => {
    const data = [10, 20, 20, null].map((value, i) => ({ value, state: (i < 3 ? 'used' : 'spare') as CellState }));
    const { container } = render(<BufferRenderer view={view({ panels: [panel('mData', 4, { cells: data, marks: [{ name: 'pos', index: 1 }] })] })} />);
    const keys = Array.from(container.querySelectorAll('[data-motion-key]')).map((e) => e.getAttribute('data-motion-key'));
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toEqual(expect.arrayContaining(['slot-mData-0', 'slot-mData-3', 'val-mData-10#0', 'val-mData-20#0', 'val-mData-20#1', 'mark-mData-pos']));
    expect(keys.some((k) => k?.startsWith('val-mData-null'))).toBe(false);
    for (const el of Array.from(container.querySelectorAll('[data-motion-key]'))) expect(el.querySelector('[data-motion-key]')).toBeNull();
  });

  it('scales from the whole trace when the view carries its largest size, and never above it', () => {
    const { container } = render(<BufferRenderer view={view({ size: { width: 800, height: 600 } })} />);
    expect(container.querySelector('svg')?.getAttribute('data-fit-scale')).toBe('1');
  });

  it('lays two grid panels side by side wider and shorter than stacked, and picks the larger scale', () => {
    const two = view({ panels: [panel('mData', 8), panel('arr', 16)] });
    const stacked = bufferLayoutSize(two);
    const side = bufferLayoutSize(two, true);
    expect(side.width).toBeGreaterThan(stacked.width);
    expect(side.height).toBeLessThan(stacked.height);
    // A wide, short canvas is unmeasured here, so the stacked drawing is used; the side size is only a candidate.
    const { container } = render(<BufferRenderer view={{ ...two, size: { ...stacked, side } }} />);
    expect(container.querySelector('svg')?.getAttribute('viewBox')).toBe(`0 0 ${stacked.width} ${stacked.height}`);
  });
});
