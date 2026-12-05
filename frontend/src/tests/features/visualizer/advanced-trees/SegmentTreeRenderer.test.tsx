import { render, screen } from '@testing-library/react';
import { CanvasSizeContext, type CanvasSize } from '../../../../features/visualizer/motion';
import SegmentTreeRenderer, { INFO_SIDE_W, LABEL_FONT, type SegState, type SegView } from '../../../../features/visualizer/renderers/advanced-trees/SegmentTreeRenderer';
import { baseFont } from '../textBase';
import { segShape } from '../../../../features/visualizer/renderers/advanced-trees/segmentShape';

const view = (n: number, over: Partial<SegView> = {}, state: (v: number) => SegState = () => 'idle', value = (v: number) => v * 7): SegView => ({
  n,
  nodes: segShape(n).map((nd) => ({ ...nd, value: value(nd.v), lazy: over.showLazy ? 0 : null, state: state(nd.v) })),
  showLazy: false,
  active: null,
  range: null,
  pushed: null,
  actual: null,
  label: 'test',
  result: null,
  ...over,
});

describe('segment tree shape', () => {
  it('has 2n - 1 nodes, children 2v and 2v + 1, and the ranges of the lesson tree for n = 8', () => {
    const shape = segShape(8);
    expect(shape).toHaveLength(15);
    const by = Object.fromEntries(shape.map((nd) => [nd.v, [nd.l, nd.r]]));
    expect(by[1]).toEqual([1, 8]);
    expect(by[5]).toEqual([3, 4]);
    expect(by[10]).toEqual([3, 3]);
    expect(by[15]).toEqual([8, 8]);
    for (let n = 1; n <= 16; n++) {
      expect(segShape(n)).toHaveLength(2 * n - 1);
      expect(Math.max(...segShape(n).map((nd) => nd.v))).toBeLessThan(4 * n);
    }
  });
});

