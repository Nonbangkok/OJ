import type { LoaderFunctionArgs } from 'react-router-dom';
import problemService, { type ProblemListQuery } from '../services/problemService';
import adminService from '../services/adminService';
import { PROBLEMS_PAGE, ADMIN_PROBLEMS_PAGE } from '../config/constants';
import type {
  AdminProblemsPageResponse,
  AdminProblemsQuery,
  ProblemSummary,
  ProblemsWithStatsPageResponse,
} from '../types';

const MAX_RESTORE_PAGES = 500;
const MAX_REQUEST_LIMIT = 100;

export interface ProblemListSpan<T> {
  queryKey: string;
  problems: T[];
  nextCursor: string | null;
  hasMore: boolean;
  /** Query-level metadata comes from the latest page response. */
  pageMetadata?: Omit<AdminProblemsPageResponse, 'problems' | 'nextCursor' | 'hasMore'>;
}

export interface PublicProblemListFilters {
  /** The viewer's progress bucket; '' for none. Never set for guests. */
  status?: string;
  search: string;
  category: string;
  author: string;
  collection: string;
  /** 'standard' | 'header'; '' for both. */
  type?: string;
  difficultyMin: string;
  difficultyMax: string;
  sort: string;
}

export interface AdminProblemListFilters {
  search: string;
  collection: string;
  visibility: string;
  author: string;
  /** 'attention' | 'hidden' | 'in_contest' | 'header'; '' or 'all' for every problem. */
  view?: string;
  /** A DIFFICULTY_BANDS value such as '1200-1500'. */
  difficulty?: string;
  /** Comma-separated categories. */
  category?: string;
  type?: string;
  sort?: string;
  order?: string;
}

const ADMIN_VIEWS = ['attention', 'hidden', 'in_contest', 'header'] as const;
const ADMIN_SORTS = ['id', 'title', 'difficulty', 'tests'] as const;

const requestedPages = (params: URLSearchParams): number => {
  const raw = Number(params.get('pages') || 1);
  return Number.isSafeInteger(raw) && raw > 0 ? Math.min(raw, MAX_RESTORE_PAGES) : 1;
};

/** One page request of a walk: `missing` rows still wanted, after `cursor`. */
const pageQuery = <Q extends { limit?: number; cursor?: string | null }>(query: Q, missing: number, cursor: string | null): Q =>
  ({ ...query, limit: Math.min(MAX_REQUEST_LIMIT, missing), ...(cursor ? { cursor } : {}) });

const walkProblemPages = async <T, Q extends { limit?: number; cursor?: string | null }>(
  fetchPage: (query: Q) => Promise<{ problems: T[]; nextCursor: string | null; hasMore: boolean }>,
  query: Q,
  targetCount: number,
): Promise<{ problems: T[]; nextCursor: string | null; hasMore: boolean }> => {
  const problems: T[] = [];
  const visited = new Set<string>();
  let cursor: string | null = null;
  let hasMore = true;
  while (problems.length < targetCount && hasMore) {
    const page = await fetchPage(pageQuery(query, targetCount - problems.length, cursor));
    problems.push(...page.problems);
    hasMore = page.hasMore;
    if (!hasMore) {
      cursor = null;
      break;
    }
    if (!page.nextCursor || visited.has(page.nextCursor)) {
      throw new Error('Problem list pagination returned an invalid cursor.');
    }
    visited.add(page.nextCursor);
    cursor = page.nextCursor;
  }
  return { problems, nextCursor: hasMore ? cursor : null, hasMore };
};

const PROBLEM_STATUSES = ['solved', 'attempted', 'unsolved'] as const;
type ProblemStatus = typeof PROBLEM_STATUSES[number];
const isProblemStatus = (value: string | undefined): value is ProblemStatus =>
  (PROBLEM_STATUSES as readonly string[]).includes(value ?? '');

