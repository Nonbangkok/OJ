import { useEffect, useState } from 'react';

/** What the palette needs from a visualizer registry entry. */
export interface SpotlightVisualizer {
  slug: string;
  name: string;
  nameTh: string;
  tags: readonly string[];
  /** The viewer's URL. */
  to: string;
}

let cache: SpotlightVisualizer[] | null = null;
let pending: Promise<SpotlightVisualizer[]> | null = null;

/**
 * The visualizer catalog, loaded on first use: the registry (with its illustrations) stays
 * out of the palette's bundle. One load per tab; a failed load is retried on the next call.
 */
export function loadVisualizers(): Promise<SpotlightVisualizer[]> {
  pending ??= import('../visualizer/registry')
    .then(({ VISUALIZERS, visualizerPath }) => {
      cache = VISUALIZERS.map(({ slug, name, nameTh, tags }) => ({ slug, name, nameTh, tags, to: visualizerPath(slug) }));
      return cache;
    })
    .catch((error: unknown) => {
      pending = null;
      throw error;
    });
  return pending;
}

/** Test hook: forget the loaded catalog. */
export function resetVisualizers(): void {
  cache = null;
  pending = null;
}

/** The catalog once loaded, or null while loading, on failure, or when `enabled` is false. */
export function useVisualizers(enabled: boolean): SpotlightVisualizer[] | null {
  const [list, setList] = useState<SpotlightVisualizer[] | null>(cache);

  useEffect(() => {
    if (!enabled || list) return undefined;
    let cancelled = false;
    loadVisualizers().then((loaded) => { if (!cancelled) setList(loaded); }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [enabled, list]);

  return enabled ? list : null;
}
