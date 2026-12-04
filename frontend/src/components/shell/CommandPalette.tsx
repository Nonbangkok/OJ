import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Command } from 'cmdk';
import { CircleHalf, MagnifyingGlass } from '@phosphor-icons/react';
import { Dialog } from '../ui';
import { useAuth } from '../../context/AuthContext';
import { useSettings } from '../../context/SettingsContext';
import { useTheme } from '../../context/ThemeContext';
import submissionService from '../../services/submissionService';
import useDebouncedValue from '../../hooks/useDebouncedValue';
import { SPOTLIGHT } from '../../config/constants';
import { useSearchIndex } from '../../features/spotlight/useSearchIndex';
import { rank } from '../../features/spotlight/fuzzy';
import { readRecent, visibleRecent, type RecentEntry } from '../../features/spotlight/recent';
import { useVisualizers, type SpotlightVisualizer } from '../../features/spotlight/useVisualizers';
import {
  ContestItem, ContinueItem, LessonItem, PersonItem, ProblemItem, SubmissionItem, VisualizerItem,
} from '../../features/spotlight/SpotlightItems';
import type { SearchIndex, SearchIndexLesson, SearchIndexProblem, UserSuggestion } from '../../types';
import { navItemsFor } from './navItems';
import styles from './CommandPalette.module.css';

const LIMIT = { problems: 8, lessons: 5, visualizers: 5, contests: 5, people: 5, submissions: 3, recent: 5 } as const;
const THEME_ACTION = 'Toggle theme';
/** Among equal scores: attempted, then solved, then untried. */
const STATUS_ORDER = { attempted: 0, solved: 1 } as const;
const statusRank = (p: SearchIndexProblem) => (p.status ? STATUS_ORDER[p.status] : 2);
const byStatus = (a: SearchIndexProblem, b: SearchIndexProblem) => statusRank(a) - statusRank(b);
/** Only the title field (index 0) carries highlight ranges worth showing. */
const titleRanges = (hit: { field: number; ranges: [number, number][] }) => (hit.field === 0 ? hit.ranges : undefined);

const lessonPath = (lesson: SearchIndexLesson) =>
  `/learn/${encodeURIComponent(lesson.trackSlug)}/${encodeURIComponent(lesson.slug)}`;

interface Group { key: string; heading: string; score: number; items: ReactNode[] }