export const buildPublicProblemListQuery = ({
  status, search, category, author, collection, type, difficultyMin, difficultyMax, sort,
}: PublicProblemListFilters): ProblemListQuery => {
  const trimmedSearch = search.trim();
  const trimmedAuthor = author.trim();
  return {
    ...(isProblemStatus(status) ? { status } : {}),
    ...(trimmedSearch ? { search: trimmedSearch } : {}),
    ...(category ? { category } : {}),
    ...(trimmedAuthor ? { author: trimmedAuthor } : {}),
    ...(collection ? { collection: collection === 'none' ? 'none' : Number(collection) } : {}),
    ...(type === 'standard' || type === 'header' ? { type } : {}),
    // The API takes multiples of 100 only; round inward so an old link (…1599) still works.
    ...(difficultyMin !== '' && Number.isFinite(Number(difficultyMin)) ? { difficultyMin: Math.ceil(Number(difficultyMin) / 100) * 100 } : {}),
    ...(difficultyMax !== '' && Number.isFinite(Number(difficultyMax)) ? { difficultyMax: Math.floor(Number(difficultyMax) / 100) * 100 } : {}),
    ...(sort === 'difficulty-asc' || sort === 'difficulty-desc'
      ? { sort: 'difficulty', order: sort === 'difficulty-asc' ? 'asc' : 'desc' }
      : {}),
  };
};

export const buildAdminProblemListQuery = ({
  search, collection, visibility, author, view = '', difficulty = '', category = '', type = '', sort = '', order = '',
}: AdminProblemListFilters): AdminProblemsQuery => {
  const trimmedSearch = search.trim();
  const [min, max] = difficulty.split('-').map(Number);
  const sortKey = (ADMIN_SORTS as readonly string[]).includes(sort) && sort !== 'id' ? sort as AdminProblemsQuery['sort'] : undefined;
  return {
    ...(trimmedSearch ? { search: trimmedSearch } : {}),
    ...(collection !== 'all' ? { collection: collection === 'none' ? 'none' : Number(collection) } : {}),
    ...(visibility === 'visible' || visibility === 'hidden' ? { visibility } : {}),
    ...(author !== 'all' ? { author } : {}),
    ...((ADMIN_VIEWS as readonly string[]).includes(view) ? { view: view as AdminProblemsQuery['view'] } : {}),
    // The API takes multiples of 100 only.
    ...(Number.isFinite(min) && Number.isFinite(max) && min % 100 === 0 && max % 100 === 0 ? { difficultyMin: min, difficultyMax: max } : {}),
    ...(category ? { category } : {}),
    ...(type === 'standard' || type === 'header' ? { type } : {}),
    ...(sortKey ? { sort: sortKey, order: order === 'desc' ? 'desc' as const : 'asc' as const } : {}),
  };
};

export const publicProblemListQueryFromUrl = (url: URL): ProblemListQuery => {
  const params = url.searchParams;
  // A guest's ?status= makes the server answer 400; the loader then returns
  // null and the page fetches its own (status-free) first page.
  return buildPublicProblemListQuery({
    status: params.get('status') || '',
    search: params.get('search') || '',
    category: params.get('category') || '',
    author: params.get('author') || '',
    collection: params.get('collection') || '',
    type: params.get('type') || '',
    difficultyMin: params.get('difficultyMin') || '',
    difficultyMax: params.get('difficultyMax') || '',
    sort: params.get('sort') ?? 'difficulty-asc',
  });
};

export const adminProblemListQueryFromUrl = (url: URL): AdminProblemsQuery => {
  const params = url.searchParams;
  return buildAdminProblemListQuery({
    search: params.get('search') || '',
    collection: params.get('collection') || 'all',
    visibility: params.get('visibility') || 'all',
    author: params.get('author') || 'all',
    view: params.get('view') || '',
    difficulty: params.get('difficulty') || '',
    category: params.get('category') || '',
    type: params.get('type') || '',
    sort: params.get('sort') || '',
    order: params.get('order') || '',
  });
};

