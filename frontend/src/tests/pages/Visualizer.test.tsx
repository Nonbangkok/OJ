import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AxiosError, type AxiosResponse } from 'axios';
import { Link, MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import VisualizerHome from '../../pages/visualizer/VisualizerHome';
import VisualizerPage from '../../pages/visualizer/VisualizerPage';
import learnService from '../../services/learnService';
import type { LearnLessonResponse } from '../../types';

jest.mock('../../services/learnService', () => {
  const actual = jest.requireActual('../../services/learnService');
  return {
    __esModule: true,
    ...actual,
    default: { getTracks: jest.fn(), getTrack: jest.fn(), getLesson: jest.fn(), setCompleted: jest.fn() },
  };
});

// A second, test-only entry so moving between two slugs can be checked (Review Focus 3):
// the real binary-search module with a different default example.
jest.mock('../../features/visualizer/registry', () => {
  const actual = jest.requireActual('../../features/visualizer/registry');
  const base = actual.findVisualizer('binary-search');
  const extra = {
    ...base,
    slug: 'binary-search-copy',
    name: 'Binary search copy',
    lessonSlug: null,
    load: async () => {
      const mod = (await base.load()).default;
      return { default: { ...mod, examples: [{ name: 'Short', input: '1 2\n2' }, ...mod.examples] } };
    },
  };
  // Fails its first load, as a stale chunk after a deploy would, then loads.
  let flakyCalls = 0;
  const flaky = {
    ...base,
    slug: 'flaky',
    name: 'Flaky',
    lessonSlug: null,
    load: () => {
      flakyCalls += 1;
      return flakyCalls === 1 ? Promise.reject(new Error('chunk failed')) : base.load();
    },
  };
  const list = [...actual.VISUALIZERS, extra, flaky];
  return {
    __esModule: true,
    ...actual,
    findVisualizer: (slug: string) => list.find((e: { slug: string }) => e.slug === slug),
  };
});

type MockUser = { id: number; username: string; role: 'user' | 'staff' | 'admin'; hasAvatar: boolean } | null;
let mockUser: MockUser = { id: 1, username: 'nattapat', role: 'user', hasAvatar: false };
jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: mockUser, isLoading: false, login: jest.fn(), logout: jest.fn() }),
}));

const service = jest.mocked(learnService);

const notFound = () => {
  const error = new AxiosError('Not found', 'ERR_BAD_REQUEST');
  error.response = { status: 404, data: { message: 'Lesson not found.' }, statusText: '', headers: {}, config: {} } as AxiosResponse;
  return error;
};

const lesson = (problems: LearnLessonResponse['problems'] = []): LearnLessonResponse => ({
  lesson: {
    slug: 'binary-search-array', title: 'Binary Search on an Array', summary: null, minutes: 15,
    html: '<p>x</p>', toc: [], updatedAt: '2026-11-20T00:00:00Z', completed: false,
  },
  track: { slug: 'foundations', title: 'Foundations' },
  module: { slug: 'binary-search', title: 'Binary Search', lessonCount: 2, completedCount: 0 },
  previous: null,
  next: null,
  problems,
});

const problem = (over: Partial<LearnLessonResponse['problems'][number]>): LearnLessonResponse['problems'][number] => ({
  position: 1, role: 'practice', available: true, id: 'P0002', title: 'Range Count', difficulty: 900,
  problemType: 'standard', status: null, bestScore: null, caseStatuses: null, ...over,
});

function Where() {
  const location = useLocation();
  return <p data-testid="where">{location.pathname}{location.search}</p>;
}

const renderAt = (path: string) => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="/visualizer" element={<VisualizerHome />} />
      <Route path="/visualizer/:algoSlug" element={<VisualizerPage />} />
      <Route path="*" element={null} />
    </Routes>
    <Link to="/visualizer/binary-search-copy">Go to copy</Link>
    <Where />
  </MemoryRouter>,
);

