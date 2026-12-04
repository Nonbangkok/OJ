import { render, screen } from '@testing-library/react';
import { CanvasSizeContext } from '../../../../features/visualizer/motion';
import AnswerSearchRenderer, { type AnswerSearchView } from '../../../../features/visualizer/renderers/foundations/AnswerSearchRenderer';
import IntervalsRenderer from '../../../../features/visualizer/renderers/foundations/IntervalsRenderer';
import MergeRenderer from '../../../../features/visualizer/renderers/foundations/MergeRenderer';
import binarySearchAnswer from '../../../../features/visualizer/algorithms/foundations/binarySearchAnswer';
import distinct from '../../../../features/visualizer/algorithms/foundations/slidingWindowDistinct';
import sortClash from '../../../../features/visualizer/algorithms/foundations/sortClash';
import merge from '../../../../features/visualizer/algorithms/foundations/twoPointersMerge';

const keysOf = (root: Element, within = '[data-motion-key]') => Array.from(root.querySelectorAll(within)).map((e) => e.getAttribute('data-motion-key'));

const canvas = (width: number, height: number, children: React.ReactNode) => (
  <CanvasSizeContext.Provider value={{ width, height, scale: 1, phone: false }}>{children}</CanvasSizeContext.Provider>
);

describe('foundations: motion keys and fit', () => {
  it('keys the interval bars and labels by meeting id, so a sort moves them', () => {
    const steps = sortClash.trace({ meetings: [{ s: 30, e: 40 }, { s: 5, e: 12 }, { s: 20, e: 25 }] });
    const before = render(<sortClash.Renderer view={steps[0].view} />);
    const unsorted = keysOf(before.container).filter((k) => k?.startsWith('bar-')).sort();
    before.unmount();
    const after = render(<sortClash.Renderer view={steps[steps.length - 1].view} />);
    const sorted = keysOf(after.container).filter((k) => k?.startsWith('bar-')).sort();
    expect(sorted).toEqual(unsorted);
    expect(unsorted).toEqual(['bar-1', 'bar-2', 'bar-3']);
    expect(new Set(keysOf(after.container)).size).toBe(keysOf(after.container).length);
  });

  it('sizes the interval drawing from the canvas and leaves it unscaled outside a Viewer', () => {
    const view = sortClash.trace({ meetings: [{ s: 30, e: 40 }, { s: 5, e: 12 }] })[0].view;
    const plain = render(<IntervalsRenderer view={view} />);
    expect(plain.container.querySelector('svg')?.getAttribute('data-fit-scale')).toBe('1');
    plain.unmount();
    const fitted = render(canvas(900, 600, <IntervalsRenderer view={view} />));
    expect(Number(fitted.container.querySelector('svg')?.getAttribute('data-fit-scale'))).toBeGreaterThan(1);
  });

  it('keys the answer line: zones, ticks, labels, the mid marker and each probe', () => {
    const view: AnswerSearchView = { max: 20, lo: 4, hi: 12, mid: 8, history: [{ value: 4, ok: false }, { value: 12, ok: true }], check: null, answer: null, machines: 3 };
    const { container } = render(<AnswerSearchRenderer view={view} />);
    expect(keysOf(container)).toEqual(['zone-false', 'zone-true', 'zone-unknown', 'tick-lo', 'tick-hi', 'mid-marker', 'label-lo', 'label-hi', 'probe-0', 'probe-1']);
  });

  it('reserves the check table before it exists, so the answer line keeps its size when the check starts', () => {
    const steps = binarySearchAnswer.trace({ t: [2, 3, 7], m: 10 });
    const withCheck = steps.find((s) => s.view.check !== null) as (typeof steps)[number];
    const without = steps.find((s) => s.view.check === null) as (typeof steps)[number];
    const scaleOf = (view: AnswerSearchView) => render(canvas(900, 560, <AnswerSearchRenderer view={view} />)).container.querySelector('svg')?.getAttribute('data-fit-scale');
    expect(scaleOf(without.view)).toBe(scaleOf(withCheck.view));
  });

  it('keeps the check table in place (hidden, unkeyed, unannounced) between checks, at the size of a real one', () => {
    const steps = binarySearchAnswer.trace({ t: [2, 3, 7], m: 10 });
    const without = steps.find((s) => s.view.check === null) as (typeof steps)[number];
    const withCheck = steps.find((s) => s.view.check !== null) as (typeof steps)[number];
    const hidden = render(canvas(900, 560, <AnswerSearchRenderer view={without.view} />)).container;
    const table = hidden.querySelector('table') as HTMLTableElement;
    expect(table.style.visibility).toBe('hidden');
    expect(table.getAttribute('aria-hidden')).toBe('true');
    expect(table.querySelector('[data-motion-key]')).toBeNull();
    expect(table.querySelectorAll('tbody tr')).toHaveLength(3);
    const shown = render(canvas(900, 560, <AnswerSearchRenderer view={withCheck.view} />)).container.querySelector('table') as HTMLTableElement;
    expect(shown.style.visibility).toBe('');
    // As wide as the line above it, whatever T is.
    expect(shown.style.width).toBe(table.style.width);
  });

  it('keys the cnt cells of the distinct strip by rank and the window row by its own scope', () => {
    const steps = distinct.trace({ a: [1, 2, 1, 3], k: 2 });
    const add = steps.find((s) => s.narration.includes('add(')) as (typeof steps)[number];
    const { container } = render(<distinct.Renderer view={add.view} />);
    const cnt = Array.from(container.querySelectorAll('[data-testid="count-cell"]'));
    expect(cnt.map((c) => c.getAttribute('data-motion-key'))).toEqual(cnt.map((_, r) => `cnt-${r}`));
    expect(container.querySelector('[data-motion-scope]')).not.toBeNull();
  });

  it('gives the three merge rows one scale, set on the drawing', () => {
    const view = merge.trace({ A: [1, 4, 8], B: [2, 3, 9] })[3].view;
    const { container } = render(canvas(700, 500, <MergeRenderer view={view} />));
    const group = container.querySelector('[role="group"]') as HTMLElement;
    const fit = Number(group.style.getPropertyValue('--merge-fit'));
    expect(fit).toBeGreaterThan(1);
    expect(Number(group.style.getPropertyValue('--merge-text'))).toBe(Math.max(1, fit));
    expect(screen.getAllByTestId(/merge-row-/)).toHaveLength(3);
  });
});

describe('merge rows scale through PointerRowRenderer', () => {
  it('passes the shared scale to every row: each row root carries --viz-fit equal to the merge scale', () => {
    const view = merge.trace({ A: [1, 4, 8], B: [2, 3, 9] })[3].view;
    const { container } = render(canvas(700, 500, <MergeRenderer view={view} />));
    const fit = Number((container.querySelector('[role="group"]') as HTMLElement).style.getPropertyValue('--merge-fit'));
    expect(fit).toBeGreaterThan(1);
    const rows = Array.from(container.querySelectorAll('[data-testid^="merge-row-"] [role="img"]')) as HTMLElement[];
    expect(rows).toHaveLength(3);
    for (const row of rows) expect(Number(row.style.getPropertyValue('--viz-fit'))).toBe(fit);
  });
});
