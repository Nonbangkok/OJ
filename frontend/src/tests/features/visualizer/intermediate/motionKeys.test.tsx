import { render } from '@testing-library/react';
import { CanvasSizeContext } from '../../../../features/visualizer/motion';
import activitySelection from '../../../../features/visualizer/algorithms/intermediate/activitySelection';
import deadlineJobs from '../../../../features/visualizer/algorithms/intermediate/deadlineJobs';
import refuelStops from '../../../../features/visualizer/algorithms/intermediate/refuelStops';
import potions from '../../../../features/visualizer/algorithms/intermediate/potions';
import fractionalKnapsack from '../../../../features/visualizer/algorithms/intermediate/fractionalKnapsack';
import mergeSort from '../../../../features/visualizer/algorithms/intermediate/mergeSort';
import primeRing from '../../../../features/visualizer/algorithms/intermediate/primeRing';
import climbStairs from '../../../../features/visualizer/algorithms/intermediate/climbStairs';
import JobsRenderer, { type JobsView } from '../../../../features/visualizer/renderers/intermediate/JobsRenderer';
import { dpCellWidth, dpStripLayout } from '../../../../features/visualizer/renderers/intermediate/DpStripRenderer';
import type { AnyAlgorithmModule } from '../../../../features/visualizer/types';

const modules: [string, AnyAlgorithmModule][] = [
  ['activitySelection', activitySelection],
  ['deadlineJobs', deadlineJobs],
  ['refuelStops', refuelStops],
  ['potions', potions],
  ['fractionalKnapsack', fractionalKnapsack],
  ['mergeSort', mergeSort],
  ['primeRing', primeRing],
  ['climbStairs', climbStairs],
];

const traceOf = (mod: AnyAlgorithmModule) => {
  const parsed = mod.parse(mod.examples[0].input, {});
  if (!parsed.ok) throw new Error('the default example must parse');
  return mod.trace(parsed.value);
};

describe('intermediate renderers: step-motion keys', () => {
  it.each(modules)('%s: at every step of the default example the keys are unique, never nested, and not on transformed SVG', (_name, mod) => {
    const Renderer = mod.Renderer;
    let anyKeyed = 0;
    for (const step of traceOf(mod)) {
      const { container, unmount } = render(<Renderer view={step.view} />);
      const keyed = [...container.querySelectorAll('[data-motion-key]')];
      anyKeyed += keyed.length;
      const keys = keyed.map((el) => el.getAttribute('data-motion-key'));
      // Keys are unique within the drawing (no scope is used, so a repeat would collide in the layer).
      expect(keys.filter((k, i) => keys.indexOf(k) !== i)).toEqual([]);
      for (const el of keyed) {
        expect(el.querySelector('[data-motion-key]')).toBeNull();
        expect(el.hasAttribute('transform')).toBe(false);
        expect(el.closest('g[transform]')).toBeNull();
      }
      unmount();
    }
    expect(anyKeyed).toBeGreaterThan(0);
  });

  it('a keyed element keeps its key when it moves: rows are keyed by label, not by row', () => {
    const steps = traceOf(deadlineJobs);
    const keysOf = (view: JobsView) => {
      const { container, unmount } = render(<JobsRenderer view={view} />);
      const keys = [...container.querySelectorAll('[data-motion-key]')].map((el) => el.getAttribute('data-motion-key') as string);
      unmount();
      return keys;
    };
    const first = keysOf(steps[0].view);
    const last = keysOf(steps[steps.length - 1].view);
    // The jobs sort in the first steps: every label key of the first step survives to the last one.
    expect(first.filter((k) => k.startsWith('label-')).sort()).toEqual(last.filter((k) => k.startsWith('label-')).sort());
  });

  it('potions: a heap value is keyed by value and occurrence, so equal values do not collide', () => {
    const { container } = render(
      <potions.Renderer view={{ bottles: [{ a: 3, state: 'drunk' }], hp: 3, heap: [3, 3, 5] }} />,
    );
    const keys = [...container.querySelectorAll('[data-motion-key^="heap-val-"]')].map((el) => el.getAttribute('data-motion-key'));
    expect(keys).toEqual(['heap-val-3#0', 'heap-val-3#1', 'heap-val-5#0']);
  });

  it('dp strip: every cell is keyed by position and pulses on its value', () => {
    const { container } = render(
      <climbStairs.Renderer view={{ values: [1, 1, 2], filled: 3, current: 2, reads: [1], name: 'ways' }} />,
    );
    const cells = [...container.querySelectorAll('[data-testid="dp-cell"] > span:last-child')];
    expect(cells.map((c) => c.getAttribute('data-motion-key'))).toEqual(['cell-0', 'cell-1', 'cell-2']);
    expect(cells.map((c) => c.getAttribute('data-motion-value'))).toEqual(['1', '1', '2']);
  });

  it('renders inside a measured canvas: the svgs size themselves from it', () => {
    const steps = traceOf(activitySelection);
    const { container } = render(
      <CanvasSizeContext.Provider value={{ width: 800, height: 500, scale: 1.5, phone: false }}>
        <activitySelection.Renderer view={steps[0].view} />
      </CanvasSizeContext.Provider>,
    );
    const svg = container.querySelector('svg') as SVGSVGElement;
    expect(Number(svg.getAttribute('data-fit-scale'))).toBeGreaterThan(1);
    expect(Number(svg.getAttribute('width'))).toBeLessThanOrEqual(800);
  });
});

describe('dpStripLayout', () => {
  const canvas = (width: number, height: number, phone = false) => ({ width, height, scale: 1, phone });

  it('is the natural size, one row, while the canvas is unmeasured', () => {
    expect(dpStripLayout(6, 44, canvas(0, 0))).toEqual({ fit: 1, cols: 6 });
  });

  it('keeps a short strip in one row and grows it up to the 13px-text cap', () => {
    const { fit, cols } = dpStripLayout(6, 44, canvas(900, 560));
    expect(cols).toBe(6);
    expect(fit).toBeGreaterThan(1.5);
    expect(fit).toBeLessThanOrEqual(2.15);
  });

  it('wraps a long strip into even rows that fit the canvas, never below the 11px text floor', () => {
    const { fit, cols } = dpStripLayout(41, dpCellWidth(10), canvas(520, 360));
    expect(cols).toBeLessThan(41);
    expect(fit).toBeGreaterThanOrEqual(11 / 12);
  });

  it('only the width binds on a phone, and the scale stops at 1.25', () => {
    expect(dpStripLayout(6, 44, canvas(390, 200, true)).fit).toBeLessThanOrEqual(1.25);
  });
});
