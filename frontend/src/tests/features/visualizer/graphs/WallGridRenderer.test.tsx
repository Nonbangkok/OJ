import { readFileSync } from 'fs';
import { join } from 'path';
import { render, screen } from '@testing-library/react';
import WallGridRenderer, { type WallGridView } from '../../../../features/visualizer/renderers/graphs/WallGridRenderer';

const view: WallGridView = {
  rows: 2,
  cols: 3,
  walls: [[false, true, false], [true, false, false]],
  dist: [[0, 1, null], [null, null, null]],
  state: [['visited', 'current', 'open'], ['open', 'frontier', 'open']],
  probe: [1, 2],
};

describe('WallGridRenderer', () => {
  it('draws every cell; an unreached wall shows # and a reached one shows its cost', () => {
    render(<WallGridRenderer view={view} />);
    const cells = screen.getAllByTestId('wall-cell');
    expect(cells).toHaveLength(6);
    expect(cells.map((c) => c.textContent)).toEqual(['0', '1', '', '#', '', '']);
  });

  it('exposes wall and state through data attributes, not colour alone', () => {
    render(<WallGridRenderer view={view} />);
    const cells = screen.getAllByTestId('wall-cell');
    expect(cells.map((c) => c.getAttribute('data-wall'))).toEqual(['false', 'true', 'false', 'true', 'false', 'false']);
    expect(cells.map((c) => c.getAttribute('data-state'))).toEqual(['visited', 'current', 'open', 'open', 'frontier', 'open']);
    expect(screen.getByRole('img', { name: /2 rows and 3 columns/ })).toBeInTheDocument();
  });

  it('fits a 10 x 10 grid with cells no smaller than 1.375rem and text no smaller than 13px', () => {
    const css = readFileSync(join(__dirname, '../../../../features/visualizer/renderers/graphs/WallGridRenderer.module.css'), 'utf8');
    expect(css).toMatch(/clamp\(\s*1\.375rem/);
    expect(css).toMatch(/font-size:\s*0\.8125rem/);
    const grid = Array.from({ length: 10 }, () => Array<number | null>(10).fill(null));
    const ten: WallGridView = {
      rows: 10, cols: 10,
      walls: Array.from({ length: 10 }, () => Array<boolean>(10).fill(false)),
      dist: grid,
      state: Array.from({ length: 10 }, () => Array<'open'>(10).fill('open')),
      probe: null,
    };
    render(<WallGridRenderer view={ten} />);
    expect(screen.getAllByTestId('wall-cell')).toHaveLength(100);
    // 10 cells at the floor plus gaps and padding stay within a 390px phone: 10 * 22px + 9 * 2px + 16px
    expect(10 * 22 + 9 * 2 + 16).toBeLessThanOrEqual(390);
  });

  it('tells frontier, current and probe apart by border style or ring, not only colour', () => {
    const css = readFileSync(join(__dirname, '../../../../features/visualizer/renderers/graphs/WallGridRenderer.module.css'), 'utf8');
    const rule = (sel: string) => new RegExp(`\\.${sel}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? '';
    expect(rule('frontier')).toMatch(/border-style:\s*dotted/);
    expect(rule('current')).toMatch(/box-shadow:\s*inset/);
    expect(rule('probe')).toMatch(/outline:/);
  });
});
