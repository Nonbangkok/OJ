import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { CommandPaletteProvider } from '../../../components/shell/CommandPaletteContext';
import submissionService from '../../../services/submissionService';
import { useAuth } from '../../../context/AuthContext';
import { useSearchIndex } from '../../../features/spotlight/useSearchIndex';
import { useVisualizers, type SpotlightVisualizer } from '../../../features/spotlight/useVisualizers';
import type { SearchIndex, UserSuggestion } from '../../../types';

jest.mock('../../../services/submissionService', () => ({ __esModule: true, default: { searchUsers: jest.fn() } }));
jest.mock('../../../features/spotlight/useSearchIndex', () => ({ useSearchIndex: jest.fn() }));
jest.mock('../../../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../../features/spotlight/useVisualizers', () => ({ useVisualizers: jest.fn() }));
let mockPrivateMode = false;
jest.mock('../../../context/SettingsContext', () => ({ useSettings: () => ({ isPrivateMode: mockPrivateMode }) }));
const mockToggleTheme = jest.fn();
jest.mock('../../../context/ThemeContext', () => ({ useTheme: () => ({ theme: 'light', toggleTheme: mockToggleTheme }) }));

beforeAll(() => {
  Element.prototype.scrollIntoView = jest.fn();
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
});

const HOUR_AGO = new Date(Date.now() - 3_600_000).toISOString();

const fixtureIndex = (): SearchIndex => ({
  problems: [
    { id: 'hp_seg03', title: 'Segment Tree', difficulty: 5, type: 'header', status: 'attempted' },
    { id: 'lp_bsa01', title: 'Binary Search Answer', difficulty: 3, type: 'standard', status: 'solved' },
    { id: 'hp_vec04_erase', title: 'vector::erase', difficulty: 1, type: 'header', status: null },
    { id: 'lp_apsp01', title: 'All Pairs Shortest Paths', difficulty: 6, type: 'standard', status: null },
    { id: 'lp_sec01', title: 'Secret Sauce', difficulty: 2, type: 'standard', status: null, hidden: true },
  ],
  lessons: [
    { slug: 'binary-search', title: 'Binary Search Basics', trackSlug: 'foundations', trackTitle: 'Foundations', completed: true },
    { slug: 'shortest-paths', title: 'Shortest Paths', trackSlug: 'graphs', trackTitle: 'Graphs', completed: false },
  ],
  contests: [
    { id: 7, title: 'Weekly Round Seven', status: 'running', startTime: HOUR_AGO, endTime: HOUR_AGO },
  ],
  recent: {
    continue: {
      id: 'hp_seg03', title: 'Segment Tree', difficulty: 5, xp: 40,
      bestScore: 60, attempts: 3, lastTriedAt: HOUR_AGO, latestStatus: 'Wrong Answer', caseStatuses: [],
    },
    submissions: [
      { id: 18234, problemId: 'hp_seg03', problemTitle: 'Segment Tree', status: 'Wrong Answer', score: 60, submittedAt: HOUR_AGO },
      { id: 18230, problemId: 'lp_bsa01', problemTitle: 'Binary Search Answer', status: 'Accepted', score: 100, submittedAt: HOUR_AGO },
      { id: 18221, problemId: 'hp_seg03', problemTitle: 'Segment Tree', status: 'Time Limit Exceeded', score: 20, submittedAt: HOUR_AGO },
      { id: 18200, problemId: 'hp_seg03', problemTitle: 'Segment Tree', status: 'Accepted', score: 100, submittedAt: HOUR_AGO },
    ],
  },
});

const fixtureVisualizers: SpotlightVisualizer[] = [
  { slug: 'dijkstra', name: "Dijkstra's algorithm", nameTh: 'ไดค์สตรา', tags: ['graph', 'priority'], to: '/visualizer/dijkstra' },
  { slug: 'binary-heap', name: 'Binary heap', nameTh: 'ฮีปทวิภาค', tags: ['heap', 'fixUp'], to: '/visualizer/binary-heap' },
  { slug: 'knapsack', name: '0/1 knapsack', nameTh: 'เป้ 0/1', tags: ['dp', 'dynamic programming'], to: '/visualizer/knapsack' },
];

