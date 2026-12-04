import { render } from '@testing-library/react';
import { entries as advanced } from '../../../../features/visualizer/registry/advanced';
import { entries as advancedTrees } from '../../../../features/visualizer/registry/advanced-trees';
import { entries as graphs } from '../../../../features/visualizer/registry/graphs';

/**
 * Phase 3 wave d: the motion keys of every graph, advanced and advanced-trees entry, over every step of every
 * example, obey the layer's rules: unique within a drawing, never nested, none with a transform attribute.
 */
const ENTRIES = [...graphs, ...advanced, ...advancedTrees];

// jsdom has no layout and no scrollTo: the tree renderers' own auto-scroll only needs somewhere to go.
beforeAll(() => {
  Element.prototype.scrollTo = () => {};
});

describe.each(ENTRIES.map((e) => [e.slug, e] as const))('motion keys of %s', (_slug, entry) => {
  it('are unique, un-nested and transform-free over every step of every example', async () => {
    const mod = (await entry.load()).default;
    const defaults = Object.fromEntries(mod.options.map((o) => [o.key, o.defaultValue]));
    let keyed = 0;
    for (const example of mod.examples) {
      const parsed = mod.parse(example.input, { ...defaults, ...(example.options ?? {}) });
      if (!parsed.ok) throw new Error(`${entry.slug}: example "${example.name}" does not parse`);
      for (const step of mod.trace(parsed.value)) {
        const { container, unmount } = render(<mod.Renderer view={step.view} />);
        const elements = Array.from(container.querySelectorAll('[data-motion-key]'));
        const scoped = (el: Element): string => {
          const scopes: string[] = [];
          for (let p: Element | null = el; p && p !== container; p = p.parentElement) {
            const s = p.getAttribute('data-motion-scope');
            if (s) scopes.unshift(s);
          }
          return [...scopes, el.getAttribute('data-motion-key')].join('/');
        };
        const keys = elements.map(scoped);
        const problems = [
          ...keys.filter((k, n) => keys.indexOf(k) !== n).map((k) => `duplicate key ${k}`),
          ...elements.filter((el) => el.querySelector('[data-motion-key]')).map((el) => `${el.getAttribute('data-motion-key')} contains a keyed element`),
          ...elements.filter((el) => el.hasAttribute('transform')).map((el) => `${el.getAttribute('data-motion-key')} has a transform attribute`),
        ];
        expect(problems).toEqual([]);
        keyed += elements.length;
        unmount();
      }
    }
    expect(keyed).toBeGreaterThan(0);
  });
});
