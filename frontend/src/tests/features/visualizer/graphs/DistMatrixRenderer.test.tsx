import { readFileSync } from 'fs';
import { join } from 'path';
import { render, screen } from '@testing-library/react';
import DistMatrixRenderer, {
  CELL_REM,
  GAP_REM,
  LABEL_REM,
  VALUE_PX,
  cellState,
  type DistMatrixView,
} from '../../../../features/visualizer/renderers/graphs/DistMatrixRenderer';
import { baseFont } from '../textBase';

const view = (over: Partial<DistMatrixView> = {}): DistMatrixView => ({
  labels: ['1', '2', '3'],
  cells: [[0, 3, null], [3, 0, 4], [null, 4, 0]],
  k: 1,
  current: [0, 2],
  improved: false,
  scanRow: null,
  caption: 'd[1][3] = min(d[1][3], d[1][2] + d[2][3])',
  ...over,
});

describe('DistMatrixRenderer', () => {
  it('draws every cell, using the infinity sign for INF', () => {
    render(<DistMatrixRenderer view={view()} />);
    const cells = screen.getAllByTestId('dist-cell');
    expect(cells).toHaveLength(9);
    expect(cells[2].textContent).toBe('∞');
    expect(cells[1].textContent).toBe('3');
  });

  it('tells the roles apart through data-state, not just colour', () => {
    render(<DistMatrixRenderer view={view()} />);
    const states = screen.getAllByTestId('dist-cell').map((el) => el.getAttribute('data-state'));
    // k = 2 (index 1), current (1,3): reads are (1,2) and (2,3); the k row and column are the rest of row 2 / column 2
    expect(states).toEqual(['filled', 'read', 'current', 'k-line', 'k-line', 'read', 'infinite', 'k-line', 'filled']);
  });

  it('shows an improved cell as improved and names the k row and column in the headers', () => {
    render(<DistMatrixRenderer view={view({ improved: true })} />);
    expect(screen.getAllByTestId('dist-cell')[2].getAttribute('data-state')).toBe('improved');
    expect(screen.getAllByTestId('dist-col-label').map((el) => el.textContent)).toEqual(['1', 'k=2', '3']);
    expect(screen.getAllByTestId('dist-row-label').map((el) => el.textContent)).toEqual(['1', 'k=2', '3']);
    expect(screen.getByTestId('dist-caption').textContent).toContain('min(');
  });

  it('marks nothing as k or current outside the loops', () => {
    render(<DistMatrixRenderer view={view({ k: null, current: null, scanRow: 2 })} />);
    const states = screen.getAllByTestId('dist-cell').map((el) => el.getAttribute('data-state'));
    expect(states.filter((s) => s === 'k-line' || s === 'current' || s === 'read')).toEqual([]);
    expect(states.slice(6)).toEqual(['scan', 'scan', 'scan']);
  });

  it('classifies cells by priority: current, then read, then the k line', () => {
    const v = view({ current: [1, 1] });
    expect(cellState(v, 1, 1)).toBe('current');
    expect(cellState(v, 0, 1)).toBe('k-line');
  });

  it('fits the 26rem canvas at the input limit of 8 nodes', () => {
    const labels = Array.from({ length: 8 }, (_, i) => String(i + 1));
    const width = LABEL_REM + 8 * CELL_REM + 9 * GAP_REM;
    expect(width).toBeLessThanOrEqual(26);
    const { container } = render(
      <DistMatrixRenderer view={view({ labels, cells: labels.map(() => labels.map(() => 99)), k: 7, current: [7, 7] })} />,
    );
    expect(container.querySelectorAll('td')).toHaveLength(64);
  });

  it('keys cells by position and carries their value, and the k headers by position', () => {
    const { container } = render(<DistMatrixRenderer view={view()} />);
    const cell = screen.getAllByTestId('dist-cell')[2];
    expect(cell.getAttribute('data-motion-key')).toBe('cell-0-2');
    expect(cell.getAttribute('data-motion-value')).toBe('∞');
    expect(screen.getAllByTestId('dist-col-label')[1].getAttribute('data-motion-value')).toBe('k');
    const keys = Array.from(container.querySelectorAll('[data-motion-key]')).map((el) => el.getAttribute('data-motion-key'));
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('has CSS that matches CELL_REM / GAP_REM, and a 3-digit value (693) fits the cell', () => {
    const css = readFileSync(join(__dirname, '../../../../features/visualizer/renderers/graphs/DistMatrixRenderer.module.css'), 'utf8');
    const cell = /\.cell\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
    const table = /\.table\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(parseFloat(/min-width:\s*calc\(([\d.]+)rem/.exec(cell)?.[1] ?? 'NaN')).toBe(CELL_REM);
    expect(parseFloat(/border-spacing:\s*([\d.]+)rem/.exec(table)?.[1] ?? 'NaN')).toBe(GAP_REM);
    // The value role sets the size (text roles): VALUE_PX at fit 1, growing with the cell (never faster).
    expect(cell).not.toMatch(/font-size/);
    const fontRem = VALUE_PX / 16;
    const border = 2 / 16; // 2px each side, in rem
    // three tabular digits are about 0.62em each; they must fit inside the cell's content box
    expect(3 * 0.62 * fontRem).toBeLessThanOrEqual(CELL_REM - 2 * border);
    render(<DistMatrixRenderer view={view({ cells: [[0, 693, null], [693, 0, 4], [null, 4, 0]] })} />);
    expect(screen.getAllByTestId('dist-cell')[1].textContent).toBe('693');
    expect(baseFont(screen.getAllByTestId('dist-cell')[1])).toBe(VALUE_PX);
    expect(screen.getAllByTestId('dist-cell')[1].getAttribute('data-viz-text')).toBe('value');
    expect(screen.getAllByTestId('dist-col-label')[0].getAttribute('data-viz-text')).toBe('label');
    expect(screen.getByTestId('dist-caption').getAttribute('data-viz-text')).toBe('note');
  });
});
