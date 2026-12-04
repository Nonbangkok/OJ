import { entries as advanced } from './registry/advanced';
import { entries as advancedTrees } from './registry/advanced-trees';
import { entries as dataStructures } from './registry/data-structures';
import { entries as dpSearch } from './registry/dp-search';
import { entries as foundations } from './registry/foundations';
import { entries as foundationsB } from './registry/foundations-b';
import { entries as graphs } from './registry/graphs';
import { entries as intermediate } from './registry/intermediate';
import { entries as mvp } from './registry/mvp';
import { entries as strings } from './registry/strings';
import { TRACK_ORDER, type VisualizerEntry } from './types';

export const VISUALIZER_PATH = '/visualizer';
export const visualizerPath = (slug: string): string => `${VISUALIZER_PATH}/${encodeURIComponent(slug)}`;

/**
 * One file per wave, so waves built in parallel never edit the same file. A new wave file is
 * imported here once, by whoever merges the waves; entries are added only in the wave's own file.
 */
export const REGISTRY_WAVES: Readonly<Record<string, readonly VisualizerEntry[]>> = {
  mvp,
  foundations,
  'foundations-b': foundationsB,
  graphs,
  intermediate,
  'dp-search': dpSearch,
  strings,
  advanced,
  'advanced-trees': advancedTrees,
  'data-structures': dataStructures,
};

/** Track order, then `order` (lowest first; entries without one follow), then registry order. */
export function catalogOrder(entries: readonly VisualizerEntry[]): VisualizerEntry[] {
  const rank = (entry: VisualizerEntry) => TRACK_ORDER.indexOf(entry.track);
  // Array.prototype.sort is stable, so ties keep registry order.
  return [...entries].sort((a, b) => rank(a) - rank(b) || (a.order ?? Infinity) - (b.order ?? Infinity) || 0);
}

/** Every visualization, in catalog order. Algorithm code loads only when its viewer opens. */
export const VISUALIZERS: VisualizerEntry[] = catalogOrder(Object.values(REGISTRY_WAVES).flat());

export function findVisualizer(slug: string): VisualizerEntry | undefined {
  return VISUALIZERS.find((entry) => entry.slug === slug);
}

/** Case-insensitive substring match over name, Thai name, tags and slug; an empty query keeps everything. */
export function searchVisualizers(query: string): VisualizerEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return VISUALIZERS;
  return VISUALIZERS.filter((entry) =>
    [entry.name, entry.nameTh, entry.slug, ...entry.tags].some((field) => field.toLowerCase().includes(q)));
}
