import problemService from '../services/problemService';
import learnService from '../services/learnService';
import homeService from '../services/homeService';
import { WARM_TTL_MS } from '../services/readCache';
import { warmPublicProblemList } from './problemListLoaders';
import { Home, LessonPage, LearnHome, ProblemDetail, Problems, TrackPage, VisualizerPage } from './lazyPages';

/**
 * Start a page's reads and code before the page asks for them (services/readCache).
 *
 * Called with the URL (path and query) being opened: at boot for the first page (so its data
 * travels beside /me instead of after it), and when a link is hovered, focused
 * or touched (so a click finds the data on its way). Only cheap, idempotent
 * GETs the page makes anyway are warmed; a path this does not know is ignored.
 */
export function warmPath(href: string): void {
  const url = new URL(href, window.location.origin);
  const parts = url.pathname.split('/').filter(Boolean).map((part) => {
    try { return decodeURIComponent(part); } catch { return part; }
  });
  const [first, second, third, fourth] = parts;

  if (parts.length === 0) {
    // A guest's Home makes no such read; their warm request just answers 401, unused.
    void Home.preload();
    homeService.getHome.warm();
  } else if (first === 'problems' && parts.length === 1) {
    void Problems.preload();
    warmPublicProblemList(url);
    problemService.getCategoryCounts.warm();
    problemService.getFilterOptions.warm();
    problemService.getStatusCounts.warm({});
  } else if (first === 'problems' && parts.length === 2) {
    void ProblemDetail.preload();
    problemService.getDetails.warm(second);
    learnService.getProblemLessons.warm(second);
  } else if (first === 'contests' && third === 'problems' && parts.length === 4) {
    void ProblemDetail.preload();
    problemService.getContestProblemDetails.warm(second, fourth);
  } else if (first === 'learn' && parts.length === 1) {
    void LearnHome.preload();
    learnService.getTracks.warm();
  } else if (first === 'learn' && parts.length === 2) {
    void TrackPage.preload();
    learnService.getTrack.warm(second);
  } else if (first === 'learn' && parts.length === 3) {
    void LessonPage.preload();
    learnService.getLesson.warm(third);
  } else if (first === 'visualizer' && parts.length === 2) {
    void VisualizerPage.preload();
    void import('../features/visualizer/registry').then(({ findVisualizer }) => {
      const lessonSlug = findVisualizer(second)?.lessonSlug;
      if (lessonSlug) learnService.getLessonLinks.warm(lessonSlug);
    }, () => { /* The page loads it again and reports a failure itself. */ });
  }
}

/** How long a pointer must rest on a link before its page is warmed (skips links merely crossed). */
const HOVER_DELAY_MS = 60;
/**
 * At most this many distinct link warms a minute. Each costs a request or two
 * from the viewer's API budget (the general rate limit: 1000 per 15 min), so
 * running the pointer down a long list must not spend it; a click past the cap
 * just loads as before. A link warmed within WARM_TTL_MS (hover, then the
 * click's focus) is not counted again; the reads themselves dedupe.
 */
export const LINK_WARM_LIMIT = 20;
const LINK_WARM_WINDOW_MS = 60_000;

const sameOriginPath = (target: EventTarget | null): string | null => {
  const anchor = target instanceof Element ? target.closest('a[href]') : null;
  if (!(anchor instanceof HTMLAnchorElement) || anchor.target === '_blank' || anchor.hasAttribute('download')) return null;
  const url = new URL(anchor.href, window.location.href);
  if (url.origin !== window.location.origin || url.pathname === window.location.pathname) return null;
  return url.pathname + url.search;
};

/**
 * Warm the page behind any in-app link the viewer is about to open: on hover
 * (after a short rest), keyboard focus or touch start, within LINK_WARM_LIMIT
 * a minute. One delegated listener per event; returns the cleanup.
 */
export function installLinkWarming(root: Document = document, now: () => number = Date.now): () => void {
  let timer: number | undefined;
  let hovered: string | null = null;
  let recent: Array<{ path: string; at: number }> = [];

  const warm = (path: string) => {
    const at = now();
    recent = recent.filter((entry) => at - entry.at < LINK_WARM_WINDOW_MS);
    // Already counted: warm again for free (a no-op while its answer is still held).
    if (!recent.some((entry) => entry.path === path && at - entry.at < WARM_TTL_MS)) {
      if (recent.length >= LINK_WARM_LIMIT) return;
      recent.push({ path, at });
    }
    warmPath(path);
  };
  const onOver = (event: Event) => {
    const path = sameOriginPath(event.target);
    if (path === hovered) return;
    window.clearTimeout(timer);
    hovered = path;
    if (path) timer = window.setTimeout(() => warm(path), HOVER_DELAY_MS);
  };
  const onFocusOrTouch = (event: Event) => {
    const path = sameOriginPath(event.target);
    if (path) warm(path);
  };

  root.addEventListener('mouseover', onOver, { passive: true });
  root.addEventListener('focusin', onFocusOrTouch, { passive: true });
  root.addEventListener('touchstart', onFocusOrTouch, { passive: true });
  return () => {
    window.clearTimeout(timer);
    root.removeEventListener('mouseover', onOver);
    root.removeEventListener('focusin', onFocusOrTouch);
    root.removeEventListener('touchstart', onFocusOrTouch);
  };
}
