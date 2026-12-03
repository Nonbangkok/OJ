import { SPOTLIGHT } from '../../config/constants';
import type { SearchIndex } from '../../types/api';

export type RecentKind = 'problem' | 'lesson' | 'contest' | 'user';
export interface RecentEntry { kind: RecentKind; id: string; title: string; at: number }

const KINDS: readonly RecentKind[] = ['problem', 'lesson', 'contest', 'user'];
const storageKey = (userId: number) => `oj.spotlight.recent.${userId}`;

const isEntry = (value: unknown): value is RecentEntry => {
  if (typeof value !== 'object' || value === null) return false;
  const entry = value as Record<string, unknown>;
  return typeof entry.kind === 'string' && (KINDS as readonly string[]).includes(entry.kind)
    && typeof entry.id === 'string' && typeof entry.title === 'string' && typeof entry.at === 'number';
};

/** Most recent first. Corrupt or unreadable storage reads as empty. */
export function readRecent(userId: number): RecentEntry[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(storageKey(userId)) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter(isEntry).slice(0, SPOTLIGHT.RECENT_MAX) : [];
  } catch {
    return [];
  }
}

/** Moves the entry to the front (no duplicates, capped). Never throws. */
export function recordRecent(userId: number, entry: Omit<RecentEntry, 'at'>, now: number = Date.now()): void {
  try {
    const rest = readRecent(userId).filter((e) => !(e.kind === entry.kind && e.id === entry.id));
    const next = [{ ...entry, at: now }, ...rest].slice(0, SPOTLIGHT.RECENT_MAX);
    window.localStorage.setItem(storageKey(userId), JSON.stringify(next));
  } catch {
    // Storage full, blocked or unavailable: recents are a nicety.
  }
}

/** Drops entries the index no longer shows and takes titles from the index. User entries stay. */
export function visibleRecent(entries: RecentEntry[], index: SearchIndex | null): RecentEntry[] {
  const result: RecentEntry[] = [];
  for (const entry of entries) {
    if (entry.kind === 'user') {
      result.push(entry);
    } else if (index) {
      const title = entry.kind === 'problem'
        ? index.problems.find((p) => p.id === entry.id)?.title
        : entry.kind === 'lesson'
          ? index.lessons.find((l) => l.slug === entry.id)?.title
          : index.contests.find((c) => String(c.id) === entry.id)?.title;
      if (title !== undefined) result.push({ ...entry, title });
    }
  }
  return result;
}