describe('SegmentTreeRenderer', () => {
  it('draws one node per tree node with its range, value and state', () => {
    render(<SegmentTreeRenderer view={view(8, { active: 9, range: [2, 6] }, (v) => (v === 9 ? 'cover' : v === 8 ? 'prune' : v === 4 ? 'partial' : 'idle'))} />);
    const nodes = screen.getAllByTestId('seg-node');
    expect(nodes).toHaveLength(15);
    const node = (v: number) => nodes.find((g) => g.getAttribute('data-v') === String(v)) as Element;
    expect(node(9).getAttribute('data-state')).toBe('cover');
    expect(node(9).getAttribute('data-active')).toBe('true');
    expect(node(8).getAttribute('data-state')).toBe('prune');
    expect(node(4).getAttribute('data-state')).toBe('partial');
    expect(node(1).getAttribute('data-active')).toBe('false');
    expect(node(1).textContent).toContain('[1,8]');
    expect(node(9).textContent).toContain('[2]');
    expect(node(9).textContent).toContain(String(9 * 7));
  });

  it('draws edges taken by the operation differently from the others', () => {
    const { container } = render(<SegmentTreeRenderer view={view(4, {}, (v) => (v === 2 || v === 4 ? 'partial' : 'idle'))} />);
    const taken = Array.from(container.querySelectorAll('line[data-taken="true"]'));
    expect(taken).toHaveLength(2);
  });

  it('shows an unbuilt node as blank, with no value', () => {
    render(<SegmentTreeRenderer view={view(4, {}, (v) => (v === 1 ? 'idle' : 'blank'), (v) => (v === 1 ? 5 : (null as unknown as number)))} />);
    const nodes = screen.getAllByTestId('seg-node');
    expect(nodes[1].getAttribute('data-state')).toBe('blank');
  });

  it('shows the lazy tag on every node, and push-down arrows with the amount', () => {
    render(<SegmentTreeRenderer view={view(8, { showLazy: true, pushed: { from: 2, to: [4, 5], amount: 5 } })} />);
    expect(screen.getAllByTestId('seg-lazy')).toHaveLength(15);
    expect(screen.getAllByTestId('seg-lazy')[0].textContent).toBe('lz 0');
    const arrows = screen.getAllByTestId('seg-push');
    expect(arrows).toHaveLength(2);
    expect(arrows[0].textContent).toBe('+5');
  });

  it('shows the real array under the leaves and brackets the operation range', () => {
    render(<SegmentTreeRenderer view={view(8, { actual: [3, 1, 4, 1, 5, 9, 2, 6], range: [3, 5] })} />);
    expect(screen.getAllByTestId('seg-actual')).toHaveLength(8);
    expect(screen.getByTestId('seg-range').textContent).toBe('[3, 5]');
    const marks = screen.getAllByTestId('seg-index').map((g) => g.getAttribute('data-in-range'));
    expect(marks).toEqual(['false', 'false', 'true', 'true', 'true', 'false', 'false', 'false']);
  });

  const largest = (): SegView =>
    view(
      16,
      { showLazy: true, active: 1, range: [1, 16], actual: Array<number>(16).fill(-1087), pushed: { from: 1, to: [2, 3], amount: -1087 }, result: -1584, label: '1 1 16 -99' },
      () => 'cover',
      () => -1587,
    );

  it('keeps the largest tree (n = 16, lazy tags, real array, push) inside the viewBox, with no overlap', () => {
    const { container } = render(<SegmentTreeRenderer view={largest()} />);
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
    const boxes = screen.getAllByTestId('seg-node').map((g) => ({ g, rect: Array.from(g.querySelectorAll('rect')).pop() as Element }));
    for (const p of boxes) {
      for (const q of boxes) {
        if (p === q) continue;
        const separate =
          num(p.rect, 'x') + num(p.rect, 'width') <= num(q.rect, 'x') ||
          num(q.rect, 'x') + num(q.rect, 'width') <= num(p.rect, 'x') ||
          num(p.rect, 'y') + num(p.rect, 'height') <= num(q.rect, 'y') ||
          num(q.rect, 'y') + num(q.rect, 'height') <= num(p.rect, 'y');
        expect(separate).toBe(true);
      }
    }
    // Text never draws wider than its box: values that do not fit are squeezed to it.
    for (const { g, rect } of boxes) {
      for (const tx of Array.from(g.querySelectorAll('text'))) {
        const len = tx.getAttribute('textLength');
        const width = len ? Number(len) : 0.6 * baseFont(tx) * (tx.textContent ?? '').length;
        expect(width).toBeLessThanOrEqual(num(rect, 'width'));
      }
    }
    expect(boxes).toHaveLength(31);
  });

  it('sizes the drawing to the canvas: values up to 26px, labels from 11px, and only a drawing at its floor scrolls', () => {
    const canvases: CanvasSize[] = [
      { width: 556, height: 500, phone: false, scale: 1.07 },
      { width: 1004, height: 400, phone: false, scale: 1.1 },
      { width: 320, height: 0, phone: true, scale: 1 },
    ];
    for (const canvas of canvases) {
      for (const v of [view(1), view(8), largest()]) {
        const { container, unmount } = render(
          <CanvasSizeContext value={canvas}>
            <SegmentTreeRenderer view={v} />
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
        // Above its floor the drawing fits the canvas width (phones: the width only), beside the info block when it is there.
        const side = (container.firstChild as HTMLElement).getAttribute('data-layout') === 'side';
        if (scale > 11 / LABEL_FONT + 0.01) expect(W * scale).toBeLessThanOrEqual(canvas.width - 16 - (side ? INFO_SIDE_W + 16 : 0));
        unmount();
      }
    }
  });

  it('numbers nodes, indexes and the bracket from 0 when zeroBased, with an info and bracket text override', () => {
    render(<SegmentTreeRenderer view={view(4, { zeroBased: true, range: [2, 3], rangeText: '[1, 3)', info: ['l = 5  r = 7'] })} />);
    const nodes = screen.getAllByTestId('seg-node');
    expect(nodes[0].textContent).toContain('[0,3]');
    expect(nodes[nodes.length - 1].textContent).toContain('[3]');
    expect(screen.getAllByTestId('seg-index').map((g) => g.textContent)).toEqual(['0', '1', '2', '3']);
    expect(screen.getByTestId('seg-range').textContent).toBe('[1, 3)');
    expect(screen.getByTestId('seg-info').textContent).toBe('l = 5  r = 7');
  });

  it('puts the info block beside the drawing on a wide, short canvas, where the tree then grows, and above it elsewhere', () => {
    const at = (canvas: CanvasSize) => {
      const { container, unmount } = render(
        <CanvasSizeContext value={canvas}>
          <SegmentTreeRenderer view={view(8, { showLazy: true, actual: [1, 2, 3, 4, 5, 6, 7, 8] })} />
        </CanvasSizeContext>,
      );
      const layout = (container.firstChild as HTMLElement).getAttribute('data-layout');
      const scale = Number(container.querySelector('svg')?.getAttribute('data-fit-scale'));
      const info = screen.getByTestId('seg-info');
      expect(Array.from(info.children).every((line) => line.getAttribute('data-viz-text') === 'label')).toBe(true);
      // The info lines never outgrow 13px (their room is fixed) nor the values.
      expect(Number(info.style.getPropertyValue('--viz-fit-text'))).toBe(Math.min(1, scale));
      unmount();
      return { layout, scale };
    };
    const wide = at({ width: 1004, height: 400, phone: false, scale: 1.1 });
    expect(wide.layout).toBe('side');
    expect(wide.scale).toBeGreaterThanOrEqual(14 / 15);
    expect(at({ width: 446, height: 540, phone: false, scale: 1.07 }).layout).toBe('stack');
    expect(at({ width: 358, height: 0, phone: true, scale: 1 }).layout).toBe('stack');
  });
});
