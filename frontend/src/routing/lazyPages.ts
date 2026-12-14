import { createElement, lazy, useState, type ComponentProps, type ComponentType } from 'react';

/**
 * Route pages, each in its own chunk. The app shell and the router stay in the
 * entry bundle; a page's code (and libraries only it uses: recharts, the
 * statement editor, highlight.js, the visualizer catalog) loads when the page
 * is first needed. `preload()` starts that load early: the problem-list loader
 * calls it so its data and its code arrive together, `routing/warmRoutes`
 * calls it at boot and on link hover, and `prefetchPages` warms the common
 * pages once the browser is idle, so ordinary navigation never waits for a chunk.
 *
 * A page whose chunk has already loaded renders its component directly. Through
 * `React.lazy` it would suspend once anyway (lazy must await the promise), and on
 * a first load a shown Suspense fallback holds the page back for React's reveal
 * throttle (~300 ms) even though nothing is left to load.
 */
type AnyComponent = ComponentType<any>;
type Loader<T extends AnyComponent> = () => Promise<{ default: T }>;
export type LazyPage<T extends AnyComponent> = ComponentType<ComponentProps<T>> & { preload: () => Promise<unknown> };

function lazyPage<T extends AnyComponent>(load: Loader<T>): LazyPage<T> {
  let pending: Promise<{ default: T }> | null = null;
  let loaded: T | null = null;
  const once = () => {
    // A failed load (network blip) may be retried by the next caller.
    pending ??= load().then(
      (module) => { loaded = module.default; return module; },
      (err: unknown) => { pending = null; throw err; },
    );
    return pending;
  };
  const Lazy = lazy(once);
  function Page(props: ComponentProps<T>) {
    // Chosen once per mounted page, so finishing the load never swaps (and remounts) it.
    const [Ready] = useState<T | null>(() => loaded);
    return createElement(Ready ?? Lazy, props);
  }
  return Object.assign(Page, { preload: once });
}

// Practice
export const Home = lazyPage(() => import('../pages/home/Home'));
export const Problems = lazyPage(() => import('../pages/problem/Problems'));
export const ProblemDetail = lazyPage(() => import('../pages/problem/ProblemDetail'));
export const Scoreboard = lazyPage(() => import('../pages/scoreboard/Scoreboard'));
export const Submissions = lazyPage(() => import('../pages/submission/Submissions'));
export const SubmissionDetailPage = lazyPage(() => import('../pages/submission/SubmissionDetailPage'));
export const UserProfile = lazyPage(() => import('../pages/user/UserProfile'));
export const Login = lazyPage(() => import('../pages/auth/Login'));
export const Register = lazyPage(() => import('../pages/auth/Register'));

// Learn and the visualizer
export const LearnHome = lazyPage(() => import('../pages/learn/LearnHome'));
export const TrackPage = lazyPage(() => import('../pages/learn/TrackPage'));
export const LessonPage = lazyPage(() => import('../pages/learn/LessonPage'));
// The visualizer catalog (illustrations, Thai copy) is large; it is never prefetched.
export const VisualizerHome = lazyPage(() => import('../pages/visualizer/VisualizerHome'));
export const VisualizerPage = lazyPage(() => import('../pages/visualizer/VisualizerPage'));

// Contests
export const Contests = lazyPage(() => import('../pages/contest/Contests'));
export const ContestDetail = lazyPage(() => import('../pages/contest/ContestDetail'));
export const ContestProblems = lazyPage(() => import('../pages/contest/ContestProblems'));
export const ContestSubmissions = lazyPage(() => import('../pages/contest/ContestSubmissions'));
export const ContestScoreboard = lazyPage(() => import('../pages/contest/ContestScoreboard'));

// Manage (staff and admin)
export const Admin = lazyPage(() => import('../pages/admin/Admin'));
export const UserManagement = lazyPage(() => import('../features/admin/users/UserManagement'));
export const ProblemManagement = lazyPage(() => import('../features/admin/problems/ProblemManagement'));
export const ContestManagement = lazyPage(() => import('../features/admin/contests/ContestManagement'));
export const Settings = lazyPage(() => import('../features/admin/settings/Settings'));
export const AnalysisPage = lazyPage(() => import('../features/admin/analysis/AnalysisPage'));
export const ProblemEditPage = lazyPage(() => import('../features/admin/problems/ProblemEditPage'));
export const ContestEditPage = lazyPage(() => import('../features/admin/contests/ContestEditPage'));
export const ProblemAuthoring = lazyPage(() => import('../features/admin/authoring/ProblemAuthoring'));
export const LessonsAdminPage = lazyPage(() => import('../features/admin/lessons/LessonsAdminPage'));

const loadDraftWorkspace = () => import('../features/admin/authoring/DraftWorkspace');
export const DraftMetadata = lazyPage(() => loadDraftWorkspace().then((m) => ({ default: m.DraftMetadata })));
export const DraftStatement = lazyPage(() => loadDraftWorkspace().then((m) => ({ default: m.DraftStatement })));
export const DraftSolution = lazyPage(() => loadDraftWorkspace().then((m) => ({ default: m.DraftSolution })));
export const DraftHeaderFiles = lazyPage(() => loadDraftWorkspace().then((m) => ({ default: m.DraftHeaderFiles })));
export const DraftTestcases = lazyPage(() => loadDraftWorkspace().then((m) => ({ default: m.DraftTestcases })));
export const DraftGenerator = lazyPage(() => loadDraftWorkspace().then((m) => ({ default: m.DraftGenerator })));
export const DraftVerify = lazyPage(() => loadDraftWorkspace().then((m) => ({ default: m.DraftVerify })));
export const DraftJobs = lazyPage(() => loadDraftWorkspace().then((m) => ({ default: m.DraftJobs })));
export const DraftAiDocs = lazyPage(() => loadDraftWorkspace().then((m) => ({ default: m.DraftAiDocs })));

/** Pages most visits reach within a click or two. */
const COMMON_PAGES = [
  Home, Problems, ProblemDetail, Submissions, SubmissionDetailPage, Scoreboard,
  LearnHome, TrackPage, LessonPage, Contests, UserProfile,
];
/** The Manage pages staff use day to day (Analysis, with its chart library, is left on demand). */
const STAFF_PAGES = [Admin, ProblemManagement, ProblemEditPage, ContestManagement, ContestEditPage, UserManagement];

const PREFETCH_FALLBACK_MS = 2000;

/**
 * Loads the common pages' chunks once the browser is idle, one after another
 * so they never compete with the current page's own requests. Returns a cancel
 * function for an effect cleanup.
 */
export function prefetchPages({ staff }: { staff: boolean }): () => void {
  const queue: Array<{ preload: () => Promise<unknown> }> = [...COMMON_PAGES, ...(staff ? STAFF_PAGES : [])];
  let cancelled = false;
  const next = () => {
    const page = queue.shift();
    if (cancelled || !page) return;
    page.preload().then(next, next);
  };
  if (typeof window.requestIdleCallback === 'function') {
    const handle = window.requestIdleCallback(next, { timeout: PREFETCH_FALLBACK_MS * 2 });
    return () => { cancelled = true; window.cancelIdleCallback(handle); };
  }
  const timer = window.setTimeout(next, PREFETCH_FALLBACK_MS);
  return () => { cancelled = true; window.clearTimeout(timer); };
}