const asRole = (role: 'user' | 'staff') =>
  jest.mocked(useAuth).mockReturnValue({ user: { id: 1, username: 'n', role, hasAvatar: false } } as ReturnType<typeof useAuth>);
const asGuest = () => jest.mocked(useAuth).mockReturnValue({ user: null } as ReturnType<typeof useAuth>);

const seedRecent = () => window.localStorage.setItem('oj.spotlight.recent.1', JSON.stringify([
  { kind: 'problem', id: 'lp_bsa01', title: 'Binary Search Answer', at: 4 },
  { kind: 'lesson', id: 'binary-search', title: 'Binary Search Basics', at: 3 },
  { kind: 'problem', id: 'gone_01', title: 'Removed problem', at: 2 },
  { kind: 'user', id: 'carol', title: 'carol', at: 1 },
]));

const renderApp = () => {
  const router = createMemoryRouter(
    [{ path: '*', element: <CommandPaletteProvider><input aria-label="Notes" /><p>page</p></CommandPaletteProvider> }],
    { initialEntries: ['/'] },
  );
  render(<RouterProvider router={router} />);
  return router;
};

const openPalette = () => {
  fireEvent.keyDown(document.body, { key: 'k', ctrlKey: true });
  return screen.getByRole('dialog', { name: 'Search' });
};
const type = (value: string) => fireEvent.change(screen.getByRole('combobox'), { target: { value } });
const headings = () => Array.from(document.querySelectorAll('[cmdk-group-heading]')).map((el) => el.textContent);
const groupOptions = (heading: string) => {
  const group = Array.from(document.querySelectorAll('[cmdk-group]'))
    .find((el) => el.querySelector('[cmdk-group-heading]')?.textContent === heading);
  if (!group) throw new Error(`no group ${heading}`);
  return within(group as HTMLElement).getAllByRole('option');
};

const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => { resolve = r; });
  return { promise, resolve };
};

