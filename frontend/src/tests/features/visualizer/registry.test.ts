import { findVisualizer, searchVisualizers, VISUALIZERS } from '../../../features/visualizer/registry';
import { TRACK_ORDER } from '../../../features/visualizer/types';

describe('visualizer registry', () => {
  it('has unique slugs and known tracks', () => {
    const slugs = VISUALIZERS.map((e) => e.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const entry of VISUALIZERS) expect(TRACK_ORDER).toContain(entry.track);
  });

  it.each(VISUALIZERS.map((e) => [e.slug, e] as const))('%s: has at least 2 examples and every example parses', async (_slug, entry) => {
    const { default: module } = await entry.load();
    expect(module.examples.length).toBeGreaterThanOrEqual(2);
    const defaults = Object.fromEntries(module.options.map((o) => [o.key, o.defaultValue]));
    for (const example of module.examples) {
      const result = module.parse(example.input, { ...defaults, ...example.options });
      expect('errors' in result ? result.errors : []).toEqual([]);
      if ('value' in result) expect(module.trace(result.value).length).toBeGreaterThan(0);
    }
  });

  it('finds entries by slug', () => {
    expect(findVisualizer('binary-search')?.name).toBe('Binary search');
    expect(findVisualizer('binary-search')?.lessonSlug).toBe('binary-search-array');
    expect(findVisualizer('nope')).toBeUndefined();
  });

  it('searches name, Thai name, tags and slug case-insensitively', () => {
    expect(searchVisualizers('')).toEqual(VISUALIZERS);
    expect(searchVisualizers('   ')).toEqual(VISUALIZERS);
    const slugsFor = (q: string) => searchVisualizers(q).map((e) => e.slug);
    expect(slugsFor('BINARY')).toContain('binary-search');
    expect(slugsFor('ไบนารี')).toContain('binary-search');
    expect(slugsFor('Lower_Bound')).toContain('binary-search');
    expect(slugsFor('upper_bound')).toContain('binary-search');
    expect(slugsFor('binary-search')).toContain('binary-search');
    expect(slugsFor('zzz')).toEqual([]);
  });
});
