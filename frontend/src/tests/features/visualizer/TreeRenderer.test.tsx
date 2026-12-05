import { render, screen } from '@testing-library/react';
import { VISUALIZER } from '../../../config/constants';
import { baseFont } from './textBase';
import { CanvasSizeContext, type CanvasSize } from '../../../features/visualizer/motion';
import TreeRenderer from '../../../features/visualizer/renderers/TreeRenderer';
import type { HeapView } from '../../../features/visualizer/algorithms/binaryHeap';

const view = (over: Partial<HeapView> = {}): HeapView => ({
  slots: [9, null, 8, 3, 4, 1],
  size: 6,
  gap: 1,
  tmp: 7,
  compare: [2, 1],
  op: 'push 7',
  ...over,
});

describe('TreeRenderer', () => {
  it('draws the gap as the same dashed slot in the tree and in the array', () => {
    render(<TreeRenderer view={view()} />);
    const nodes = screen.getAllByTestId('heap-node');
    const cells = screen.getAllByTestId('heap-cell');
    expect(nodes).toHaveLength(6);
    expect(cells).toHaveLength(6);
    expect(nodes[1].getAttribute('class') as string).toMatch(/gap/);
    expect(cells[1].getAttribute('class') as string).toMatch(/gap/);
    expect(nodes[1].getAttribute('data-state')).toBe('gap');
    expect(cells[1].getAttribute('data-state')).toBe('gap');
    expect(nodes[1].textContent).toBe('');
    expect(cells[1].textContent).toContain('');
    expect(nodes[0].getAttribute('class') as string).not.toMatch(/gap/);
    expect(cells[0].getAttribute('class') as string).not.toMatch(/gap/);
  });

  it('shows tmp in a box beside the tree', () => {
    render(<TreeRenderer view={view()} />);
    expect(screen.getByTestId('heap-tmp-value').textContent).toBe('7');
    expect(screen.getByTestId('heap-tmp').getAttribute('data-state')).toBe('held');
  });

  it('shows an empty tmp box when nothing is held, and marks tmp as compared when the gap is compared', () => {
    const { rerender } = render(<TreeRenderer view={view({ tmp: null, gap: null, slots: [9, 7, 8, 3, 4, 1], compare: null })} />);
    expect(screen.getByTestId('heap-tmp').getAttribute('data-state')).toBe('empty');
    expect(screen.getByTestId('heap-tmp-value').textContent).toBe('');
    rerender(<TreeRenderer view={view()} />);
    expect(screen.getByTestId('heap-tmp').getAttribute('data-state')).toBe('held');
    // compare [2, 1]: slot 1 is the gap, so the comparison involves tmp
    expect(screen.getByTestId('heap-tmp').getAttribute('data-compare')).toBe('true');
    expect(screen.getAllByTestId('heap-node')[2].getAttribute('data-state')).toBe('compare');
  });

  it('omits slots past the heap size from the tree but keeps them as empty array cells', () => {
    render(<TreeRenderer view={view({ slots: [9, 7, 8, null, null, null], size: 3, gap: null, tmp: null, compare: null })} />);
    expect(screen.getAllByTestId('heap-node')).toHaveLength(3);
    const cells = screen.getAllByTestId('heap-cell');
    expect(cells).toHaveLength(6);
    expect(cells[4].getAttribute('data-state')).toBe('unused');
  });

  it('keeps a 31-node tree, its array row and tmp inside the viewBox with readable values', () => {
    const slots = Array.from({ length: 31 }, (_, i) => -999 + i);
    const { container } = render(<TreeRenderer view={view({ slots, size: 31, gap: 30, tmp: -999, compare: [14, 30] })} />);
    const svg = container.querySelector('svg') as SVGSVGElement;
    const [, , W, H] = (svg.getAttribute('viewBox') as string).split(' ').map(Number);
    expect(screen.getAllByTestId('heap-node')).toHaveLength(31);
    expect(screen.getAllByTestId('heap-cell')).toHaveLength(31);
    const n = (el: Element, a: string) => Number(el.getAttribute(a));
    for (const c of Array.from(svg.querySelectorAll('circle'))) {
      expect(n(c, 'cx') - n(c, 'r')).toBeGreaterThanOrEqual(0);
      expect(n(c, 'cx') + n(c, 'r')).toBeLessThanOrEqual(W);
      expect(n(c, 'cy') - n(c, 'r')).toBeGreaterThanOrEqual(0);
      expect(n(c, 'cy') + n(c, 'r')).toBeLessThanOrEqual(H);
    }
    for (const r of Array.from(svg.querySelectorAll('rect'))) {
      expect(n(r, 'x')).toBeGreaterThanOrEqual(0);
      expect(n(r, 'y')).toBeGreaterThanOrEqual(0);
      expect(n(r, 'x') + n(r, 'width')).toBeLessThanOrEqual(W);
      expect(n(r, 'y') + n(r, 'height')).toBeLessThanOrEqual(H);
    }
    for (const t of Array.from(svg.querySelectorAll('text'))) {
      expect(n(t, 'x')).toBeGreaterThan(0);
      expect(n(t, 'x')).toBeLessThan(W);
      expect(n(t, 'y')).toBeGreaterThan(0);
      expect(n(t, 'y')).toBeLessThan(H);
      expect(baseFont(t)).toBeGreaterThanOrEqual(10);
    }
    // 31 slots must not overlap horizontally in the array row
    const cells = screen.getAllByTestId('heap-cell').map((el) => el.querySelector('rect') as Element);
    for (let i = 1; i < cells.length; i++) {
      expect(n(cells[i], 'x')).toBeGreaterThanOrEqual(n(cells[i - 1], 'x') + n(cells[i - 1], 'width'));
    }
    // tmp box sits clear of the root node
    const tmp = (screen.getByTestId('heap-tmp').querySelector('rect') as Element);
    const root = screen.getAllByTestId('heap-node')[0].querySelector('circle') as Element;
    expect(n(tmp, 'x') + n(tmp, 'width')).toBeLessThan(n(root, 'cx') - n(root, 'r'));
  });

  it('sizes the drawing to the canvas so its text stays between 11px and 28px, on a desktop and a phone canvas', () => {
    // Desktop canvas ~556 x 500, phone ~320 wide; below the readable minimum the drawing scrolls instead of shrinking.
    const canvases: CanvasSize[] = [
      { width: 556, height: 500, phone: false, scale: 1.07 },
      { width: 1004, height: 400, phone: false, scale: 1.1 },
      { width: 320, height: 0, phone: true, scale: 1 },
    ];
    for (const canvas of canvases) {
      for (let n = 1; n <= 31; n++) {
        const slots = Array.from({ length: n }, (_, i) => 10 + i);
        const { container, unmount } = render(
          <CanvasSizeContext value={canvas}>
            <TreeRenderer view={view({ slots, size: n, gap: null, tmp: 7, compare: null })} />
          </CanvasSizeContext>,
        );
        const svg = container.querySelector('svg') as SVGSVGElement;
        const [, , W, H] = (svg.getAttribute('viewBox') as string).split(' ').map(Number);
        const scale = Number(svg.getAttribute('data-fit-scale'));
        expect(Number(svg.getAttribute('width'))).toBe(Math.round(W * scale));
        expect(Number(svg.getAttribute('height'))).toBe(Math.round(H * scale));
        for (const t of Array.from(svg.querySelectorAll('text'))) {
          const px = baseFont(t) * scale;
          expect(px).toBeGreaterThanOrEqual(11);
          expect(px).toBeLessThanOrEqual(VISUALIZER.TEXT_MAX_PX);
        }
        // It scrolls only when it has to: up to 7 nodes fit a phone; on a desktop canvas it fits unless
        // it is already at its readable minimum (13px text at 11px).
        if (canvas.phone && n <= 7) expect(W * scale).toBeLessThanOrEqual(canvas.width - 16);
        if (!canvas.phone && scale > 11 / 13 + 0.01) {
          expect(W * scale).toBeLessThanOrEqual(canvas.width - 16);
          expect(H * scale).toBeLessThanOrEqual(canvas.height - 24);
        }
        unmount();
      }
    }
  });

  it('keys values so a sift shows them travelling, and tmp shares the node namespace', () => {
    render(<TreeRenderer view={view()} />);
    const nodes = screen.getAllByTestId('heap-node');
    // slots [9, null(gap), 8, 3, 4, 1]: the gap's node has no value key; tmp (7) is keyed like a node value.
    expect(nodes[0].querySelector('text')?.getAttribute('data-motion-key')).toBe('v-9#0');
    expect(nodes[1].querySelector('text')?.getAttribute('data-motion-key')).toBeNull();
    expect(nodes[1].querySelector('circle')?.getAttribute('data-motion-key')).toBe('slot-1');
    expect(screen.getByTestId('heap-tmp-value').getAttribute('data-motion-key')).toBe('v-7#0');
    expect(screen.getAllByTestId('heap-cell')[2].querySelector('text')?.getAttribute('data-motion-key')).toBe('cv-8#0');
  });

  it('fits 31 values of -999 inside their array cells and tree nodes', () => {
    const slots = Array<number>(31).fill(-999);
    const { container } = render(<TreeRenderer view={view({ slots, size: 31, gap: null, tmp: null, compare: null })} />);
    const num = (el: Element, a: string) => Number(el.getAttribute(a));
    const width = (t: Element) => {
      const len = t.getAttribute('textLength');
      return len ? Number(len) : 0.6 * num(t, 'font-size') * (t.textContent ?? '').length;
    };
    for (const cell of screen.getAllByTestId('heap-cell')) {
      const rect = cell.querySelector('rect') as Element;
      const text = cell.querySelector('text') as Element;
      expect(text.textContent).toBe('-999');
      expect(width(text)).toBeLessThanOrEqual(num(rect, 'width'));
    }
    for (const node of screen.getAllByTestId('heap-node')) {
      const circle = node.querySelector('circle') as Element;
      expect(width(node.querySelector('text') as Element)).toBeLessThanOrEqual(2 * num(circle, 'r'));
    }
    expect(container.querySelectorAll('svg').length).toBe(1);
  });
});