describe('CommandPalette', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    window.localStorage.clear();
    asRole('user');
    jest.mocked(useSearchIndex).mockReturnValue({ index: fixtureIndex(), loading: false });
    jest.mocked(submissionService.searchUsers).mockResolvedValue([]);
    jest.mocked(useVisualizers).mockImplementation((enabled) => (enabled ? fixtureVisualizers : null));
    mockPrivateMode = false;
  });
  afterEach(() => jest.useRealTimers());

  it('opens with Ctrl+K', () => {
    renderApp();
    expect(openPalette()).toBeInTheDocument();
    expect(screen.getByRole('combobox')).toHaveAttribute('placeholder', 'Search problems, lessons, visualizations, contests, people…');
  });

  it('does not open on / while typing', () => {
    renderApp();
    const input = screen.getByRole('textbox', { name: 'Notes' });
    input.focus();
    expect(fireEvent.keyDown(input, { key: '/' })).toBe(true);
    expect(screen.queryByRole('dialog', { name: 'Search' })).toBeNull();
  });

  it('opening view shows Continue, Recent submissions and Recently opened', () => {
    seedRecent();
    renderApp();
    openPalette();
    expect(headings()).toEqual(['Continue', 'Recent submissions', 'Recently opened', 'Go to', 'Actions']);
    const [cont] = groupOptions('Continue');
    expect(cont).toHaveTextContent('Segment Tree');
    expect(cont).toHaveTextContent('hp_seg03');
    expect(cont).toHaveTextContent('Attempted · 60/100 · 1 hour ago');
    const submissions = groupOptions('Recent submissions');
    expect(submissions).toHaveLength(3);
    expect(submissions[0]).toHaveTextContent('#18234');
    expect(submissions[0]).toHaveTextContent('WRONG · 60');
    const recent = groupOptions('Recently opened');
    expect(recent.map((o) => o.textContent)).toEqual([
      expect.stringContaining('Binary Search Answer'),
      expect.stringContaining('Binary Search Basics'),
      expect.stringContaining('carol'),
    ]);
    expect(recent[2]).toHaveTextContent('Person');
  });

  it('opens a recently opened lesson at its track URL', () => {
    seedRecent();
    const router = renderApp();
    openPalette();
    fireEvent.click(groupOptions('Recently opened')[1]);
    expect(router.state.location.pathname).toBe('/learn/foundations/binary-search');
  });

  it("a guest's opening view has only Go to and Actions", () => {
    asGuest();
    jest.mocked(useSearchIndex).mockReturnValue({ index: null, loading: false });
    seedRecent();
    renderApp();
    openPalette();
    expect(headings()).toEqual(['Go to', 'Actions']);
  });

  it('selecting a recent submission navigates to /submissions/:id', () => {
    const router = renderApp();
    openPalette();
    fireEvent.click(groupOptions('Recent submissions')[1]);
    expect(router.state.location.pathname).toBe('/submissions/18230');
    expect(screen.queryByRole('dialog', { name: 'Search' })).toBeNull();
  });

  it('opens a problem from the index and bolds the matched part', () => {
    const router = renderApp();
    openPalette();
    type('vec');
    const [option] = groupOptions('Problems');
    expect(option).toHaveTextContent('vector::erase');
    expect(option).toHaveTextContent('hp_vec04_erase');
    expect(option.querySelector('mark')).toHaveTextContent(/^vec$/);
    fireEvent.click(option);
    expect(router.state.location.pathname).toBe('/problems/hp_vec04_erase');
  });

  it('typed query ranks a misspelled title first and shows its status', () => {
    renderApp();
    openPalette();
    type('sgement');
    const [first] = groupOptions('Problems');
    expect(first).toHaveTextContent('Segment Tree');
    expect(first).toHaveTextContent('Attempted');
  });

  it('a lesson-title query puts Lessons before Problems', () => {
    renderApp();
    openPalette();
    type('shortest paths');
    const order = headings();
    expect(order.indexOf('Lessons')).toBeGreaterThanOrEqual(0);
    expect(order.indexOf('Lessons')).toBeLessThan(order.indexOf('Problems'));
  });

  it('lesson and contest items show their track, completion and status', () => {
    renderApp();
    openPalette();
    type('binary search basics');
    const [lesson] = groupOptions('Lessons');
    expect(lesson).toHaveTextContent('Foundations');
    expect(lesson).toHaveTextContent('Completed');
    type('weekly round');
    const [contest] = groupOptions('Contests');
    expect(contest).toHaveTextContent('Running');
  });

  it('students can search people', async () => {
    jest.mocked(submissionService.searchUsers).mockResolvedValue([{ id: 2, username: 'alice' }]);
    const router = renderApp();
    openPalette();
    type('al');
    expect(submissionService.searchUsers).not.toHaveBeenCalled();
    await act(async () => { jest.advanceTimersByTime(200); });
    expect(submissionService.searchUsers).toHaveBeenCalledWith('al');
    await screen.findByRole('option', { name: /alice/ });
    const [alice] = groupOptions('People');
    expect(alice).toHaveTextContent('alice');
    expect(alice).not.toHaveTextContent('Person');
    fireEvent.click(alice);
    expect(router.state.location.pathname).toBe('/profile/alice');
  });

  it('does not show a stale people answer', async () => {
    const forAl = deferred<UserSuggestion[]>();
    jest.mocked(submissionService.searchUsers).mockImplementation((term: string) => (
      term === 'al' ? forAl.promise : new Promise(() => undefined)
    ));
    renderApp();
    openPalette();
    type('al');
    await act(async () => { jest.advanceTimersByTime(200); });
    type('bo');
    await act(async () => { jest.advanceTimersByTime(200); });
    await act(async () => { forAl.resolve([{ id: 2, username: 'alice' }]); });
    expect(screen.queryByRole('option', { name: /alice/ })).toBeNull();
  });

  it('does not call the people search for guests', async () => {
    asGuest();
    renderApp();
    openPalette();
    type('rev');
    await act(async () => { jest.advanceTimersByTime(200); });
    expect(submissionService.searchUsers).not.toHaveBeenCalled();
  });

  it('finds a visualization by name and opens its viewer', () => {
    const router = renderApp();
    openPalette();
    type('dijkstra');
    const [option] = groupOptions('Visualizations');
    expect(option).toHaveTextContent("Dijkstra's algorithm");
    expect(option).toHaveTextContent('Visualization · ไดค์สตรา');
    expect(option.querySelector('mark')).toHaveTextContent(/^Dijkstra$/);
    fireEvent.click(option);
    expect(router.state.location.pathname).toBe('/visualizer/dijkstra');
  });

  it('finds a visualization by its Thai name or a tag', () => {
    renderApp();
    openPalette();
    type('ฮีป');
    expect(groupOptions('Visualizations')[0]).toHaveTextContent('Binary heap');
    type('dynamic programming');
    expect(groupOptions('Visualizations')[0]).toHaveTextContent('0/1 knapsack');
  });

  it('shows visualizations to guests in public mode, even without an index', () => {
    asGuest();
    jest.mocked(useSearchIndex).mockReturnValue({ index: null, loading: false });
    renderApp();
    openPalette();
    type('knapsack');
    expect(groupOptions('Visualizations')[0]).toHaveTextContent('0/1 knapsack');
    expect(useVisualizers).toHaveBeenLastCalledWith(true);
  });

  it('hides visualizations from guests in private mode', () => {
    asGuest();
    mockPrivateMode = true;
    jest.mocked(useSearchIndex).mockReturnValue({ index: null, loading: false });
    renderApp();
    openPalette();
    type('knapsack');
    expect(headings()).not.toContain('Visualizations');
    expect(useVisualizers).toHaveBeenLastCalledWith(false);
  });

  it('staff see the Hidden badge', () => {
    asRole('staff');
    renderApp();
    openPalette();
    type('secret');
    const [hidden] = groupOptions('Problems');
    expect(hidden).toHaveTextContent('Secret Sauce');
    expect(hidden).toHaveTextContent('Hidden');
  });

  it('with no index, typed queries still find pages', () => {
    jest.mocked(useSearchIndex).mockReturnValue({ index: null, loading: false });
    jest.mocked(useVisualizers).mockReturnValue(null);
    renderApp();
    openPalette();
    type('prob');
    expect(screen.getByRole('option', { name: 'Problems' })).toBeInTheDocument();
    expect(headings()).toEqual(['Go to']);
  });

  it('shows Searching… instead of No results while the first index loads', () => {
    jest.mocked(useSearchIndex).mockReturnValue({ index: null, loading: true });
    renderApp();
    openPalette();
    type('zzqqxx');
    expect(screen.getByText('Searching…')).toBeInTheDocument();
    expect(screen.queryByText('No results')).toBeNull();
  });

  it('shows No results once the index is held and nothing matches', () => {
    jest.mocked(useSearchIndex).mockReturnValue({ index: fixtureIndex(), loading: true });
    renderApp();
    openPalette();
    type('zzqqxx');
    expect(screen.getByText('No results')).toBeInTheDocument();
    expect(screen.queryByText('Searching…')).toBeNull();
  });

  it('does not open over another open dialog', () => {
    render(<div role="dialog" aria-modal="true" aria-label="Edit contest"><input aria-label="Title" /></div>);
    renderApp();
    fireEvent.keyDown(document.body, { key: 'k', ctrlKey: true });
    expect(screen.queryByRole('dialog', { name: 'Search' })).toBeNull();
  });

  it('toggles the theme', () => {
    renderApp();
    openPalette();
    fireEvent.click(screen.getByRole('option', { name: /toggle theme/i }));
    expect(mockToggleTheme).toHaveBeenCalled();
  });
});
