import { render } from '@testing-library/react';
import FenwickRenderer, { type FenwickView } from '../../../../features/visualizer/renderers/advanced-trees/FenwickRenderer';
import SegmentTreeRenderer, { type SegView } from '../../../../features/visualizer/renderers/advanced-trees/SegmentTreeRenderer';
import { segShape } from '../../../../features/visualizer/renderers/advanced-trees/segmentShape';
import { scrollRootToElement } from '../../../../features/visualizer/renderers/advanced-trees/useScrollActiveIntoView';

const rect = (left: number, right: number) => ({ left, right, top: 0, bottom: 10, width: right - left, height: 10, x: left, y: 0, toJSON: () => ({}) }) as DOMRect;

function fakeRoot(root: HTMLElement, scrollWidth: number, clientWidth: number, scrollLeft = 0) {
  Object.defineProperty(root, 'scrollWidth', { configurable: true, value: scrollWidth });
  Object.defineProperty(root, 'clientWidth', { configurable: true, value: clientWidth });
  root.scrollLeft = scrollLeft;
  root.getBoundingClientRect = () => rect(0, clientWidth);
}

describe('scrollRootToElement', () => {
  const setup = (left: number, right: number, scrollLeft = 0) => {
    const root = document.createElement('div');
    const el = document.createElement('div');
    fakeRoot(root, 900, 400, scrollLeft);
    el.getBoundingClientRect = () => rect(left, right);
    const scrollTo = jest.fn();
    root.scrollTo = scrollTo as unknown as typeof root.scrollTo;
    return { root, el, scrollTo };
  };

  it('centres an element that is off-screen to the right, scrolling only the root', () => {
    const windowScroll = jest.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    const { root, el, scrollTo } = setup(600, 640);
    scrollRootToElement(root, el);
    expect(scrollTo).toHaveBeenCalledWith({ left: 420, behavior: 'smooth' });
    expect(windowScroll).not.toHaveBeenCalled();
  });

  it('scrolls back left to an element left of the visible part, clamped to 0', () => {
    const { root, el, scrollTo } = setup(-300, -260, 120);
    scrollRootToElement(root, el);
    expect(scrollTo).toHaveBeenCalledWith({ left: 0, behavior: 'smooth' });
  });

  it('does nothing when the element is already in view', () => {
    const { root, el, scrollTo } = setup(100, 150);
    scrollRootToElement(root, el);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('jumps instead of animating when the user prefers reduced motion', () => {
    const original = window.matchMedia;
    window.matchMedia = ((q: string) => ({ matches: q.includes('reduce'), media: q })) as unknown as typeof window.matchMedia;
    const { root, el, scrollTo } = setup(600, 640);
    scrollRootToElement(root, el);
    expect(scrollTo).toHaveBeenCalledWith({ left: 420, behavior: 'auto' });
    window.matchMedia = original;
  });
});

describe('renderers keep the active element in view', () => {
  const seg = (active: number): SegView => ({
    n: 16,
    nodes: segShape(16).map((nd) => ({ ...nd, value: 1, lazy: null, state: 'idle' })),
    showLazy: false,
    active,
    range: null,
    pushed: null,
    actual: null,
    label: 'x',
    result: null,
  });
  const fen = (cur: number): FenwickView => ({
    n: 16, a: Array<number>(16).fill(1), t: Array<number>(16).fill(1), cur, visited: [], lowbit: 1, next: cur + 1, dir: 'up', target: null, sum: null, label: 'x',
  });

  it.each([
    ['segment tree', (rerender: boolean) => (rerender ? seg(31) : seg(16)), SegmentTreeRenderer as never, 'g[data-active="true"]'],
    ['fenwick', (rerender: boolean) => (rerender ? fen(16) : fen(1)), FenwickRenderer as never, 'g[data-state="current"]'],
  ])('%s: scrolls its own container to the active element after a step change', (_name, makeView, Renderer: React.ComponentType<{ view: never }>, selector) => {
    const windowScroll = jest.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    const spy = jest.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      if (this.matches('div')) return rect(0, 400);
      if (this.matches(selector)) return rect(700, 740);
      return rect(0, 10);
    });
    const scrollTo = jest.fn();
    (HTMLElement.prototype as unknown as { scrollTo: unknown }).scrollTo = scrollTo;
    Object.defineProperty(HTMLElement.prototype, 'scrollWidth', { configurable: true, value: 1000 });
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, value: 400 });
    const { rerender } = render(<Renderer view={makeView(false) as never} />);
    rerender(<Renderer view={makeView(true) as never} />);
    expect(scrollTo).toHaveBeenCalled();
    expect(scrollTo.mock.calls[scrollTo.mock.calls.length - 1][0].left).toBe(520);
    expect(windowScroll).not.toHaveBeenCalled();
    spy.mockRestore();
    delete (HTMLElement.prototype as unknown as { scrollTo?: unknown }).scrollTo;
    delete (HTMLElement.prototype as unknown as { scrollWidth?: unknown }).scrollWidth;
    delete (HTMLElement.prototype as unknown as { clientWidth?: unknown }).clientWidth;
  });
});