const openViewer = async (path = '/visualizer/binary-search') => {
  renderAt(path);
  return screen.findByText(/^Step 1\//);
};

beforeEach(() => {
  mockUser = { id: 1, username: 'nattapat', role: 'user', hasAvatar: false };
  Element.prototype.scrollIntoView = jest.fn();
  service.getLesson.mockImplementation(() => new Promise<never>(() => {}));
});

afterEach(() => {
  jest.useRealTimers();
});

describe('VisualizerHome', () => {
  it('lists Binary search under Foundations with a link to its viewer', () => {
    renderAt('/visualizer');
    expect(screen.getByRole('heading', { name: 'Visualizer', level: 1 })).toBeInTheDocument();
    expect(screen.getByText('Watch algorithms run step by step.')).toBeInTheDocument();
    const section = screen.getByRole('region', { name: 'Foundations' });
    // Other entries may also mention binary search (e.g. binary search on the answer); pick the MVP card by its link.
    const hrefs = within(section).getAllByRole('link', { name: /Binary search/ }).map((l) => l.getAttribute('href'));
    expect(hrefs).toContain('/visualizer/binary-search');
  });

  it('filters by Thai name or tag and keeps the query in the URL', () => {
    renderAt('/visualizer');
    const search = screen.getByRole('searchbox', { name: 'Search visualizations' });
    fireEvent.change(search, { target: { value: 'ไบนารี' } });
    expect(screen.getAllByRole('link', { name: /Binary search/ }).map((l) => l.getAttribute('href'))).toContain('/visualizer/binary-search');
    expect(screen.getByTestId('where')).toHaveTextContent('?q=');
    fireEvent.change(search, { target: { value: 'zzz' } });
    expect(screen.getByText('No visualizations match')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Foundations' })).toBeNull();
    expect(screen.getByTestId('where')).toHaveTextContent('/visualizer?q=zzz');
  });

  it('restores the query from the URL', () => {
    renderAt('/visualizer?q=zzz');
    expect(screen.getByRole('searchbox', { name: 'Search visualizations' })).toHaveValue('zzz');
    expect(screen.getByText('No visualizations match')).toBeInTheDocument();
  });
});

describe('VisualizerPage', () => {
  it('renders the first step with highlighted code and steps forward', async () => {
    const { container } = renderAt('/visualizer/binary-search');
    expect(await screen.findByText('Step 1/8')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Binary search', level: 1 })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Visualizer/ })).toHaveAttribute('href', '/visualizer');
    expect(container.querySelectorAll('[data-line][aria-current="true"]').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Step 2/8')).toBeInTheDocument();
    expect(screen.getByText('O(log n)')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'How it works' })).toBeInTheDocument();
  });

  it('steps with the arrow keys on the page but not while typing in the input dialog', async () => {
    await openViewer();
    fireEvent.keyDown(document.body, { key: 'ArrowRight' });
    expect(screen.getByText('Step 2/8')).toBeInTheDocument();
    fireEvent.keyDown(document.body, { key: 'End' });
    expect(screen.getByText('Step 8/8')).toBeInTheDocument();
    fireEvent.keyDown(document.body, { key: 'Home' });
    expect(screen.getByText('Step 1/8')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Edit input' }));
    const textarea = await screen.findByRole('textbox', { name: 'Input' });
    fireEvent.keyDown(textarea, { key: 'ArrowRight' });
    fireEvent.keyDown(textarea, { key: ' ' });
    expect(screen.getByText('Step 1/8')).toBeInTheDocument();
    // The modal hides the page from the accessibility tree, hence `hidden`.
    expect(screen.getByRole('button', { name: 'Play', hidden: true })).toBeInTheDocument();
  });

  it('toggles play with Space from the page', async () => {
    await openViewer();
    jest.useFakeTimers();
    fireEvent.keyDown(document.body, { key: ' ' });
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument();
    fireEvent.keyDown(document.body, { key: ' ' });
    expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument();
    expect(screen.getByText('Step 1/8')).toBeInTheDocument();
  });

  it('toggles play exactly once with Space on a focused player button, without pressing it', async () => {
    await openViewer();
    jest.useFakeTimers();
    const next = screen.getByRole('button', { name: 'Next' });
    next.focus();
    // false = default prevented, so the browser does not also activate the focused button.
    expect(fireEvent.keyDown(next, { key: ' ' })).toBe(false);
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument();
    expect(screen.getByText('Step 1/8')).toBeInTheDocument();
  });

  it('ignores auto-repeated Space, so holding it does not flicker play and pause', async () => {
    await openViewer();
    jest.useFakeTimers();
    fireEvent.keyDown(document.body, { key: ' ' });
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument();
    // Still prevented, so the page does not scroll while Space is held.
    for (let i = 0; i < 3; i += 1) {
      expect(fireEvent.keyDown(document.body, { key: ' ', repeat: true })).toBe(false);
      expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument();
    }
  });

  it('prevents the keyup Space on a player button, so Firefox does not click it a second time', async () => {
    await openViewer();
    jest.useFakeTimers();
    const last = screen.getByRole('button', { name: 'Last' });
    last.focus();
    expect(fireEvent.keyDown(last, { key: ' ' })).toBe(false);
    expect(fireEvent.keyUp(last, { key: ' ' })).toBe(false);
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument();
    expect(screen.getByText('Step 1/8')).toBeInTheDocument();
    // Other controls keep their native keyup activation.
    const edit = screen.getByRole('button', { name: 'Edit input' });
    expect(fireEvent.keyUp(edit, { key: ' ' })).toBe(true);
  });

  it('pauses autoplay when Edit input opens', async () => {
    await openViewer();
    jest.useFakeTimers();
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    act(() => { jest.advanceTimersByTime(900); });
    expect(screen.getByText('Step 2/8')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Edit input' }));
    act(() => { jest.advanceTimersByTime(5000); });
    expect(screen.getByText('Step 2/8')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument();
    act(() => { jest.advanceTimersByTime(5000); });
    expect(screen.getByText('Step 2/8')).toBeInTheDocument();
  });

  it('toggles play with Space on the scrubber', async () => {
    await openViewer();
    jest.useFakeTimers();
    expect(fireEvent.keyDown(screen.getByRole('slider', { name: 'Step' }), { key: ' ' })).toBe(false);
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument();
  });

  it('leaves Space to other controls: Edit input opens the dialog and play does not toggle', async () => {
    await openViewer();
    const edit = screen.getByRole('button', { name: 'Edit input' });
    edit.focus();
    expect(fireEvent.keyDown(edit, { key: ' ' })).toBe(true);
    // jsdom does not synthesize the native Space activation; the browser would click on keyup.
    fireEvent.keyUp(edit, { key: ' ' });
    fireEvent.click(edit);
    expect(await screen.findByRole('textbox', { name: 'Input' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Play', hidden: true })).toBeInTheDocument();
    expect(screen.getByText('Step 1/8')).toBeInTheDocument();
  });

  it('names the code and variables panels once, by their section titles', async () => {
    await openViewer();
    const code = screen.getByRole('region', { name: 'Code' });
    expect(code).not.toHaveAttribute('aria-label');
    expect(document.getElementById(code.getAttribute('aria-labelledby') as string)?.tagName).toBe('SUMMARY');
    const vars = screen.getByLabelText('Variables', { selector: 'dl' });
    expect(vars).not.toHaveAttribute('aria-label');
    expect(document.getElementById(vars.getAttribute('aria-labelledby') as string)?.tagName).toBe('SUMMARY');
  });

  it('offers a retry when the algorithm code fails to load', async () => {
    renderAt('/visualizer/flaky');
    expect(await screen.findByText('Could not load this visualization.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Step 1/8')).toBeInTheDocument();
    expect(screen.queryByText('Could not load this visualization.')).toBeNull();
  });

  it('ignores the arrow keys while typing in an input field', async () => {
    await openViewer();
    const field = document.createElement('input');
    document.body.appendChild(field);
    fireEvent.keyDown(field, { key: 'ArrowRight' });
    expect(screen.getByText('Step 1/8')).toBeInTheDocument();
    field.remove();
  });

  it('keeps the old trace on invalid input and resets to step 1 on valid input', async () => {
    await openViewer();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Step 2/8')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Edit input' }));
    const textarea = await screen.findByRole('textbox', { name: 'Input' });
    fireEvent.change(textarea, { target: { value: '5 3 1\nabc' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('textbox', { name: 'Input' })).toBeNull());
    expect(screen.getByText('Step 2/8')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Edit input' }));
    fireEvent.change(await screen.findByRole('textbox', { name: 'Input' }), { target: { value: '1 2\n2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(await screen.findByText('Step 1/6')).toBeInTheDocument();
  });

  it('stops autoplay and resets to step 1 when new input is applied', async () => {
    await openViewer();
    jest.useFakeTimers();
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    act(() => { jest.advanceTimersByTime(2000); });
    expect(screen.queryByText('Step 1/8')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Edit input' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Input' }), { target: { value: '1 2\n2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(screen.getByText('Step 1/6')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument();
    act(() => { jest.advanceTimersByTime(5000); });
    expect(screen.getByText('Step 1/6')).toBeInTheDocument();
  });

  it('loads a prepared example from the Examples menu', async () => {
    await openViewer();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('button', { name: 'Examples' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'x is past the end' }));
    // 1 3 5 7, x = 100: the start, two halvings of [0, 4) (two steps each), then the return.
    expect(await screen.findByText('Step 1/6')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit input' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Edit input' }));
    expect(await screen.findByRole('textbox', { name: 'Input' })).toHaveValue('1 3 5 7\n100');
  });

  it('links the lesson and its practice problems when the lesson loads', async () => {
    service.getLesson.mockResolvedValue(lesson([
      problem({}),
      problem({ position: 2, available: false, id: null, title: null, difficulty: null }),
    ]));
    await openViewer();
    const link = await screen.findByRole('link', { name: 'Lesson: Binary Search on an Array' });
    expect(link).toHaveAttribute('href', '/learn/foundations/binary-search-array');
    expect(service.getLesson).toHaveBeenCalledWith('binary-search-array');

    fireEvent.click(screen.getByRole('button', { name: 'Practice (1)' }));
    const menu = screen.getByRole('menu');
    expect(within(menu).getAllByRole('menuitem')).toHaveLength(1);
    fireEvent.click(within(menu).getByRole('menuitem', { name: /Range Count/ }));
    expect(screen.getByTestId('where')).toHaveTextContent('/problems/P0002');
  });

  it('shows staff the unavailable problems disabled with their reason', async () => {
    mockUser = { id: 2, username: 'pim', role: 'staff', hasAvatar: false };
    service.getLesson.mockResolvedValue(lesson([
      problem({}),
      problem({ position: 2, available: false, unavailableReason: 'in_contest', id: 'P0009', title: 'Secret' }),
    ]));
    await openViewer();
    fireEvent.click(await screen.findByRole('button', { name: 'Practice (1)' }));
    const secret = screen.getByRole('menuitem', { name: /Secret/ });
    expect(secret).toHaveAttribute('aria-disabled', 'true');
    expect(secret).toHaveTextContent('In a contest');
  });

  it('hides the lesson links when the lesson cannot be loaded', async () => {
    service.getLesson.mockRejectedValue(notFound());
    await openViewer();
    await waitFor(() => expect(service.getLesson).toHaveBeenCalled());
    await act(async () => {});
    expect(screen.queryByRole('link', { name: /^Lesson:/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Practice/ })).toBeNull();
    expect(screen.getByText('Step 1/8')).toBeInTheDocument();
  });

  it('renders the not-found page for an unknown slug', () => {
    renderAt('/visualizer/nope');
    expect(screen.getByRole('heading', { name: /page not found/i })).toBeInTheDocument();
  });

  it('resets input, options, steps and index when moving to another algorithm', async () => {
    await openViewer();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Step 3/8')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'Go to copy' }));
    expect(await screen.findByText('Step 1/6')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Binary search copy', level: 1 })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Edit input' }));
    expect(await screen.findByRole('textbox', { name: 'Input' })).toHaveValue('1 2\n2');
  });

  it('shows the 8-direction arrays in the code panel after applying neighbours = 8', async () => {
    await openViewer('/visualizer/bfs-grid');
    expect(document.body.textContent).toContain('dr[4] = {-1, 1, 0, 0}');
    fireEvent.click(screen.getByRole('button', { name: 'Edit input' }));
    fireEvent.change(await screen.findByRole('combobox', { name: 'Neighbours' }), { target: { value: '8' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    await waitFor(() => expect(document.body.textContent).toContain('dr[8] = {-1, -1, -1, 0, 0, 1, 1, 1}'));
    expect(document.body.textContent).toContain('dc[8] = {-1, 0, 1, -1, 1, -1, 0, 1}');
    expect(document.body.textContent).not.toContain('dr[4]');
  });
});
