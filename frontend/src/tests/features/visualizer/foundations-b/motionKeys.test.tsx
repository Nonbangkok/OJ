import { render } from '@testing-library/react';
import { CanvasSizeContext } from '../../../../features/visualizer/motion';
import BitsRenderer from '../../../../features/visualizer/renderers/foundations-b/BitsRenderer';
import RecursionTreeRenderer from '../../../../features/visualizer/renderers/foundations-b/RecursionTreeRenderer';
import bitmaskSubsets from '../../../../features/visualizer/algorithms/foundations-b/bitmaskSubsets';
import recursionTree from '../../../../features/visualizer/algorithms/foundations-b/recursionTree';
import setMapPq from '../../../../features/visualizer/algorithms/foundations-b/setMapPq';

const inputOf = <I,>(r: { ok: true; value: I } | { ok: false; errors: unknown }): I => {
  if (!('value' in r)) throw new Error(JSON.stringify(r));
  return r.value;
};
const keysOf = (root: Element) => Array.from(root.querySelectorAll('[data-motion-key]')).map((e) => e.getAttribute('data-motion-key'));
const canvas = (width: number, height: number, children: React.ReactNode) => (
  <CanvasSizeContext.Provider value={{ width, height, scale: 1, phone: false }}>{children}</CanvasSizeContext.Provider>
);

describe('foundations-b: motion keys and fit', () => {
  it('keys every bit by row and position, the focus marker and the box values, all unique', () => {
    const steps = bitmaskSubsets.trace(inputOf(bitmaskSubsets.parse(bitmaskSubsets.examples[0].input, { method: 'both' })));
    const { container } = render(<bitmaskSubsets.Renderer view={steps[steps.length - 1].view} />);
    const keys = keysOf(container) as string[];
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys.some((k) => k.startsWith('bit-'))).toBe(true);
    expect(keys.some((k) => k.startsWith('box-'))).toBe(true);
  });

  it('keeps the bits drawing the same size whether or not the step has a note', () => {
    const steps = bitmaskSubsets.trace(inputOf(bitmaskSubsets.parse(bitmaskSubsets.examples[0].input, { method: 'both' })));
    const withNote = steps.find((s) => s.view.note !== '') as (typeof steps)[number];
    const noNote = steps.find((s) => s.view.note === '') as (typeof steps)[number];
    const size = (view: typeof withNote.view) => {
      const svg = render(canvas(800, 500, <BitsRenderer view={view} />)).container.querySelector('svg') as SVGElement;
      return [svg.getAttribute('width'), svg.getAttribute('height')];
    };
    expect(size(noNote.view)).toEqual(size(withNote.view));
  });

  it('keys a recursion node by its call id: the box, its label and its value, and each edge', () => {
    const steps = recursionTree.trace(inputOf(recursionTree.parse(recursionTree.examples[0].input, {})));
    const view = steps[steps.length - 1].view;
    const { container } = render(<RecursionTreeRenderer view={view} />);
    const keys = keysOf(container) as string[];
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toContain(`box-${view.nodes[0].id}`);
    expect(keys).toContain(`value-${view.nodes[0].id}`);
    expect(keys.filter((k) => /^edge-\d+$/.test(k)).length).toBe(view.nodes.length - 1);
  });

  it('keys container cells by their content and reserves the end() slot of the whole trace', () => {
    const steps = setMapPq.trace(inputOf(setMapPq.parse('4\n5 3 5 9', { program: 'count' })));
    const last = steps[steps.length - 1].view;
    expect(last.capacity).toBeGreaterThanOrEqual(last.cells.length);
    expect(new Set(steps.map((s) => s.view.capacity)).size).toBe(1);
    const { container } = render(<setMapPq.Renderer view={last} />);
    const keys = keysOf(container) as string[];
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toContain('cell-3#0');
  });
});
