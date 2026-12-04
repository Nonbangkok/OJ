import { render, screen, within } from '@testing-library/react';
import StringRenderer, { type StringView } from '../../../../features/visualizer/renderers/strings/StringRenderer';

const base: StringView = {
  chars: ['a', 'a', 'b', 'a'],
  charStates: ['plain', 'plain', 'current', 'match'],
  pointers: [{ name: 'i', index: 3 }, { name: 'k', index: 1 }],
  overlay: { label: 'prefix', chars: ['a', 'a'], offset: 2, states: ['match', 'mismatch'] },
  rows: [{ name: 'pi', cells: [0, 1, null, null], current: 1 }],
  table: null,
};

describe('StringRenderer', () => {
  it('draws one cell per character with a data-state each', () => {
    render(<StringRenderer view={base} />);
    expect(screen.getAllByTestId('string-cell').map((c) => c.getAttribute('data-state'))).toEqual(['plain', 'plain', 'current', 'match']);
  });

  it('places the overlay under the given column', () => {
    render(<StringRenderer view={base} />);
    const cells = screen.getAllByTestId('overlay-cell');
    expect(cells.map((c) => c.style.gridColumn)).toEqual(['4', '5']);
    expect(cells.map((c) => c.getAttribute('data-state'))).toEqual(['match', 'mismatch']);
  });

  it('draws pointers, a filling array row and marks the empty cells', () => {
    render(<StringRenderer view={base} />);
    expect(screen.getByTestId('pointer-i').textContent).toBe('i');
    const cells = screen.getAllByTestId('pi-cell');
    expect(cells.map((c) => c.getAttribute('data-state'))).toEqual(['set', 'current', 'empty', 'empty']);
  });

  it('adds a column for a pointer one past the end', () => {
    render(<StringRenderer view={{ ...base, pointers: [{ name: 'r', index: 4 }] }} />);
    expect(screen.getByTestId('pointer-r')).toBeTruthy();
    expect(screen.getAllByTestId('pi-cell')).toHaveLength(5);
  });

  it('draws the table rows with their state', () => {
    render(
      <StringRenderer
        view={{ ...base, table: { head: ['i', 'h[i]'], rows: [['0', '0'], ['1', '97'], ['2', '12']], current: 1, marked: [0] } }}
      />,
    );
    const rows = within(screen.getByTestId('string-table')).getAllByTestId('table-row');
    expect(rows.map((r) => r.getAttribute('data-state'))).toEqual(['marked', 'current', 'idle']);
  });

  it('draws the largest allowed view (23 characters, overlay and two rows) with every cell', () => {
    const chars = Array.from({ length: 23 }, (_, i) => String.fromCharCode(97 + (i % 3)));
    render(
      <StringRenderer
        view={{
          chars,
          charStates: chars.map(() => 'plain' as const),
          pointers: [{ name: 'i', index: 22 }],
          overlay: { label: 'p', chars: chars.slice(0, 7), offset: 16, states: chars.slice(0, 7).map(() => 'match' as const) },
          rows: [{ name: 'pi', cells: chars.map(() => 0), current: null }, { name: 'z', cells: chars.map(() => 1), current: 5 }],
          table: null,
        }}
      />,
    );
    expect(screen.getAllByTestId('string-cell')).toHaveLength(23);
    expect(screen.getAllByTestId('overlay-cell')).toHaveLength(7);
    expect(screen.getAllByTestId('pi-cell')).toHaveLength(23);
  });
});
