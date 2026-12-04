import { renderHook, waitFor } from '@testing-library/react';
import { loadVisualizers, resetVisualizers, useVisualizers } from '../../../features/spotlight/useVisualizers';
import { VISUALIZERS } from '../../../features/visualizer/registry';

describe('useVisualizers', () => {
  beforeEach(() => resetVisualizers());

  it('loads every registry entry with its viewer URL', async () => {
    const { result } = renderHook(() => useVisualizers(true));
    expect(result.current).toBeNull();
    await waitFor(() => expect(result.current).not.toBeNull());
    expect(result.current).toHaveLength(VISUALIZERS.length);
    const first = VISUALIZERS[0];
    expect(result.current?.[0]).toEqual({
      slug: first.slug, name: first.name, nameTh: first.nameTh, tags: first.tags, to: `/visualizer/${first.slug}`,
    });
  });

  it('returns null and loads nothing when disabled', async () => {
    const { result } = renderHook(() => useVisualizers(false));
    expect(result.current).toBeNull();
    // Nothing was cached: a later load still starts from scratch and resolves.
    await expect(loadVisualizers()).resolves.toHaveLength(VISUALIZERS.length);
  });

  it('reuses one load across callers', async () => {
    const first = loadVisualizers();
    expect(loadVisualizers()).toBe(first);
    await first;
    const { result } = renderHook(() => useVisualizers(true));
    expect(result.current).toHaveLength(VISUALIZERS.length);
  });
});