export const loadPublicProblemListSpan = async (url: URL): Promise<ProblemListSpan<ProblemSummary> | null> => {
  const query = publicProblemListQueryFromUrl(url);
  const queryKey = JSON.stringify(query);
  const targetCount = requestedPages(url.searchParams) * PROBLEMS_PAGE.PAGE_SIZE;
  try {
    const result = await walkProblemPages(
      query => problemService.getProblemsPage(query),
      query,
      targetCount,
    );
    return { queryKey, ...result };
  } catch {
    // Authentication and transient API failures are handled by the page's
    // existing error/empty states; a loader failure must not replace the app.
    return null;
  }
};

/** Start the public list loader's first page request for `url` (link hover; see routing/warmRoutes). */
export const warmPublicProblemList = (url: URL): void => {
  const targetCount = requestedPages(url.searchParams) * PROBLEMS_PAGE.PAGE_SIZE;
  problemService.getProblemsPage.warm(pageQuery(publicProblemListQueryFromUrl(url), targetCount, null));
};

export const loadAdminProblemListSpan = async (url: URL): Promise<ProblemListSpan<AdminProblemsPageResponse['problems'][number]> | null> => {
  const query = adminProblemListQueryFromUrl(url);
  const queryKey = JSON.stringify(query);
  const targetCount = requestedPages(url.searchParams) * ADMIN_PROBLEMS_PAGE.PAGE_SIZE;
  const problems: AdminProblemsPageResponse['problems'] = [];
  let cursor: string | null = null;
  let hasMore = true;
  let pageMetadata: ProblemListSpan<AdminProblemsPageResponse['problems'][number]>['pageMetadata'];
  const visited = new Set<string>();
  try {
    while (problems.length < targetCount && hasMore) {
      const page: AdminProblemsPageResponse = await adminService.getProblems({
        ...query,
        limit: Math.min(MAX_REQUEST_LIMIT, targetCount - problems.length),
        ...(cursor ? { cursor } : {}),
      });
      problems.push(...page.problems);
      pageMetadata = {
        authors: page.authors,
        hasUnauthoredProblems: page.hasUnauthoredProblems,
        bulkEligibleCount: page.bulkEligibleCount,
        ...(page.total !== undefined ? { total: page.total } : {}),
        ...(page.viewCounts !== undefined ? { viewCounts: page.viewCounts } : {}),
      };
      hasMore = page.hasMore;
      if (!hasMore) {
        cursor = null;
        break;
      }
      if (!page.nextCursor || visited.has(page.nextCursor)) throw new Error('Invalid problem cursor');
      visited.add(page.nextCursor);
      cursor = page.nextCursor;
    }
    return { queryKey, problems, nextCursor: hasMore ? cursor : null, hasMore, pageMetadata };
  } catch {
    return null;
  }
};

export const publicProblemsLoader = ({ request }: LoaderFunctionArgs) => loadPublicProblemListSpan(new URL(request.url));
export const adminProblemsLoader = ({ request }: LoaderFunctionArgs) => loadAdminProblemListSpan(new URL(request.url));

/** Prevent filter/pagination query edits from re-running route loaders. The
 * components already own those same-route fetches. Returning from a detail
 * path changes pathname and intentionally re-runs the loader before scroll. */
export const revalidateProblemListOnPathChange = ({
  currentUrl,
  nextUrl,
  defaultShouldRevalidate,
}: {
  currentUrl: URL;
  nextUrl: URL;
  defaultShouldRevalidate: boolean;
}): boolean => currentUrl.pathname !== nextUrl.pathname && defaultShouldRevalidate;

export type PublicProblemListLoaderData = ProblemListSpan<ProblemSummary> | null;
export type AdminProblemListLoaderData = ProblemListSpan<AdminProblemsPageResponse['problems'][number]> | null;
export type { ProblemListQuery };
