import { catalogOrder, findVisualizer, REGISTRY_WAVES, searchVisualizers, VISUALIZERS } from '../../../features/visualizer/registry';
import { TRACK_ORDER, type VisualizerEntry } from '../../../features/visualizer/types';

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

  it('builds VISUALIZERS from every wave file, with slugs unique across all of them', () => {
    expect(Object.keys(REGISTRY_WAVES).sort()).toEqual([
      'advanced', 'advanced-trees', 'data-structures', 'dp-search', 'foundations', 'foundations-b', 'graphs', 'intermediate', 'mvp', 'strings',
    ]);
    const all = Object.values(REGISTRY_WAVES).flat();
    const seen = new Map<string, string>();
    const duplicates: string[] = [];
    for (const [wave, entries] of Object.entries(REGISTRY_WAVES)) {
      for (const { slug } of entries) {
        if (seen.has(slug)) duplicates.push(`${slug} (${seen.get(slug)} and ${wave})`);
        seen.set(slug, wave);
      }
    }
    expect(duplicates).toEqual([]);
    expect(VISUALIZERS).toHaveLength(all.length);
    expect(new Set(VISUALIZERS)).toEqual(new Set(all));
  });

  it('keeps slugs URL-safe and orders whole numbers', () => {
    for (const entry of VISUALIZERS) {
      expect(entry.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      if (entry.order !== undefined) expect(Number.isInteger(entry.order)).toBe(true);
    }
  });

  it('orders the catalog by track, then by order, then by registry order', () => {
    const entry = (slug: string, track: VisualizerEntry['track'], order?: number) => ({ ...VISUALIZERS[0], slug, track, order });
    const sorted = catalogOrder([
      entry('late', 'data-structures', 1),
      entry('loose-a', 'foundations'),
      entry('b', 'foundations', 520),
      entry('loose-b', 'foundations'),
      entry('a', 'foundations', 410),
      entry('mid', 'intermediate', 1),
    ]);
    expect(sorted.map((e) => e.slug)).toEqual(['a', 'b', 'loose-a', 'loose-b', 'mid', 'late']);
    // The MVP keeps its lessons' order inside Intermediate (other waves may slot entries in between).
    const intermediate = VISUALIZERS.filter((e) => e.track === 'intermediate').map((e) => e.slug);
    const mvp = intermediate.filter((s) => ['knapsack', 'bfs-grid', 'dijkstra'].includes(s));
    expect(mvp).toEqual(['knapsack', 'bfs-grid', 'dijkstra']);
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
