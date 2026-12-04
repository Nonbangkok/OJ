import fs from 'fs';
import path from 'path';
import { render, screen } from '@testing-library/react';
import PointerRowRenderer, { cellState, type PointerRowView } from '../../../../features/visualizer/renderers/foundations/PointerRowRenderer';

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

  it('draws the window as a bar with a start, middle and end, and none for an empty window', () => {
    const { rerender } = render(<PointerRowRenderer view={{ ...base, window: [1, 3] }} />);
    expect(screen.getAllByTestId('window-bar').map((el) => el.getAttribute('data-window'))).toEqual(['start', 'mid', 'end']);
    rerender(<PointerRowRenderer view={{ ...base, window: [2, 2] }} />);
    expect(screen.getAllByTestId('window-bar').map((el) => el.getAttribute('data-window'))).toEqual(['only']);
    rerender(<PointerRowRenderer view={{ ...base, window: [3, 2] }} />);
    expect(screen.queryAllByTestId('window-bar')).toHaveLength(0);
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
    const css = fs.readFileSync(path.join(__dirname, '../../../../features/visualizer/renderers/foundations/PointerRowRenderer.module.css'), 'utf8');
    const minRem = Number(/\.slot \{[^}]*min-width: ([\d.]+)rem/.exec(css)?.[1]);
    const gapRem = Number(/\.row \{[^}]*gap: ([\d.]+)rem/.exec(css)?.[1]);
    const slots = 13;
    // The canvas is at least 26rem wide, with 0.5rem of padding on each side.
    expect(slots * minRem + (slots - 1) * gapRem + 1).toBeLessThanOrEqual(26);
  });
});
