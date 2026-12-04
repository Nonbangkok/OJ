import { render, screen } from '@testing-library/react';
import graphBfs from '../../../../features/visualizer/algorithms/graphs/graphBfs';
import graphDfs from '../../../../features/visualizer/algorithms/graphs/graphDfs';
import graphDfsStack from '../../../../features/visualizer/algorithms/graphs/graphDfsStack';
import graphBipartite from '../../../../features/visualizer/algorithms/graphs/graphBipartite';

type Mod = { examples: { input: string }[]; options: { key: string; defaultValue: string }[]; parse: (t: string, o: Record<string, string>) => unknown; trace: (i: never) => { view: unknown }[]; Renderer: React.ComponentType<{ view: never }> };

describe.each([
  ['graph-bfs', graphBfs],
  ['graph-dfs', graphDfs],
  ['graph-dfs-stack', graphDfsStack],
  ['graph-bipartite', graphBipartite],
] as unknown as [string, Mod][])('%s draws no edge-weight text', (_name, mod) => {
  it('every edge weight element is empty on every step', () => {
    const options = Object.fromEntries(mod.options.map((o) => [o.key, o.defaultValue]));
    const parsed = mod.parse(mod.examples[0].input, options) as { value?: never };
    expect(parsed.value).toBeDefined();
    const steps = mod.trace(parsed.value as never);
    for (const i of [0, Math.floor(steps.length / 2), steps.length - 1]) {
      const { unmount } = render(<mod.Renderer view={steps[i].view as never} />);
      const weights = screen.getAllByTestId('graph-weight');
      expect(weights.length).toBeGreaterThan(0);
      expect(weights.map((w) => w.textContent)).toEqual(weights.map(() => ''));
      unmount();
    }
  });
});
