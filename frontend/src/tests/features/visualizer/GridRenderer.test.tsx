import { render, screen } from '@testing-library/react';
import GridRenderer, { type GridView } from '../../../features/visualizer/renderers/GridRenderer';

const view: GridView = {
  rows: 2,
  cols: 3,
  walls: [[false, true, false], [false, false, false]],
  dist: [[0, null, 2], [1, 2, null]],
  state: [['visited', 'wall', 'frontier'], ['current', 'open', 'open']],
  probe: [1, 1],
};

describe('GridRenderer', () => {
  it('draws rows x cols cells, walls get the wall class and dist numbers render', () => {
    render(<GridRenderer view={view} />);
    const cells = screen.getAllByTestId('grid-cell');
    expect(cells).toHaveLength(6);
    expect(cells[1].className).toMatch(/wall/);
    expect(cells[0].className).not.toMatch(/wall/);
    expect(cells[0].textContent).toBe('0');
    expect(cells[2].textContent).toBe('2');
    expect(cells[1].textContent).toBe('');
    expect(cells[5].textContent).toBe('');
  });

  it('marks the state classes and the probe', () => {
    render(<GridRenderer view={view} />);
    const cells = screen.getAllByTestId('grid-cell');
    expect(cells[3].className).toMatch(/current/);
    expect(cells[2].className).toMatch(/frontier/);
    expect(cells[0].className).toMatch(/visited/);
    // The probe is one outline over its cell, keyed so it slides from cell to cell.
    const probe = screen.getByTestId('grid-probe');
    expect([probe.getAttribute('data-row'), probe.getAttribute('data-col')]).toEqual(['1', '1']);
    // Absolutely positioned, it must name both lines: an auto end line would stretch it to the grid's edge.
    expect(probe.style.gridRow).toBe('2 / span 1');
    expect(probe.style.gridColumn).toBe('2 / span 1');
    expect(probe.getAttribute('data-motion-key')).toBe('probe');
  });

  it('keys every cell with its state and distance, so a cell pulses as it changes', () => {
    render(<GridRenderer view={view} />);
    const cells = screen.getAllByTestId('grid-cell');
    expect(cells[0].getAttribute('data-motion-key')).toBe('cell-0-0');
    expect(cells[0].getAttribute('data-motion-value')).toBe('visited:0');
    expect(cells[1].getAttribute('data-motion-value')).toBeNull();
    expect(cells[4].getAttribute('data-motion-value')).toBe('open:2');
  });
});
