import problemService from '../../services/problemService';
import learnService from '../../services/learnService';
import homeService from '../../services/homeService';
import * as pages from '../../routing/lazyPages';
import { installLinkWarming, LINK_WARM_LIMIT, warmPath } from '../../routing/warmRoutes';
import { loadPublicProblemListSpan } from '../../routing/problemListLoaders';

jest.mock('../../services/problemService');
jest.mock('../../services/learnService');
jest.mock('../../services/homeService');
jest.mock('../../routing/lazyPages', () => {
  const page = () => ({ preload: jest.fn(() => Promise.resolve()) });
  return {
    Home: page(), Problems: page(), ProblemDetail: page(), LearnHome: page(), TrackPage: page(), LessonPage: page(), VisualizerPage: page(),
  };
});

const problems = jest.mocked(problemService);
const learn = jest.mocked(learnService);

beforeEach(() => { jest.clearAllMocks(); });

describe('warmPath', () => {
  it('warms a problem and its lesson links, decoding the id', () => {
    warmPath('/problems/apple%20baskets');
    expect(problems.getDetails.warm).toHaveBeenCalledWith('apple baskets');
    expect(learn.getProblemLessons.warm).toHaveBeenCalledWith('apple baskets');
    expect(pages.ProblemDetail.preload).toHaveBeenCalled();
  });

  it('warms the problem list: exactly the loader\'s first page, and the side reads', async () => {
    const href = '/problems?category=dp&sort=title';
    warmPath(href);
    problems.getProblemsPage.mockResolvedValue({ problems: [], nextCursor: null, hasMore: false });
    await loadPublicProblemListSpan(new URL(href, window.location.origin));
    expect(problems.getProblemsPage.warm.mock.calls).toEqual([problems.getProblemsPage.mock.calls[0]]);
    expect(problems.getCategoryCounts.warm).toHaveBeenCalled();
    expect(problems.getFilterOptions.warm).toHaveBeenCalled();
    expect(problems.getStatusCounts.warm).toHaveBeenCalledWith({});
    expect(problems.getDetails.warm).not.toHaveBeenCalled();
  });

  it('warms a contest problem', () => {
    warmPath('/contests/7/problems/A1');
    expect(problems.getContestProblemDetails.warm).toHaveBeenCalledWith('7', 'A1');
  });

  it('warms the learn home, a track and a lesson', () => {
    warmPath('/learn');
    warmPath('/learn/foundations');
    warmPath('/learn/foundations/two-pointers');
    expect(learn.getTracks.warm).toHaveBeenCalled();
    expect(learn.getTrack.warm).toHaveBeenCalledWith('foundations');
    expect(learn.getLesson.warm).toHaveBeenCalledWith('two-pointers');
  });

  it('warms the signed-in Home summary', () => {
    warmPath('/');
    expect(jest.mocked(homeService).getHome.warm).toHaveBeenCalled();
  });

  it('ignores paths it does not know', () => {
    warmPath('/admin/users');
    warmPath('/problems/a/b');
    for (const read of [problems.getDetails, learn.getLesson, learn.getTrack, learn.getTracks]) {
      expect(read.warm).not.toHaveBeenCalled();
    }
  });
});

describe('installLinkWarming', () => {
  let cleanup: () => void;
  const link = (href: string, attrs: Record<string, string> = {}) => {
    const a = document.createElement('a');
    a.href = href;
    for (const [name, value] of Object.entries(attrs)) a.setAttribute(name, value);
    a.innerHTML = '<span>go</span>';
    document.body.appendChild(a);
    return a;
  };

  let clock = 0;
  beforeEach(() => {
    jest.useFakeTimers();
    document.body.innerHTML = '';
    clock = 0;
    cleanup = installLinkWarming(document, () => clock);
  });
  afterEach(() => {
    cleanup();
    jest.useRealTimers();
  });

  it('warms a hovered in-app link after a short rest, not one merely crossed', () => {
    const a = link('/learn/foundations');
    const b = link('/learn/graphs');
    a.firstChild?.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    jest.advanceTimersByTime(20);
    b.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    jest.advanceTimersByTime(100);
    expect(learn.getTrack.warm).toHaveBeenCalledTimes(1);
    expect(learn.getTrack.warm).toHaveBeenCalledWith('graphs');
  });

  it('warms at once on focus and touch', () => {
    link('/problems/A').dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    link('/problems/B').dispatchEvent(new Event('touchstart', { bubbles: true }));
    expect(problems.getDetails.warm.mock.calls).toEqual([['A'], ['B']]);
  });

  it('leaves other sites, new tabs, downloads and the current page alone', () => {
    for (const a of [
      link('https://example.com/problems/A'),
      link('/problems/A', { target: '_blank' }),
      link('/problems/A', { download: '' }),
      link(window.location.pathname),
    ]) a.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    expect(problems.getDetails.warm).not.toHaveBeenCalled();
  });

  it('counts the same link once within the warm TTL (hover, then the click\'s focus)', () => {
    const a = link('/problems/A');
    a.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    jest.advanceTimersByTime(100);
    a.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    for (let i = 1; i < LINK_WARM_LIMIT; i += 1) {
      link(`/problems/Q${i}`).dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    }
    // A counted once, so all LINK_WARM_LIMIT - 1 others fit; the reads dedupe A's second warm.
    expect(problems.getDetails.warm).toHaveBeenCalledTimes(LINK_WARM_LIMIT + 1);
    link('/problems/over').dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    expect(problems.getDetails.warm).not.toHaveBeenCalledWith('over');
  });

  it('warms at most LINK_WARM_LIMIT links a minute', () => {
    const focus = (id: number) => link(`/problems/P${id}`).dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    for (let i = 0; i <= LINK_WARM_LIMIT; i += 1) focus(i);
    expect(problems.getDetails.warm).toHaveBeenCalledTimes(LINK_WARM_LIMIT);
    clock += 60_000;
    focus(99);
    expect(problems.getDetails.warm).toHaveBeenLastCalledWith('P99');
  });

  it('stops listening once cleaned up', () => {
    cleanup();
    link('/problems/A').dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    expect(problems.getDetails.warm).not.toHaveBeenCalled();
    cleanup = () => undefined;
  });
});
