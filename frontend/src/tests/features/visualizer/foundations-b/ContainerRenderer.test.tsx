import { render, screen } from '@testing-library/react';
import ContainerRenderer, { type ContainerView } from '../../../../features/visualizer/renderers/foundations-b/ContainerRenderer';

const view = (over: Partial<ContainerView> = {}): ContainerView => ({
  kind: 'map',
  title: 'map<long long, int> cnt',
  cells: [
    { label: '3', sub: 'x2', state: 'idle' },
    { label: '5', sub: 'x1', state: 'new' },
    { label: '9', sub: 'x4', state: 'changed' },
  ],
  firstTag: 'begin()',
  pointer: null,
  stream: { label: 'input', items: ['5', '3', '9'], current: 1, done: 1 },
  output: ['3 x2'],
  ...over,
});

describe('ContainerRenderer', () => {
  it('draws the cells in order with their state, count and the begin() tag', () => {
    render(<ContainerRenderer view={view()} />);
    const cells = screen.getAllByTestId('container-cell');
    expect(cells.map((c) => c.getAttribute('data-state'))).toEqual(['idle', 'new', 'changed']);
    expect(cells[0].textContent).toBe('3x2');
    expect(screen.getByText('begin()')).toBeTruthy();
  });

  it('marks the input being read, the ones already read and the output so far', () => {
    render(<ContainerRenderer view={view()} />);
    expect(screen.getAllByTestId('container-stream').map((c) => c.getAttribute('data-state'))).toEqual(['done', 'current', 'pending']);
    expect(screen.getByTestId('container-output').textContent).toBe('3 x2');
  });

  it('draws end() as a ghost cell when the iterator points past the last element', () => {
    render(<ContainerRenderer view={view({ pointer: { name: 'it', index: 3 } })} />);
    expect(screen.getByTestId('container-end')).toBeTruthy();
    expect(screen.getByTestId('container-pointer').textContent).toBe('it');
  });

  it('says so when the container is empty, and shows removed cells with their own state', () => {
    const { rerender } = render(<ContainerRenderer view={view({ cells: [], stream: null, output: [] })} />);
    expect(screen.getByTestId('container-empty')).toBeTruthy();
    expect(screen.getByTestId('container-output').textContent).toBe('-');
    rerender(<ContainerRenderer view={view({ cells: [{ label: '2', sub: null, state: 'removed' }] })} />);
    expect(screen.getByTestId('container-cell').getAttribute('data-state')).toBe('removed');
  });
});