export default function CommandPalette({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { isPrivateMode } = useSettings();
  const { toggleTheme } = useTheme();
  const { index, loading } = useSearchIndex(true);
  // Same gate as the /visualizer routes (PrivateRoute).
  const visualizers = useVisualizers(Boolean(user) || !isPrivateMode);
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  // Read once per opening: the palette mounts each time it opens.
  const [recentEntries] = useState<RecentEntry[]>(() => (user ? readRecent(user.id) : []));
  const debounced = useDebouncedValue(query, SPOTLIGHT.PEOPLE_DEBOUNCE_MS);
  // People results are stored with the query they answer, so a stale answer is never shown.
  const [userResult, setUserResult] = useState<{ term: string; items: UserSuggestion[] }>({ term: '', items: [] });
  const term = debounced.trim();

  useEffect(() => {
    // The people endpoint requires a session.
    if (!term || !user) return undefined;
    let cancelled = false;
    submissionService.searchUsers(term).then((data) => { if (!cancelled) setUserResult({ term, items: data }); }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [term, user]);

  const go = (to: string) => {
    onClose();
    navigate(to);
  };

  const live = query.trim();
  const allPages = navItemsFor(user?.role ?? null, { privateMode: isPrivateMode });
  const pages = live ? rank(live, allPages, (p) => [{ text: p.label }]).map((hit) => hit.item) : allPages;
  const showTheme = !live || rank(live, [THEME_ACTION], (text) => [{ text }]).length > 0;
  const groups = live ? typedGroups(live, index, visualizers, user ? userResult : null, go) : openingGroups(user ? index : null, recentEntries, go);

  return (
    <Dialog open title="Search" onClose={onClose} initialFocusRef={inputRef}>
      <Command shouldFilter={false} label="Search" className={styles.command}>
        <div className={styles.inputRow}>
          <MagnifyingGlass size={16} aria-hidden="true" />
          <Command.Input ref={inputRef} value={query} onValueChange={setQuery} placeholder="Search problems, lessons, visualizations, contests, people…" className={styles.input} />
        </div>
        <Command.List className={styles.list}>
          {/* Before the first index arrives, an empty list means "not yet", not "nothing". */}
          <Command.Empty className={styles.empty}>{loading && !index ? 'Searching…' : 'No results'}</Command.Empty>
          {groups.map((group) => (
            <Command.Group key={group.key} heading={group.heading} className={styles.group}>
              {group.items}
            </Command.Group>
          ))}
          {pages.length > 0 && (
            <Command.Group heading="Go to" className={styles.group}>
              {pages.map((item) => {
                const Icon = item.icon;
                return (
                  <Command.Item key={item.key} value={`page-${item.key}`} onSelect={() => go(item.to)} className={styles.item}>
                    <Icon size={16} aria-hidden="true" />
                    <span className={styles.title}>{item.group === 'manage' ? `Manage · ${item.label}` : item.label}</span>
                  </Command.Item>
                );
              })}
            </Command.Group>
          )}
          {showTheme && (
            <Command.Group heading="Actions" className={styles.group}>
              <Command.Item value="action-theme" onSelect={() => { toggleTheme(); onClose(); }} className={styles.item}>
                <CircleHalf size={16} aria-hidden="true" />
                <span className={styles.title}>{THEME_ACTION}</span>
              </Command.Item>
            </Command.Group>
          )}
        </Command.List>
      </Command>
    </Dialog>
  );
}

/** Empty query, signed in: Continue, Recent submissions, Recently opened. Empty groups are left out. */
function openingGroups(index: SearchIndex | null, entries: RecentEntry[], go: (to: string) => void): Group[] {
  if (!index) return [];
  const groups: Group[] = [];
  const cont = index.recent?.continue;
  if (cont) {
    groups.push({ key: 'continue', heading: 'Continue', score: 0, items: [
      <ContinueItem key={cont.id} problem={cont} onSelect={() => go(`/problems/${encodeURIComponent(cont.id)}`)} />,
    ] });
  }
  const submissions = (index.recent?.submissions ?? []).slice(0, LIMIT.submissions);
  if (submissions.length > 0) {
    groups.push({ key: 'submissions', heading: 'Recent submissions', score: 0, items: submissions.map((s) => (
      <SubmissionItem key={s.id} submission={s} onSelect={() => go(`/submissions/${s.id}`)} />
    )) });
  }
  const recent = visibleRecent(entries, index).slice(0, LIMIT.recent)
    .map((entry) => recentItem(entry, index, go)).filter((item) => item !== null);
  if (recent.length > 0) groups.push({ key: 'recent', heading: 'Recently opened', score: 0, items: recent });
  return groups;
}

function recentItem(entry: RecentEntry, index: SearchIndex, go: (to: string) => void): ReactNode | null {
  const value = `recent-${entry.kind}-${entry.id}`;
  switch (entry.kind) {
    case 'problem': {
      const problem = index.problems.find((p) => p.id === entry.id);
      return problem ? <ProblemItem key={value} value={value} problem={problem} onSelect={() => go(`/problems/${encodeURIComponent(problem.id)}`)} /> : null;
    }
    case 'lesson': {
      const lesson = index.lessons.find((l) => l.slug === entry.id);
      return lesson ? <LessonItem key={value} value={value} lesson={lesson} onSelect={() => go(lessonPath(lesson))} /> : null;
    }
    case 'contest': {
      const contest = index.contests.find((c) => String(c.id) === entry.id);
      return contest ? <ContestItem key={value} value={value} contest={contest} onSelect={() => go(`/contests/${contest.id}`)} /> : null;
    }
    default:
      return <PersonItem key={value} value={value} username={entry.id} labelled onSelect={() => go(`/profile/${encodeURIComponent(entry.id)}`)} />;
  }
}

/** Typed query: groups ordered by their best hit's score; People (unscored) last; empty groups left out. */
function typedGroups(
  live: string,
  index: SearchIndex | null,
  visualizers: SpotlightVisualizer[] | null,
  people: { term: string; items: UserSuggestion[] } | null,
  go: (to: string) => void,
): Group[] {
  const groups: Group[] = [];
  if (index) {
    const problems = rank(live, index.problems, (p) => [{ text: p.title }, { text: p.id, isId: true }], byStatus, LIMIT.problems);
    const lessons = rank(live, index.lessons, (l) => [{ text: l.title }, { text: l.trackTitle }], undefined, LIMIT.lessons);
    groups.push(
      { key: 'problems', heading: 'Problems', score: problems[0]?.score ?? 0, items: problems.map((hit) => (
        <ProblemItem key={hit.item.id} value={`problem-${hit.item.id}`} problem={hit.item} ranges={titleRanges(hit)}
          onSelect={() => go(`/problems/${encodeURIComponent(hit.item.id)}`)} />
      )) },
      { key: 'lessons', heading: 'Lessons', score: lessons[0]?.score ?? 0, items: lessons.map((hit) => (
        <LessonItem key={hit.item.slug} value={`lesson-${hit.item.slug}`} lesson={hit.item} ranges={titleRanges(hit)}
          onSelect={() => go(lessonPath(hit.item))} />
      )) },
    );
  }
  if (visualizers) {
    // Name, Thai name, slug words, then tags (e.g. "dp", "ฮีป").
    const hits = rank(live, visualizers, (v) => [
      { text: v.name }, { text: v.nameTh }, { text: v.slug }, ...v.tags.map((text) => ({ text })),
    ], undefined, LIMIT.visualizers);
    groups.push({ key: 'visualizers', heading: 'Visualizations', score: hits[0]?.score ?? 0, items: hits.map((hit) => (
      <VisualizerItem key={hit.item.slug} value={`visualizer-${hit.item.slug}`} visualizer={hit.item} ranges={titleRanges(hit)}
        onSelect={() => go(hit.item.to)} />
    )) });
  }
  if (index) {
    const contests = rank(live, index.contests, (c) => [{ text: c.title }], undefined, LIMIT.contests);
    groups.push({ key: 'contests', heading: 'Contests', score: contests[0]?.score ?? 0, items: contests.map((hit) => (
      <ContestItem key={hit.item.id} value={`contest-${hit.item.id}`} contest={hit.item} ranges={titleRanges(hit)}
        onSelect={() => go(`/contests/${hit.item.id}`)} />
    )) });
  }
  // Stable sort: equal scores keep Problems, Lessons, Visualizations, Contests.
  groups.sort((a, b) => b.score - a.score);
  // Compare with the live query: results for an older query are hidden at once.
  const users = people && people.term === live ? people.items.slice(0, LIMIT.people) : [];
  groups.push({ key: 'people', heading: 'People', score: -Infinity, items: users.map((u) => (
    <PersonItem key={u.id} value={`user-${u.id}`} username={u.username} onSelect={() => go(`/profile/${encodeURIComponent(u.username)}`)} />
  )) });
  return groups.filter((group) => group.items.length > 0);
}
