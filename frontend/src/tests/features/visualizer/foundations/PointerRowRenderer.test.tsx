import { render, screen } from '@testing-library/react';
import { CanvasSizeContext, canvasScale, fitScale, type CanvasSize } from '../../../../features/visualizer/motion';
import PointerRowRenderer, {
  POINTER_ROW,
  cellState,
  pointerRowNaturalWidth,
  pointerRowReserve,
  type PointerRowView,
} from '../../../../features/visualizer/renderers/foundations/PointerRowRenderer';

const base: PointerRowView = {
  values: [1, 3, 5, 7, 9],
  pointers: [],
  window: null,
  dimmed: [],
  highlight: [],
  result: [],
  badges: [],
  readout: '',
};

describe('PointerRowRenderer', () => {
  it('draws one cell per value with its state in data-state', () => {
    const view = { ...base, window: [1, 3] as [number, number], dimmed: [0, 4], highlight: [2], result: [3] };
    render(<PointerRowRenderer view={view} />);
    const states = screen.getAllByTestId('cell').map((el) => el.getAttribute('data-state'));
    // result beats current beats window beats dimmed
    expect(states).toEqual(['out', 'window', 'current', 'result', 'out']);
    expect(cellState(view, 1)).toBe('window');
  });

  it('puts pointer labels under their cell and stacks two on one cell', () => {
    render(<PointerRowRenderer view={{ ...base, pointers: [{ name: 'l', index: 1 }, { name: 'r', index: 1 }] }} />);
    const slot = screen.getByTestId('pointer-l').closest('[data-index]');
    expect(slot?.getAttribute('data-index')).toBe('1');
    expect(slot?.contains(screen.getByTestId('pointer-r'))).toBe(true);
  });

  it('draws a ghost cell when a pointer sits one past the end', () => {
    render(<PointerRowRenderer view={{ ...base, pointers: [{ name: 'l', index: 5 }] }} />);
    expect(screen.getAllByTestId('cell')).toHaveLength(5);
    expect(screen.getByTestId('ghost-cell')).toBeTruthy();
    expect(screen.getByTestId('pointer-l')).toBeTruthy();
  });

  it('draws the window as one bar from its first cell across its cells, and none for an empty window', () => {
    const { rerender } = render(<PointerRowRenderer view={{ ...base, window: [1, 3] }} />);
    const bar = screen.getByTestId('window-bar');
    expect([bar.getAttribute('data-from'), bar.getAttribute('data-to')]).toEqual(['1', '3']);
    expect(bar.closest('[data-index]')?.getAttribute('data-index')).toBe('1');
    expect(bar.style.getPropertyValue('--viz-span')).toBe('3');
    rerender(<PointerRowRenderer view={{ ...base, window: [2, 2] }} />);
    expect(screen.getByTestId('window-bar').style.getPropertyValue('--viz-span')).toBe('1');
    rerender(<PointerRowRenderer view={{ ...base, window: [3, 2] }} />);
    expect(screen.queryAllByTestId('window-bar')).toHaveLength(0);
  });

  it('keys what moves for step motion: each pointer, the window bar, every cell with its value', () => {
    render(<PointerRowRenderer view={{ ...base, window: [1, 3], pointers: [{ name: 'i', index: 1 }, { name: 'j', index: 3 }] }} />);
    expect(screen.getByTestId('pointer-i').getAttribute('data-motion-key')).toBe('ptr-i');
    expect(screen.getByTestId('pointer-j').getAttribute('data-motion-key')).toBe('ptr-j');
    expect(screen.getByTestId('window-bar').getAttribute('data-motion-key')).toBe('window');
    const cells = screen.getAllByTestId('cell');
    expect(cells.map((c) => c.getAttribute('data-motion-key'))).toEqual(['cell-0', 'cell-1', 'cell-2', 'cell-3', 'cell-4']);
    expect(cells[2].getAttribute('data-motion-value')).toBe('5');
  });

  it('gives each row its own motion scope, so rows sharing a canvas never share keys', () => {
    const { container } = render(
      <>
        <PointerRowRenderer view={base} compact />
        <PointerRowRenderer view={base} compact />
      </>,
    );
    const scopes = Array.from(container.querySelectorAll('[data-motion-scope]')).map((el) => el.getAttribute('data-motion-scope'));
    expect(scopes).toHaveLength(2);
    expect(scopes[0]).not.toBe(scopes[1]);
  });

  it('fills the canvas as an entry renderer, keeps a given scale, and keeps compact rows at 1', () => {
    const canvas: CanvasSize = { width: 1004, height: 400, phone: false, scale: canvasScale(1004, 400, false) };
    const fitOf = (el: HTMLElement) => Number((el.closest('[data-motion-scope]') as HTMLElement).style.getPropertyValue('--viz-fit'));
    const { rerender } = render(<CanvasSizeContext value={canvas}><PointerRowRenderer view={base} /></CanvasSizeContext>);
    const filled = fitOf(screen.getAllByTestId('cell')[0]);
    expect(filled).toBeGreaterThan(1.5);
    expect(filled).toBeLessThanOrEqual(POINTER_ROW.MAX_SCALE);
    // The fitted row is no taller than the canvas.
    expect(filled * POINTER_ROW.HEIGHT_PX).toBeLessThanOrEqual(400);
    rerender(<CanvasSizeContext value={canvas}><PointerRowRenderer view={base} scale={1} /></CanvasSizeContext>);
    expect(fitOf(screen.getAllByTestId('cell')[0])).toBe(1);
    rerender(<CanvasSizeContext value={canvas}><PointerRowRenderer view={base} compact /></CanvasSizeContext>);
    expect(fitOf(screen.getAllByTestId('cell')[0])).toBe(1);
  });

  it('shows badges and the readout line', () => {
    render(<PointerRowRenderer view={{ ...base, badges: [{ index: 4, text: '+' }, { index: 0, text: '−' }], readout: 'sum = 8' }} />);
    expect(screen.getAllByTestId('cell-badge').map((el) => el.textContent)).toEqual(['−', '+']);
    expect(screen.getByTestId('readout').textContent).toBe('sum = 8');
  });

  it('fits the narrowest canvas at its largest input: 12 cells and a ghost cell', () => {
    const values = Array.from({ length: 12 }, (_, i) => i * 9);
    render(<PointerRowRenderer view={{ ...base, values, pointers: [{ name: 'l', index: 12 }] }} />);
    expect(screen.getAllByTestId('cell')).toHaveLength(12);
    // The canvas is at least 26rem (416px) wide: the row narrows its slots to fit, above the 1.6rem floor.
    const canvas: CanvasSize = { width: 416, height: 300, phone: false, scale: 1 };
    const fit = fitScale({ width: pointerRowNaturalWidth(12), height: POINTER_ROW.HEIGHT_PX }, canvas, {
      min: POINTER_ROW.MIN_SLOT_PX / POINTER_ROW.SLOT_PX,
      insetX: POINTER_ROW.PAD_X_PX,
    });
    const slot = Math.max(POINTER_ROW.MIN_SLOT_PX, POINTER_ROW.SLOT_PX * fit);
    expect(13 * slot + 12 * POINTER_ROW.GAP_PX * fit + POINTER_ROW.PAD_X_PX).toBeLessThanOrEqual(416);
  });

  it('reserves the most slots and values of the whole trace for every step', () => {
    const grown = { ...base, values: [1, 3, 5, 7, 9, 11] };
    const ghost: PointerRowView = { ...base, pointers: [{ name: 'r', index: 5 }] };
    const erased = { ...base, values: [1, 3] };
    expect(pointerRowReserve([base, grown, ghost, erased])).toEqual(Array(4).fill({ slots: 6, values: 6 }));
  });

  it('keeps the reserved room with hidden, unkeyed slots', () => {
    const { container } = render(<PointerRowRenderer view={{ ...base, values: [1, 3], reserve: { slots: 5, values: 5 } }} />);
    expect(screen.getAllByTestId('cell')).toHaveLength(2);
    const spare = container.querySelectorAll('[aria-hidden="true"][style*="hidden"]');
    expect(spare).toHaveLength(3);
    spare.forEach((el) => expect(el.querySelector('[data-motion-key]')).toBeNull());
  });
});
