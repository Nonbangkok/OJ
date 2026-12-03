import * as db from '../db';
import { PoolClient } from 'pg';
import unzipper from 'unzipper';
import { createInflateBudget, readZipEntryBounded, withZipFile, ZipEntryLimitError } from '../utils/zipEntryReader';
import { AdminProblemRow, ProblemDetailDTO, ProblemRow, TestcaseRow } from '../types/models';
import { CreateProblemRequestBody, UpdateProblemRequestBody } from '../types/api';
import {
  ProblemCategoryCounts,
  ProblemExportBundle,
  ProblemExportTestcaseRow,
  ProblemsPage,
  ProblemStatsRow,
  ProblemStatusCounts,
  ReplaceProblemTestcasesFromZipResult,
  TestcaseMetadataRow,
  TestcaseView,
  TestcaseViewPart,
} from '../types/service';
import { ADMIN_PROBLEM_LIST_CONFIG, DEFAULT_SUBMISSION_FILENAME, PROBLEM_LIST_CONFIG, PROBLEM_UPLOAD_LIMITS, SUBMISSION_QUERY_CONFIG, TESTCASE_VIEWER_CONFIG, type ProblemFileRole, type ProblemType, type AdminProblemView, type AdminProblemSort } from '../constants';
import { fullyPairedCaseNumbers, pairZippedTestcaseFiles } from './testcaseZipPairing';
import { isUniqueViolation } from '../utils/dbErrors';
import { ProblemViewerStats, ProblemViewerStatsRow, toProblemViewerStats } from './problemViewerStats';
import { AppError } from '../middleware/errorHandler';
import { getProblemFiles } from './problemFilesService';
import { validateProblemFileSet } from '../utils/headerProblemFiles';
import { GRADER_SOURCE_FILENAME_SQL_REGEX } from '../utils/problemFilename';

/**
 * Run `body` inside a single transaction. BEGIN/COMMIT/ROLLBACK on a dedicated
 * pool client (same pattern as problemMigration.ts), with the client always
 * released back to the pool.
 */
async function withTransaction<T>(body: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await db.pool.connect();

  try {
    await client.query('BEGIN');
    const result = await body(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      // A failed ROLLBACK usually means the connection is already broken;
      // release() will discard it. Surface the original error.
      console.error('ROLLBACK failed during transaction cleanup:', rollbackError);
    }
    throw error;
  } finally {
    client.release();
  }
}

/** Difficulty filtering/sorting options for the user-facing problem list. */
export interface ProblemListDifficultyOptions {
  /** Inclusive lower bound; when set, Unrated (NULL) problems are excluded. */
  difficultyMin?: number;
  /** Inclusive upper bound; when set, Unrated (NULL) problems are excluded. */
  difficultyMax?: number;
  /** Sort key; 'difficulty' sorts NULLS LAST in both directions. */
  sort?: 'difficulty';
  order?: 'asc' | 'desc';
}

/** Per-viewer progress bucket: no submission / submitted but best < 100 / best = 100. */
export type ProblemStatusFilter = 'solved' | 'attempted' | 'unsolved';

/** Full query surface of the paginated user-facing problem list. */
export interface ProblemListOptions extends ProblemListDifficultyOptions {
  /** Substring match on problem id or title (ILIKE, server-side). */
  search?: string;
  /** Comma-separated category names; any selected tag matches ('Uncategorized' matches empty arrays). */
  category?: string;
  /** Case-insensitive substring of the problem's free-text author field. */
  author?: string;
  /** Collection id, or 'none' for problems outside a collection. */
  collection?: number | 'none';
  /** Only standard or only header problems. */
  type?: ProblemType;
  /** The viewer's progress bucket (B2); requires a signed-in viewer. */
  status?: ProblemStatusFilter;
  /** Page size (1..MAX_LIMIT); defaults to PROBLEM_LIST_CONFIG.DEFAULT_LIMIT. */
  limit?: number;
  /** Opaque next-page token from a previous response. */
  cursor?: string;
}

/**
 * Opaque cursor payload: the last emitted row's sort key (plus the sort
 * mode it was produced under, so a cursor can never be replayed against a
 * different ordering). Encoded as base64url JSON — clients treat it as a
 * black box.
 */
interface ProblemListCursor {
  /** Sort mode the cursor was produced under ('' = default id order). */
  s: '' | 'difficulty';
  o: 'asc' | 'desc';
  /** Last emitted row's problem id (the tiebreaker in every sort mode). */
  id: string;
  /** Last emitted row's difficulty (null = Unrated); only set for difficulty sort. */
  d: number | null;
}

const encodeCursor = (cursor: ProblemListCursor): string =>
  Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');

/**
 * Decode and validate a cursor. Throws 400 for anything that is not a
 * cursor this service issued: undecodable base64/JSON, unknown sort mode,
 * or a sort mode that does not match the request's current sort/order (a
 * client that changed the sort must restart from the first page).
 */
const decodeCursor = (raw: string, expected: ProblemListCursor): ProblemListCursor => {
  let cursor: ProblemListCursor;
  try {
    cursor = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')) as ProblemListCursor;
  } catch {
    throw new AppError('Invalid cursor', 400);
  }
  if (
    typeof cursor !== 'object' || cursor === null
    || typeof cursor.id !== 'string' || cursor.id === ''
    || !['', 'difficulty'].includes(cursor.s)
    || !['asc', 'desc'].includes(cursor.o)
    || (cursor.d !== null && typeof cursor.d !== 'number')
    || cursor.s !== expected.s
    || cursor.o !== expected.o
  ) {
    throw new AppError('Invalid cursor', 400);
  }
  return cursor;
};

/**
 * Keyset predicate for rows strictly after the cursor, matching the
 * ORDER BY of the active sort mode (both put Unrated NULLS LAST):
 *  - default: id ASC
 *  - difficulty: difficulty ASC|DESC NULLS LAST, then id in the same direction
 */
const cursorCondition = (
  cursor: ProblemListCursor | null,
  params: unknown[],
): string | null => {
  if (!cursor) return null;
  if (cursor.s === '') {
    params.push(cursor.id);
    return `p.id > $${params.length}`;
  }
  const idCmp = cursor.o === 'desc' ? '<' : '>';
  if (cursor.d === null) {
    // Past every rated row already: only Unrated rows remain, tiebroken by id.
    params.push(cursor.id);
    return `(p.difficulty IS NULL AND p.id ${idCmp} $${params.length})`;
  }
  // Rated cursor row: later rated rows in sort direction, ties on difficulty
  // broken by id, then every Unrated row (NULLS LAST in both directions).
  params.push(cursor.d, cursor.id);
  const d = params.length - 1;
  const i = params.length;
  return `(
    p.difficulty ${idCmp} $${d}
    OR (p.difficulty = $${d} AND p.id ${idCmp} $${i})
    OR p.difficulty IS NULL
  )`;
};

/**
 * ANALYSIS-007: ILIKE treats user-supplied `%` and `_` as wildcards, so a
 * search like "100%" matches far more than intended. Backslash-escape both
 * (Postgres LIKE escape character). Backslashes in the search term are not
 * special for LIKE itself, but escaping them too keeps the term literal.
 */
const escapeLikePattern = (search: string): string =>
  search.replace(/[\\%_]/g, (ch) => `\\${ch}`);

/** The list filters shared by the page query and the status counts (no paging/sort). */
export type ProblemListFilterOptions = Omit<ProblemListOptions, 'limit' | 'cursor' | 'sort' | 'order' | 'status'>;

/**
 * Appends the shared filter clauses (difficulty, search, category, author,
 * collection, type) to `params` and returns them. `$1` must already be the viewer id.
 */
export const buildProblemListFilters = (options: ProblemListFilterOptions, params: unknown[]): string[] => {
  const filters: string[] = [];
  if (options.difficultyMin !== undefined) {
    params.push(options.difficultyMin);
    filters.push(`p.difficulty >= $${params.length}`);
  }
  if (options.difficultyMax !== undefined) {
    params.push(options.difficultyMax);
    filters.push(`p.difficulty <= $${params.length}`);
  }
  if (options.search !== undefined && options.search !== '') {
    params.push(`%${escapeLikePattern(options.search)}%`);
    filters.push(`(p.id ILIKE $${params.length} OR p.title ILIKE $${params.length})`);
  }
  if (options.category !== undefined) {
    const categories = options.category.split(',');
    const includeUncategorized = categories.includes('Uncategorized');
    const namedCategories = categories.filter(category => category !== 'Uncategorized');
    if (namedCategories.length === 0) {
      filters.push('cardinality(p.categories) = 0');
    } else if (namedCategories.length === 1 && !includeUncategorized) {
      // Preserve the single-category predicate while allowing multiple
      // selected tags to use array overlap below.
      params.push(namedCategories[0]);
      filters.push(`p.categories @> ARRAY[$${params.length}]::text[]`);
    } else {
      params.push(namedCategories);
      const hasNamedCategory = `p.categories && $${params.length}::text[]`;
      filters.push(includeUncategorized
        ? `(${hasNamedCategory} OR cardinality(p.categories) = 0)`
        : hasNamedCategory);
    }
  }
  if (options.author?.trim()) {
    params.push(`%${escapeLikePattern(options.author.trim())}%`);
    filters.push(`p.author ILIKE $${params.length}`);
  }
  if (options.collection === 'none') {
    filters.push('p.collection_id IS NULL');
  } else if (options.collection !== undefined) {
    params.push(options.collection);
    filters.push(`p.collection_id = $${params.length}`);
  }
  if (options.type !== undefined) {
    params.push(options.type);
    filters.push(`p.problem_type = $${params.length}`);
  }
  return filters;
};

const FULL_SCORE = SUBMISSION_QUERY_CONFIG.FULL_PROBLEM_SCORE;
/** Viewer ($1) has any submission / a full-score submission on problem p. */
const HAS_SUBMISSION = 'EXISTS (SELECT 1 FROM submissions us WHERE us.user_id = $1 AND us.problem_id = p.id)';
const HAS_FULL_SCORE = `EXISTS (SELECT 1 FROM submissions us WHERE us.user_id = $1 AND us.problem_id = p.id AND us.score = ${FULL_SCORE})`;
export const STATUS_CLAUSE: Record<ProblemStatusFilter, string> = {
  solved: HAS_FULL_SCORE,
  attempted: `${HAS_SUBMISSION} AND NOT ${HAS_FULL_SCORE}`,
  unsolved: `NOT ${HAS_SUBMISSION}`,
};

/**
 * Per-status counts over the visible standalone problems matching the
 * shared filters. Buckets partition `all`. A guest (null) has no progress,
 * so every problem counts as unsolved.
 */
export const getProblemStatusCounts = async (
  userId: number | null,
  options: ProblemListFilterOptions,
): Promise<ProblemStatusCounts> => {
  const params: unknown[] = [userId];
  const filters = buildProblemListFilters(options, params);
  const result = await db.query<ProblemStatusCounts>(`
    SELECT COUNT(*)::int AS all,
           COUNT(*) FILTER (WHERE ${STATUS_CLAUSE.unsolved})::int AS unsolved,
           COUNT(*) FILTER (WHERE ${STATUS_CLAUSE.attempted})::int AS attempted,
           COUNT(*) FILTER (WHERE ${STATUS_CLAUSE.solved})::int AS solved
    FROM problems p
    WHERE p.is_visible = true AND p.contest_id IS NULL
    ${filters.length ? `AND ${filters.join(' AND ')}` : ''}
  `, params);
  const row = result.rows[0] ?? { all: 0, unsolved: 0, attempted: 0, solved: 0 };
  return { all: Number(row.all), unsolved: Number(row.unsolved), attempted: Number(row.attempted), solved: Number(row.solved) };
};

/**
 * One page of the user-facing problem list, ordered by the active sort mode.
 *
 * The problem batch is selected FIRST (filtered, cursor-positioned, limited
 * in SQL); the user's submission stats are then joined for exactly those
 * batch problem ids — the reverse of the pre-pagination shape, which
 * aggregated every submission before filtering. `limit + 1` rows are
 * fetched so hasMore/nextCursor come from the presence of an extra row.
 */
export const getProblemsWithStatsForUser = async (
  /** Submitting user; null for guests (public browsing) — the user-keyed
   *  CTEs return no rows, so only the public problem columns come back. */
  userId: number | null,
  options: ProblemListOptions = {},
): Promise<ProblemsPage> => {
  const limit = options.limit ?? PROBLEM_LIST_CONFIG.DEFAULT_LIMIT;
  if (!Number.isInteger(limit) || limit < 1 || limit > PROBLEM_LIST_CONFIG.MAX_LIMIT) {
    throw new AppError(`limit must be an integer between 1 and ${PROBLEM_LIST_CONFIG.MAX_LIMIT}`, 400);
  }

  const sortMode: '' | 'difficulty' = options.sort === 'difficulty' ? 'difficulty' : '';
  const order = options.order === 'desc' ? 'desc' : 'asc';
  const cursor = options.cursor !== undefined
    ? decodeCursor(options.cursor, { s: sortMode, o: order, id: '', d: null })
    : null;

  const params: unknown[] = [userId];
  const filters = buildProblemListFilters(options, params);
  if (options.status !== undefined) {
    filters.push(`(${STATUS_CLAUSE[options.status]})`);
  }
  const afterCursor = cursorCondition(cursor, params);
  if (afterCursor) {
    filters.push(afterCursor);
  }

  // No difficulty filter → the default view: Unrated problems included,
  // ordered exactly as before (by id). The id tiebreaker follows the sort
  // direction so the order is a total order in every mode.
  const orderBy = sortMode === 'difficulty'
    ? `p.difficulty ${order === 'desc' ? 'DESC' : 'ASC'} NULLS LAST, p.id ${order === 'desc' ? 'DESC' : 'ASC'}`
    : 'p.id';
  const batchOrderBy = orderBy.replaceAll('p.', 'b.');
  // LIMIT is parameterized (limit + 1: the extra row signals hasMore).
  params.push(limit + 1);
  const fetchLimitParam = params.length;

  const query = `
      WITH batch AS (
        SELECT p.id, p.title, p.author, p.categories, p.difficulty, p.problem_type
        FROM problems p
        WHERE p.is_visible = true AND p.contest_id IS NULL
        ${filters.length ? `AND ${filters.join(' AND ')}` : ''}
        ORDER BY ${orderBy}
        LIMIT $${fetchLimitParam}
      ),
      RankedSubmissions AS (
        SELECT
          s.id,
          s.user_id,
          s.problem_id,
          s.score,
          s.overall_status,
          s.results,
          s.submitted_at,
          ROW_NUMBER() OVER(PARTITION BY s.user_id, s.problem_id ORDER BY s.score DESC, s.id DESC) as rn_best,
          ROW_NUMBER() OVER(PARTITION BY s.user_id, s.problem_id ORDER BY s.id DESC) as rn_latest
        FROM submissions s
        WHERE s.user_id = $1 AND s.problem_id IN (SELECT id FROM batch)
      ),
      UserProblemStats AS (
        SELECT
          s.problem_id,
          MAX(s.score) AS best_score,
          COUNT(*) AS submission_count
        FROM submissions s
        WHERE s.user_id = $1 AND s.problem_id IN (SELECT id FROM batch)
        GROUP BY s.problem_id
      )
      SELECT
        b.id,
        b.title,
        b.author,
        b.categories,
        b.difficulty,
        b.problem_type,
        ups.best_score,
        ups.submission_count,
        latest.submitted_at AS latest_submission_at,
        latest.overall_status AS latest_submission_status,
        best.overall_status AS best_submission_status,
        best.results AS best_submission_results
      FROM batch b
      LEFT JOIN UserProblemStats ups ON b.id = ups.problem_id
      LEFT JOIN RankedSubmissions latest ON b.id = latest.problem_id AND latest.rn_latest = 1
      LEFT JOIN RankedSubmissions best ON b.id = best.problem_id AND best.rn_best = 1
      ORDER BY ${batchOrderBy}
  `;

  const result = await db.query<ProblemStatsRow>(query, params);
  const hasMore = result.rows.length > limit;
  const problems = hasMore ? result.rows.slice(0, limit) : result.rows;
  const last = problems[problems.length - 1];

  return {
    problems,
    hasMore,
    nextCursor: hasMore && last
      ? encodeCursor({ s: sortMode, o: order, id: last.id, d: sortMode === 'difficulty' ? last.difficulty : null })
      : null,
  };
};

/**
 * Global category tab counts for the public problem list (visible,
 * standalone problems only) — independent of any loaded batch, so the tabs
 * stay correct while the list itself streams in pages. A problem carrying
 * several categories counts toward every one of its tabs.
 */
export const getPublicProblemCategoryCounts = async (): Promise<ProblemCategoryCounts> => {
  const [categoryResult, totalsResult] = await Promise.all([
    db.query<{ name: string; count: number }>(`
      SELECT c.category AS name, COUNT(*)::int AS count
      FROM problems p
      CROSS JOIN LATERAL unnest(p.categories) AS c(category)
      WHERE p.is_visible = true AND p.contest_id IS NULL
      GROUP BY c.category
      ORDER BY count DESC, name ASC
    `),
    db.query<{ total: number; uncategorized: number }>(`
      SELECT
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE cardinality(p.categories) = 0)::int AS uncategorized
      FROM problems p
      WHERE p.is_visible = true AND p.contest_id IS NULL
    `),
  ]);

  return {
    categories: categoryResult.rows,
    uncategorized: totalsResult.rows[0]?.uncategorized ?? 0,
    total: totalsResult.rows[0]?.total ?? 0,
  };
};

export interface PublicProblemFilterOptions {
  collections: Array<{ id: number; name: string }>;
  hasUncollected: boolean;
  authors: string[];
}

/** Canonical collection options from the entire visible standalone pool, independent of pages and active filters. */
export const getPublicProblemFilterOptions = async (): Promise<PublicProblemFilterOptions> => {
  const [collections, uncollected, authors] = await Promise.all([
    db.query<{ id: number; name: string }>(`
      SELECT DISTINCT c.id, c.name FROM problems p
      JOIN collections c ON c.id = p.collection_id
      WHERE p.is_visible = true AND p.contest_id IS NULL
      ORDER BY c.name ASC, c.id ASC
    `),
    db.query<{ exists: boolean }>(`
      SELECT EXISTS (SELECT 1 FROM problems p
        WHERE p.is_visible = true AND p.contest_id IS NULL
          AND p.collection_id IS NULL) AS exists
    `),
    // The author filter's choices: every author of a visible practice problem.
    db.query<{ author: string }>(`
      SELECT DISTINCT p.author FROM problems p
      WHERE p.is_visible = true AND p.contest_id IS NULL AND btrim(COALESCE(p.author, '')) <> ''
      ORDER BY p.author ASC
    `),
  ]);
  return {
    collections: collections.rows,
    hasUncollected: uncollected.rows[0]?.exists ?? false,
    authors: authors.rows.map((row) => row.author),
  };
};

export const getVisibleProblems = async (): Promise<Array<Pick<ProblemRow, 'id' | 'title' | 'author' | 'difficulty'>>> => {
  const result = await db.query<Pick<ProblemRow, 'id' | 'title' | 'author' | 'difficulty'>>(
    'SELECT id, title, author, categories, difficulty FROM problems WHERE is_visible = true AND contest_id IS NULL ORDER BY id'
  );
  return result.rows;
};

export const getProblemDetail = async (problemId: string): Promise<ProblemDetailDTO | null> => {
  const result = await db.query<ProblemDetailDTO>(
    'SELECT id, title, author, categories, difficulty, time_limit_ms, memory_limit_mb, (problem_pdf IS NOT NULL) as has_pdf, is_visible, contest_id, problem_type, submission_filename, (problems.problem_type = \'header\' AND EXISTS (SELECT 1 FROM problem_files f WHERE f.problem_id = problems.id AND f.role = \'starter\')) AS has_starter_files FROM problems WHERE id = $1',
    [problemId]
  );
  return result.rows[0] ?? null;
};

/** The problem page's per-viewer context: collection, the viewer's best submission, attempt count. */
export interface ProblemViewerContext extends ProblemViewerStats {
  collection: { id: number; name: string } | null;
}

export const getProblemViewerContext = async (
  problemId: string,
  userId: number | null,
): Promise<ProblemViewerContext> => {
  const result = await db.query<{
    collection_id: number | null; collection_name: string | null;
  } & ProblemViewerStatsRow>(`
    SELECT c.id AS collection_id, c.name AS collection_name,
      best.score AS best_score, best.results AS best_results,
      (SELECT COUNT(*)::int FROM submissions s WHERE s.user_id = $2 AND s.problem_id = p.id) AS submission_count
    FROM problems p
    LEFT JOIN collections c ON c.id = p.collection_id
    LEFT JOIN LATERAL (
      SELECT s.score, s.results FROM submissions s
      WHERE s.user_id = $2 AND s.problem_id = p.id
      ORDER BY s.score DESC, s.id DESC LIMIT 1
    ) best ON true
    WHERE p.id = $1
  `, [problemId, userId]);
  const row = result.rows[0];
  return {
    collection: row?.collection_id != null ? { id: row.collection_id, name: row.collection_name ?? '' } : null,
    ...toProblemViewerStats(row),
  };
};

/** Visibility context for the public starter-ZIP route (same rule as the PDF route). */
export const getProblemStarterAccess = async (
  problemId: string,
): Promise<Pick<ProblemRow, 'problem_type' | 'is_visible' | 'contest_id'> | null> => {
  const result = await db.query<Pick<ProblemRow, 'problem_type' | 'is_visible' | 'contest_id'>>(
    'SELECT problem_type, is_visible, contest_id FROM problems WHERE id = $1',
    [problemId],
  );
  return result.rows[0] ?? null;
};

export const getProblemPdf = async (problemId: string): Promise<Buffer | null> => {
  const result = await db.query<Pick<ProblemRow, 'problem_pdf'>>('SELECT problem_pdf FROM problems WHERE id = $1', [problemId]);
  return result.rows[0]?.problem_pdf ?? null;
};

/** Single query for the PDF route: the PDF bytes plus the visibility context. */
export const getProblemPdfWithAccess = async (
  problemId: string,
): Promise<Pick<ProblemRow, 'problem_pdf' | 'is_visible' | 'contest_id' | 'title'> | null> => {
  const result = await db.query<Pick<ProblemRow, 'problem_pdf' | 'is_visible' | 'contest_id' | 'title'>>(
    'SELECT problem_pdf, is_visible, contest_id, title FROM problems WHERE id = $1',
    [problemId],
  );
  return result.rows[0] ?? null;
};

export const createProblem = async (
  payload: CreateProblemRequestBody,
): Promise<'duplicate_id' | ProblemRow> => {
  const problemType = payload.problem_type ?? 'standard';
  try {
    const result = await db.query<ProblemRow>(
      'INSERT INTO problems (id, title, author, categories, difficulty, collection_id, time_limit_ms, memory_limit_mb, problem_type, submission_filename) VALUES ($1, $2, $3, $4::text[], $5, $6, $7, $8, $9, $10) RETURNING *',
      [payload.id, payload.title, payload.author, [...payload.categories ?? []], payload.difficulty ?? null, payload.collection_id ?? null, payload.time_limit_ms, payload.memory_limit_mb, problemType, problemType === 'header' ? (payload.submission_filename ?? DEFAULT_SUBMISSION_FILENAME) : null]
    );
    return result.rows[0];
  } catch (error) {
    if (isUniqueViolation(error)) return 'duplicate_id';
    throw error;
  }
};

/** A submission filename that would collide with a stored grader file. */
export interface SubmissionFilenameConflict {
  kind: 'filename_conflict';
  message: string;
}

export const updateProblem = async (
  oldId: string,
  payload: UpdateProblemRequestBody,
): Promise<'duplicate_id' | 'reward_conflict' | 'not_found' | 'type_locked' | SubmissionFilenameConflict | ProblemRow> => {
  try {
    return await updateProblemInTransaction(oldId, payload);
  } catch (error) {
    // Backstop for a rename racing another writer of the new id.
    if (isUniqueViolation(error)) return 'duplicate_id';
    throw error;
  }
};

const updateProblemInTransaction = async (
  oldId: string,
  payload: UpdateProblemRequestBody,
): Promise<'duplicate_id' | 'reward_conflict' | 'not_found' | 'type_locked' | SubmissionFilenameConflict | ProblemRow> => {
  return withTransaction(async (client) => {
    if (oldId !== payload.id) {
      const existingProblem = await client.query<Pick<ProblemRow, 'id'>>('SELECT id FROM problems WHERE id = $1', [payload.id]);
      if (existingProblem.rows.length > 0) {
        return 'duplicate_id';
      }
      // XP rewards outlive problem deletion, so a deleted problem's id can
      // still carry them. Renaming onto it would either collide with
      // UNIQUE (user_id, problem_id) or hand the old solves to this problem.
      const leftoverRewards = await client.query(
        'SELECT 1 FROM user_problem_rewards WHERE problem_id = $1 LIMIT 1',
        [payload.id],
      );
      if (leftoverRewards.rows.length > 0) {
        return 'reward_conflict';
      }
    }

    // problem_type / submission_filename are locked once any submission exists:
    // old submissions would otherwise be rejudged under the wrong shape.
    // Switching to standard stores NULL (DB CHECK: filename non-null iff header).
    const typeFieldsProvided = payload.problem_type !== undefined || payload.submission_filename !== undefined;
    let nextType: string | null = null;
    let nextFilename: string | null = null;
    if (typeFieldsProvided) {
      const current = await client.query<Pick<ProblemRow, 'problem_type' | 'submission_filename'>>(
        'SELECT problem_type, submission_filename FROM problems WHERE id = $1 FOR UPDATE',
        [oldId],
      );
      if (current.rows.length === 0) {
        return 'not_found';
      }
      const row = current.rows[0];
      nextType = payload.problem_type ?? row.problem_type;
      nextFilename = nextType === 'header'
        ? (payload.submission_filename ?? row.submission_filename ?? DEFAULT_SUBMISSION_FILENAME)
        : null;
      if (nextType !== row.problem_type || nextFilename !== row.submission_filename) {
        const used = await client.query(
          `SELECT (EXISTS (SELECT 1 FROM submissions WHERE problem_id = $1)
                OR EXISTS (SELECT 1 FROM contest_submissions WHERE problem_id = $1)) AS used`,
          [oldId],
        );
        if (used.rows[0]?.used) {
          return 'type_locked';
        }
      }
      // With no submissions the rename is allowed, but it must not break the
      // "no grader file is named like the submission file" invariant: the judge
      // writes the grader files first and the submission LAST, so a grader
      // `queue.h` would be silently overwritten by the student's own code.
      // Re-checked here, in the same transaction that takes FOR UPDATE on the
      // problem row, against the grader set as stored right now.
      if (nextFilename !== null && nextFilename !== row.submission_filename) {
        const graderFiles = await getProblemFiles(oldId, 'grader', client);
        if (graderFiles.length > 0) {
          const fileSetError = validateProblemFileSet('grader', graderFiles, nextFilename);
          if (fileSetError) {
            return { kind: 'filename_conflict', message: fileSetError };
          }
        }
      }
    }

    // Categories are optional on update: undefined = leave unchanged, an
    // array (including the empty "uncategorized" array) = replace.
    const categoriesProvided = payload.categories !== undefined;
    // Difficulty is tri-state the same way: undefined = leave unchanged,
    // null = clear the rating (Unrated), number = set it.
    const difficultyProvided = payload.difficulty !== undefined;
    const result = await client.query<ProblemRow>(
      'UPDATE problems SET id = $1, title = COALESCE($2, title), author = COALESCE($3, author), categories = CASE WHEN $8::boolean THEN $4::text[] ELSE categories END, difficulty = CASE WHEN $9::boolean THEN $5 ELSE difficulty END, collection_id = CASE WHEN $11::boolean THEN $10 ELSE collection_id END, time_limit_ms = COALESCE($6, time_limit_ms), memory_limit_mb = COALESCE($7, memory_limit_mb), problem_type = CASE WHEN $13::boolean THEN $14 ELSE problem_type END, submission_filename = CASE WHEN $13::boolean THEN $15 ELSE submission_filename END WHERE id = $12 RETURNING *',
      [payload.id, payload.title ?? null, payload.author ?? null, [...payload.categories ?? []], payload.difficulty ?? null, payload.time_limit_ms ?? null, payload.memory_limit_mb ?? null, categoriesProvided, difficultyProvided, payload.collection_id ?? null, payload.collection_id !== undefined, oldId, typeFieldsProvided, nextType, nextFilename]
    );

    if (result.rows.length === 0) {
      return 'not_found';
    }

    if (oldId !== payload.id) {
      await client.query('UPDATE contest_problems SET problem_id = $1 WHERE problem_id = $2', [payload.id, oldId]);
      await client.query('UPDATE contest_submissions SET problem_id = $1 WHERE problem_id = $2', [payload.id, oldId]);
      // A finished contest's frozen board keys each user's cells by problem id;
      // re-key them so the renamed column (read from contest_problems) still
      // finds its scores.
      await client.query(
        `UPDATE contest_scoreboards
         SET detailed_scores = (detailed_scores - $2::text) || jsonb_build_object($1::text, detailed_scores -> $2::text)
         WHERE detailed_scores ? $2::text
           AND contest_id IN (SELECT contest_id FROM contest_problems WHERE problem_id = $1)`,
        [payload.id, oldId],
      );
      // XSYS-008: the remaining problem_id references have no foreign key
      // (rewards must survive problem deletion; provenance/drafts predate
      // FK-able schemas), so a rename must cascade to them explicitly —
      // otherwise Recently Solved keeps stale ids and the authoring republish
      // guard stops finding the live problem.
      await client.query('UPDATE user_problem_rewards SET problem_id = $1 WHERE problem_id = $2', [payload.id, oldId]);
      await client.query('UPDATE authoring_published_problems SET problem_id = $1 WHERE problem_id = $2', [payload.id, oldId]);
      await client.query('UPDATE problem_drafts SET problem_id = $1 WHERE problem_id = $2', [payload.id, oldId]);
    }

    return result.rows[0];
  });
};

export const deleteProblem = async (problemId: string): Promise<boolean> => {
  return withTransaction(async (client) => {
    await client.query('DELETE FROM submissions WHERE problem_id = $1', [problemId]);
    await client.query('DELETE FROM testcases WHERE problem_id = $1', [problemId]);
    await client.query('DELETE FROM contest_problems WHERE problem_id = $1', [problemId]);
    await client.query('DELETE FROM contest_submissions WHERE problem_id = $1', [problemId]);
    const result = await client.query<Pick<ProblemRow, 'id'>>('DELETE FROM problems WHERE id = $1 RETURNING id', [problemId]);
    return (result.rowCount ?? 0) > 0;
  });
};

/** Delete the selected problems and their dependent rows in one transaction. */
export const deleteProblems = async (problemIds: string[]): Promise<number> => {
  if (problemIds.length === 0) return 0;

  return withTransaction(async (client) => {
    const ids = [...new Set(problemIds)];
    await client.query('DELETE FROM submissions WHERE problem_id = ANY($1::text[])', [ids]);
    await client.query('DELETE FROM testcases WHERE problem_id = ANY($1::text[])', [ids]);
    await client.query('DELETE FROM contest_problems WHERE problem_id = ANY($1::text[])', [ids]);
    await client.query('DELETE FROM contest_submissions WHERE problem_id = ANY($1::text[])', [ids]);
    const result = await client.query<Pick<ProblemRow, 'id'>>(
      'DELETE FROM problems WHERE id = ANY($1::text[]) RETURNING id',
      [ids],
    );
    return result.rowCount ?? result.rows.length;
  });
};

/** Filters shared by the paginated admin list, eligible count, and bulk actions. */
export interface AdminProblemFilters {
  /** Substring match on problem id or title (ILIKE, server-side). */
  search?: string;
  /** Numeric collection id, the literal 'none' (no collection), or 'all'. */
  collection?: 'none' | 'all' | number;
  /** 'visible' / 'hidden' keep only that slice; 'all' keeps everything. */
  visibility?: 'all' | 'visible' | 'hidden';
  /** Exact author match after trim, or 'none' (empty/NULL author), or 'all'. */
  author?: 'none' | 'all' | string;
  /** Management tab; see ADMIN_VIEW_SQL. */
  view?: AdminProblemView;
  difficultyMin?: number;
  difficultyMax?: number;
  /** Comma-separated categories; any matches ('Uncategorized' = no categories). */
  category?: string;
  type?: ProblemType;
}

/** Full query surface of the paginated admin problem list. */
export interface AdminProblemListOptions extends AdminProblemFilters {
  /** Page size (1..MAX_LIMIT); defaults to ADMIN_PROBLEM_LIST_CONFIG.DEFAULT_LIMIT. */
  limit?: number;
  /** Opaque next-page token from a previous response. */
  cursor?: string;
  /** Sort column; id (default) pages by keyset, the others by position. */
  sort?: AdminProblemSort;
  order?: 'asc' | 'desc';
}

/**
 * One page of the admin problem list plus the distinct author filter
 * options (so the Author dropdown does not depend on which rows are
 * currently loaded). The admin endpoint deliberately applies NO public
 * visibility filter: hidden and contest-attached problems are the point
 * of the management view.
 */
export interface AdminProblemsPage {
  problems: AdminProblemRow[];
  nextCursor: string | null;
  hasMore: boolean;
  /** Distinct trimmed authors over the WHOLE (unfiltered) problem set. */
  authors: AdminProblemListAuthor[];
  /** True when at least one problem has an empty/NULL author. */
  hasUnauthoredProblems: boolean;
  /** All matching standalone problems, independent of cursor/page size. */
  bulkEligibleCount: number;
  /** Every problem matching the filters and the view, independent of paging. */
  total: number;
  /** Per-tab counts under the same filters (the view itself aside). */
  viewCounts: Record<'all' | AdminProblemView, number>;
}

/** Author filter option: the trimmed author name ('' = "No author"). */
export interface AdminProblemListAuthor {
  name: string;
}

/**
 * Admin list cursor: the last emitted row's problem id. The list has a
 * single sort mode (id ASC — a total order, since ids are unique), so the
 * payload is just the id, base64url-encoded and treated as a black box by
 * clients.
 */
const decodeAdminCursor = (raw: string): string => {
  try {
    const cursor = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')) as { id?: unknown };
    if (typeof cursor === 'object' && cursor !== null && typeof cursor.id === 'string' && cursor.id !== '') {
      return cursor.id;
    }
  } catch {
    // fall through to the 400 below
  }
  throw new AppError('Invalid cursor', 400);
};

/**
 * Canonical filter predicates for the admin table and filter-wide actions.
 * Keep pagination cursor and limit out of this builder so all-matching
 * operations always use the entire matching set.
 */
/**
 * A problem needs attention when students cannot be judged on it: no testcases,
 * no statement PDF, or a header problem without a grader C++ source.
 */
const HAS_TESTCASES_SQL = 'EXISTS (SELECT 1 FROM testcases t WHERE t.problem_id = p.id)';
const HAS_GRADER_SQL = `EXISTS (SELECT 1 FROM problem_files f WHERE f.problem_id = p.id AND f.role = 'grader' AND f.filename ~ '${GRADER_SOURCE_FILENAME_SQL_REGEX}')`;
const ADMIN_VIEW_SQL: Record<AdminProblemView, string> = {
  attention: `(NOT ${HAS_TESTCASES_SQL} OR p.problem_pdf IS NULL OR (p.problem_type = 'header' AND NOT ${HAS_GRADER_SQL}))`,
  hidden: '(p.is_visible = false AND p.contest_id IS NULL)',
  in_contest: 'p.contest_id IS NOT NULL',
  header: "p.problem_type = 'header'",
};

const buildAdminProblemFilter = (options: AdminProblemFilters, params: unknown[], { withView = true } = {}): string[] => {
  const filters: string[] = [];
  if (withView && options.view !== undefined) filters.push(ADMIN_VIEW_SQL[options.view]);
  // Difficulty band, categories and type share the public list's predicates.
  filters.push(...buildProblemListFilters({
    ...(options.difficultyMin !== undefined ? { difficultyMin: options.difficultyMin } : {}),
    ...(options.difficultyMax !== undefined ? { difficultyMax: options.difficultyMax } : {}),
    ...(options.category !== undefined ? { category: options.category } : {}),
    ...(options.type !== undefined ? { type: options.type } : {}),
  }, params));
  if (options.search !== undefined && options.search !== '') {
    params.push(`%${escapeLikePattern(options.search)}%`);
    filters.push(`(p.id ILIKE $${params.length} OR p.title ILIKE $${params.length})`);
  }
  if (options.collection === 'none') {
    filters.push('p.collection_id IS NULL');
  } else if (typeof options.collection === 'number') {
    params.push(options.collection);
    filters.push(`p.collection_id = $${params.length}`);
  }
  if (options.visibility === 'visible') {
    filters.push('p.is_visible = true');
  } else if (options.visibility === 'hidden') {
    filters.push('p.is_visible = false');
  }
  if (options.author === 'none') {
    filters.push('(p.author IS NULL OR btrim(p.author) = \'\')');
  } else if (typeof options.author === 'string' && options.author !== 'all') {
    params.push(options.author);
    filters.push(`btrim(p.author) = $${params.length}`);
  }
  return filters;
};

/**
 * One keyset-paginated page of the admin problem list. Rows are ordered by
 * id ASC (unique, so the order is total and pages can never overlap or
 * skip); filters all run in SQL BEFORE the LIMIT, so pagination composes
 * with the filter bar. `limit + 1` rows are fetched so hasMore/nextCursor
 * come from the presence of an extra row — the same contract as the public
 * list.
 */
/**
 * B6 facts joined onto a \`page\` CTE of problems: testcase count; the
 * submission count, full-score (accepted) count and distinct solvers, all
 * three over the same practice + contest submissions (contest rows move into
 * \`submissions\` when the contest ends, so nothing is counted twice) so the
 * AC rate is never "0 of N" for a problem in a contest; and type_locked (any
 * submission locks the type).
 */
const ADMIN_PROBLEM_FACTS_SQL = `
    , tc AS (
      SELECT problem_id, COUNT(*)::int AS n,
             COALESCE(SUM(octet_length(input_data) + octet_length(output_data)), 0)::bigint AS bytes
      FROM testcases WHERE problem_id IN (SELECT id FROM page) GROUP BY problem_id
    ),
    subs AS (
      SELECT problem_id, COUNT(*)::int AS n,
             COUNT(*) FILTER (WHERE score >= ${FULL_SCORE})::int AS accepted,
             COUNT(DISTINCT user_id) FILTER (WHERE score >= ${FULL_SCORE})::int AS solvers
      FROM (SELECT problem_id, user_id, score FROM submissions WHERE problem_id IN (SELECT id FROM page)
            UNION ALL
            SELECT problem_id, user_id, score FROM contest_submissions WHERE problem_id IN (SELECT id FROM page)) s
      GROUP BY problem_id
    )
    SELECT page.*, COALESCE(tc.n, 0) AS testcase_count, COALESCE(tc.bytes, 0)::float8 AS testcase_bytes,
           COALESCE(subs.n, 0) AS submission_count, COALESCE(subs.n, 0) > 0 AS type_locked,
           COALESCE(subs.accepted, 0) AS accepted_count, COALESCE(subs.solvers, 0) AS solver_count,
           EXISTS (SELECT 1 FROM problem_files f WHERE f.problem_id = page.id AND f.role = 'grader'
                   AND f.filename ~ '${GRADER_SOURCE_FILENAME_SQL_REGEX}') AS has_grader
    FROM page
    LEFT JOIN tc ON tc.problem_id = page.id
    LEFT JOIN subs ON subs.problem_id = page.id`;

export interface AdminProblemFacts {
  /** The editor's collection select; the shared detail query does not carry it. */
  collection_id: number | null;
  testcase_count: number;
  testcase_bytes: number;
  submission_count: number;
  type_locked: boolean;
}

/** B6 facts for the problem editor header and testcases tab. */
export const getAdminProblemFacts = async (id: string): Promise<AdminProblemFacts | null> => {
  const result = await db.query<AdminProblemFacts>(
    `WITH page AS (SELECT id, collection_id FROM problems WHERE id = $1)
     ${ADMIN_PROBLEM_FACTS_SQL}`,
    [id],
  );
  const row = result.rows[0];
  return row ? { collection_id: row.collection_id, testcase_count: row.testcase_count, testcase_bytes: Number(row.testcase_bytes), submission_count: row.submission_count, type_locked: row.type_locked } : null;
};

/** ORDER BY for each sort column; p.id breaks ties so the order is total. */
const ADMIN_SORT_SQL: Record<Exclude<AdminProblemSort, 'id'>, (dir: 'ASC' | 'DESC') => string> = {
  title: (dir) => `lower(p.title) ${dir}, p.id ASC`,
  difficulty: (dir) => `p.difficulty ${dir} NULLS LAST, p.id ASC`,
  tests: (dir) => `(SELECT COUNT(*) FROM testcases t WHERE t.problem_id = p.id) ${dir}, p.id ASC`,
};

/** Position cursor for the sorted (non-id) modes; tied to its sort so a stale cursor is refused. */
const decodeOffsetCursor = (raw: string, sortKey: string): number => {
  try {
    const cursor = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')) as { o?: unknown; s?: unknown };
    if (typeof cursor.o === 'number' && Number.isInteger(cursor.o) && cursor.o >= 0 && cursor.s === sortKey) return cursor.o;
  } catch {
    // fall through to the 400 below
  }
  throw new AppError('Invalid cursor', 400);
};

export const getAdminProblemsPage = async (
  options: AdminProblemListOptions = {},
): Promise<AdminProblemsPage> => {
  const limit = options.limit ?? ADMIN_PROBLEM_LIST_CONFIG.DEFAULT_LIMIT;
  if (!Number.isInteger(limit) || limit < 1 || limit > ADMIN_PROBLEM_LIST_CONFIG.MAX_LIMIT) {
    throw new AppError(`limit must be an integer between 1 and ${ADMIN_PROBLEM_LIST_CONFIG.MAX_LIMIT}`, 400);
  }
  const sort = options.sort ?? 'id';
  const dir = options.order === 'desc' ? 'DESC' : 'ASC';
  const sortKey = `${sort}:${dir}`;

  const params: unknown[] = [];
  const filters = buildAdminProblemFilter(options, params);
  let orderBy: string;
  let offset = 0;
  if (sort === 'id') {
    // Keyset on the unique id: pages can never overlap or skip.
    orderBy = `p.id ${dir}`;
    if (options.cursor !== undefined) {
      params.push(decodeAdminCursor(options.cursor));
      filters.push(`p.id ${dir === 'ASC' ? '>' : '<'} $${params.length}`);
    }
  } else {
    // The admin pool is small (hundreds of rows); a position cursor keeps computed sorts simple.
    orderBy = ADMIN_SORT_SQL[sort](dir);
    if (options.cursor !== undefined) offset = decodeOffsetCursor(options.cursor, sortKey);
  }

  params.push(limit + 1);
  const fetchLimitParam = params.length;
  params.push(offset);
  const offsetParam = params.length;

  const query = `
    WITH page AS (
      SELECT p.id, p.title, p.author, p.categories, p.difficulty, p.collection_id,
             col.name AS collection_name, p.is_visible, p.contest_id, c.status AS contest_status,
             p.problem_type, p.time_limit_ms, p.memory_limit_mb, (p.problem_pdf IS NOT NULL) AS has_pdf,
             ROW_NUMBER() OVER (ORDER BY ${orderBy}) AS sort_rank
      FROM problems p
      LEFT JOIN contests c ON p.contest_id = c.id
      LEFT JOIN collections col ON p.collection_id = col.id
      ${filters.length ? `WHERE ${filters.join(' AND ')}` : ''}
      ORDER BY ${orderBy}
      LIMIT $${fetchLimitParam} OFFSET $${offsetParam}
    )
    ${ADMIN_PROBLEM_FACTS_SQL}
    ORDER BY page.sort_rank
  `;
  const result = await db.query<AdminProblemRow & { sort_rank?: unknown }>(query, params);
  const rows = result.rows.map(({ sort_rank: _rank, ...row }) => row as AdminProblemRow);
  const hasMore = rows.length > limit;
  const problems = hasMore ? rows.slice(0, limit) : rows;
  const last = problems[problems.length - 1];
  const nextCursor = !hasMore || !last ? null : Buffer.from(JSON.stringify(
    sort === 'id' ? { id: last.id } : { o: offset + limit, s: sortKey },
  ), 'utf8').toString('base64url');

  // Author filter options come from the whole pool, not the current page —
  // one cheap aggregate per request (the admin list is orders of magnitude
  // smaller than the row payload it replaces).
  const authorAggregate = await db.query<{ name: string }>(
    `SELECT DISTINCT btrim(p.author) AS name
     FROM problems p
     WHERE p.author IS NOT NULL AND btrim(p.author) <> ''
     ORDER BY name ASC`
  );
  const unauthoredResult = await db.query<{ exists: boolean }>(
    `SELECT EXISTS (SELECT 1 FROM problems p WHERE p.author IS NULL OR btrim(p.author) = '') AS exists`
  );
  // Confirmation count matches the exact all-matching bulk eligibility rule.
  // Contest-attached problems remain visible in the table but are excluded
  // from bulk visibility operations by product policy.
  const countParams: unknown[] = [];
  const countFilters = [...buildAdminProblemFilter(options, countParams), 'p.contest_id IS NULL'];
  const countResult = await db.query<{ count: string | number }>(
    `SELECT COUNT(*) AS count FROM problems p WHERE ${countFilters.join(' AND ')}`,
    countParams,
  );
  // The tabs' counts: every filter but the view, one pass over the pool.
  const tabParams: unknown[] = [];
  const tabFilters = buildAdminProblemFilter(options, tabParams, { withView: false });
  const tabResult = await db.query<Record<'all' | AdminProblemView, string | number>>(
    `SELECT COUNT(*) AS all,
            COUNT(*) FILTER (WHERE ${ADMIN_VIEW_SQL.attention}) AS attention,
            COUNT(*) FILTER (WHERE ${ADMIN_VIEW_SQL.hidden}) AS hidden,
            COUNT(*) FILTER (WHERE ${ADMIN_VIEW_SQL.in_contest}) AS in_contest,
            COUNT(*) FILTER (WHERE ${ADMIN_VIEW_SQL.header}) AS header
     FROM problems p ${tabFilters.length ? `WHERE ${tabFilters.join(' AND ')}` : ''}`,
    tabParams,
  );
  const tabs = tabResult.rows[0];
  const viewCounts = {
    all: Number(tabs?.all ?? 0),
    attention: Number(tabs?.attention ?? 0),
    hidden: Number(tabs?.hidden ?? 0),
    in_contest: Number(tabs?.in_contest ?? 0),
    header: Number(tabs?.header ?? 0),
  };

  return {
    problems,
    hasMore,
    nextCursor,
    authors: authorAggregate.rows.map(row => ({ name: row.name })),
    hasUnauthoredProblems: unauthoredResult.rows[0]?.exists === true,
    bulkEligibleCount: Number(countResult.rows[0]?.count ?? 0),
    total: viewCounts[options.view ?? 'all'],
    viewCounts,
  };
};

/**
 * One UPDATE over the selected problems: set or clear the difficulty (when
 * given) and add/remove categories. Categories stay deduplicated and sorted,
 * the form every other write stores.
 */
export const updateProblemsMetadata = async (
  problemIds: string[],
  change: { difficulty?: number | null; addCategories?: string[]; removeCategories?: string[] },
): Promise<{ updatedCount: number }> => {
  const result = await db.query(
    `UPDATE problems
     SET difficulty = CASE WHEN $2::boolean THEN $3::int ELSE difficulty END,
         categories = ARRAY(
           SELECT DISTINCT c FROM unnest(categories || $4::text[]) AS c
           WHERE NOT (c = ANY($5::text[])) ORDER BY c
         )
     WHERE id = ANY($1::text[])`,
    [problemIds, change.difficulty !== undefined, change.difficulty ?? null,
      change.addCategories ?? [], change.removeCategories ?? []],
  );
  return { updatedCount: result.rowCount ?? 0 };
};

/** One server-side UPDATE for every standalone problem matching the admin filters. */
export const updateAdminProblemsVisibility = async (
  filters: AdminProblemFilters,
  isVisible: boolean,
): Promise<{ updatedCount: number }> => {
  const params: unknown[] = [isVisible];
  const predicates = [...buildAdminProblemFilter(filters, params), 'p.contest_id IS NULL'];
  const result = await db.query(
    `UPDATE problems AS p SET is_visible = $1 WHERE ${predicates.join(' AND ')}`,
    params,
  );
  return { updatedCount: result.rowCount ?? 0 };
};

export type UpdateProblemVisibilityResult =
  | { kind: 'ok'; problem: Pick<ProblemRow, 'id' | 'title' | 'is_visible'> }
  | { kind: 'not_found' }
  | { kind: 'in_contest' };

/**
 * Single-problem visibility toggle. A6-01: a problem attached to a contest is
 * refused (`in_contest`), like the filter-wide bulk path skips it — the
 * contest keeps it hidden and restores its pre-contest visibility at the end,
 * so a write here would either leak it or be silently undone.
 */
export const updateProblemVisibility = async (
  problemId: string,
  isVisible: boolean,
): Promise<UpdateProblemVisibilityResult> => {
  const result = await db.query<Pick<ProblemRow, 'id' | 'title' | 'is_visible'>>(
    'UPDATE problems SET is_visible = $1 WHERE id = $2 AND contest_id IS NULL RETURNING id, title, is_visible',
    [isVisible, problemId]
  );
  if (result.rows[0]) return { kind: 'ok', problem: result.rows[0] };
  const existing = await db.query<Pick<ProblemRow, 'contest_id'>>(
    'SELECT contest_id FROM problems WHERE id = $1',
    [problemId],
  );
  return existing.rows[0] ? { kind: 'in_contest' } : { kind: 'not_found' };
};

export const updateProblemPdf = async (
  problemId: string,
  pdfBuffer: Buffer,
): Promise<'not_found' | 'ok'> => {
  const result = await db.query(
    'UPDATE problems SET problem_pdf = $1 WHERE id = $2 RETURNING id',
    [pdfBuffer, problemId],
  );
  // UPDATE on a nonexistent problem used to be a silent no-op (200 with 0
  // rows written) — surface it so the admin route can 404 (PROBLEM-004).
  if ((result.rowCount ?? 0) === 0) {
    return 'not_found';
  }
  return 'ok';
};

type OpenedTestcaseZip = Awaited<ReturnType<typeof unzipper.Open.buffer>>;

const replaceProblemTestcasesFromOpenedZip = async (
  problemId: string,
  zip: OpenedTestcaseZip,
): Promise<ReplaceProblemTestcasesFromZipResult> => {
  const testcaseFiles = pairZippedTestcaseFiles(zip.files);
  const pairedCases = fullyPairedCaseNumbers(testcaseFiles);

  if (pairedCases.length === 0) {
    return { kind: 'no_valid_pairs' };
  }

  // Read all pair buffers *before* opening the transaction so a corrupt zip
  // entry fails without touching existing testcases; the DELETE + INSERTs
  // then run atomically. Every pair stays in RAM until the INSERTs, so the
  // declared sizes are held to the in-memory caps first and the real ones are
  // counted while inflating: a ZIP that lies about its sizes cannot inflate
  // past them either.
  const {
    TESTCASES_ZIP_MAX_UNCOMPRESSED_BYTES: maxTotalBytes,
    TESTCASES_ZIP_MAX_UNCOMPRESSED_MIB: maxTotalMib,
    TESTCASES_ZIP_MAX_FILE_BYTES: maxFileBytes,
    TESTCASES_ZIP_MAX_FILE_MIB: maxFileMib,
  } = PROBLEM_UPLOAD_LIMITS;
  let declaredBytes = 0;
  for (const key of pairedCases) {
    for (const file of [testcaseFiles[key].in!, testcaseFiles[key].out!]) {
      if (file.uncompressedSize > maxFileBytes) {
        throw new AppError(`Testcase ZIP rejected: "${file.path}" is larger than ${maxFileMib} MiB uncompressed.`, 400);
      }
      declaredBytes += file.uncompressedSize;
    }
  }
  if (declaredBytes > maxTotalBytes) {
    throw new AppError(
      `Testcase ZIP rejected: its testcase files total more than ${maxTotalMib} MiB uncompressed.`,
      400,
    );
  }
  const budget = createInflateBudget(maxTotalBytes);
  const pairBuffers: Array<{ input: Buffer; output: Buffer }> = [];
  try {
    for (const key of pairedCases) {
      const pair = testcaseFiles[key];
      pairBuffers.push({
        input: await readZipEntryBounded(pair.in!, maxFileBytes, budget),
        output: await readZipEntryBounded(pair.out!, maxFileBytes, budget),
      });
    }
  } catch (error) {
    if (error instanceof ZipEntryLimitError) throw new AppError(error.message, 400);
    throw error;
  }

  // The zip pairs exist, but they must land somewhere: refuse the silent
  // no-op on a nonexistent problem (PROBLEM-004).
  const existsResult = await db.query<Pick<ProblemRow, 'id'>>(
    'SELECT id FROM problems WHERE id = $1',
    [problemId],
  );
  if (existsResult.rows.length === 0) {
    return { kind: 'not_found' };
  }

  return withTransaction(async (client) => {
    await client.query('DELETE FROM testcases WHERE problem_id = $1', [problemId]);

    // pg copies each text parameter again while serialising the INSERT, so a
    // pair leaves pairBuffers as soon as its text is made: its buffers can be
    // collected meanwhile instead of living until the transaction ends.
    for (let caseNumber = 1; pairBuffers.length > 0; caseNumber += 1) {
      const [inputText, outputText] = takeNextPairText(pairBuffers);
      await client.query(
        'INSERT INTO testcases (problem_id, case_number, input_data, output_data) VALUES ($1, $2, $3, $4)',
        [problemId, caseNumber, inputText, outputText]
      );
    }

    return { kind: 'ok', insertedCount: pairedCases.length };
  });
};

/** Removes the first pair and returns its text, leaving no reference to its buffers. */
const takeNextPairText = (pairs: Array<{ input: Buffer; output: Buffer }>): [string, string] => {
  const { input, output } = pairs.shift()!;
  return [input.toString('utf-8'), output.toString('utf-8')];
};

export const replaceProblemTestcasesFromZip = async (
  problemId: string,
  zipBuffer: Buffer,
): Promise<ReplaceProblemTestcasesFromZipResult> =>
  replaceProblemTestcasesFromOpenedZip(problemId, await unzipper.Open.buffer(zipBuffer));

/** Open an assembled, disk-backed upload without buffering the full ZIP in memory. */
export const replaceProblemTestcasesFromZipFile = async (
  problemId: string,
  zipPath: string,
): Promise<ReplaceProblemTestcasesFromZipResult> =>
  withZipFile(zipPath, (zip) => replaceProblemTestcasesFromOpenedZip(problemId, zip));

export const getProblemExportBundle = async (problemId: string): Promise<ProblemExportBundle | null> => {
  const problemResult = await db.query<ProblemExportBundle['problem']>(
    `SELECT p.id, p.title, p.author, p.time_limit_ms, p.memory_limit_mb, p.problem_pdf,
            p.categories, p.difficulty, p.problem_type, p.submission_filename,
            col.name AS collection_name
     FROM problems p
     LEFT JOIN collections col ON col.id = p.collection_id
     WHERE p.id = $1`,
    [problemId]
  );

  const problem = problemResult.rows[0];
  if (!problem) {
    return null;
  }

  const testcasesResult = await db.query<ProblemExportTestcaseRow>(
    'SELECT case_number, input_data, output_data FROM testcases WHERE problem_id = $1 ORDER BY case_number ASC',
    [problemId]
  );

  let files: ProblemExportBundle['files'] = [];
  if (problem.problem_type === 'header') {
    const filesResult = await db.query<{ role: ProblemFileRole; filename: string; content: Buffer }>(
      'SELECT role, filename, content FROM problem_files WHERE problem_id = $1 ORDER BY role, filename',
      [problemId]
    );
    files = filesResult.rows;
  }

  return {
    problem,
    testcases: testcasesResult.rows,
    files,
  };
};

// --- Admin testcase viewer -----------------------------------------------

const problemExists = async (problemId: string): Promise<boolean> => {
  const result = await db.query<Pick<ProblemRow, 'id'>>('SELECT id FROM problems WHERE id = $1', [problemId]);
  return result.rows.length > 0;
};

/**
 * Byte size of a UTF-8 string, matching what `length(X::bytea)` reports in
 * SQL for the metadata list.
 */
const utf8ByteLength = (value: string): number => Buffer.byteLength(value, 'utf-8');

/**
 * One side of a testcase, truncated to TESTCASE_VIEWER_CONFIG.MAX_CASE_BYTES
 * in the API: a full 64MB testcase (the per-file upload cap) shipped to a
 * browser tab freezes it, and case content is never judge-relevant at that
 * size — an admin eyeballing test data needs the head of the file, not all
 * 64MB. The true byte size always travels with the part so the UI can label
 * exactly what was cut.
 */
const toTestcaseViewPart = (content: string): TestcaseViewPart => {
  const bytes = utf8ByteLength(content);
  if (bytes <= TESTCASE_VIEWER_CONFIG.MAX_CASE_BYTES) {
    return { bytes, truncated: false, content };
  }
  // Slice by bytes, then drop a possibly-split trailing multi-byte character.
  const head = Buffer.from(content, 'utf-8').subarray(0, TESTCASE_VIEWER_CONFIG.MAX_CASE_BYTES).toString('utf-8');
  return { bytes, truncated: true, content: head };
};

/**
 * Admin testcase viewer data (staff-only; JUDGE-011 keeps testcase content
 * away from contestants). Two levels so problems with hundreds of large
 * cases stay cheap:
 *  - no caseNumber: metadata only — sizes computed in SQL (OCTET_LENGTH on
 *    the bytea representation), content columns never read.
 *  - caseNumber: one full case, each side API-truncated past 1 MiB.
 * Existence is checked first so a missing problem 404s regardless of the
 * requested case.
 */
export const getProblemTestcases = async (
  problemId: string,
  caseNumber?: number,
): Promise<
  | { kind: 'not_found' }
  | { kind: 'ok'; testcases: TestcaseMetadataRow[] }
  | { kind: 'case_not_found' }
  | { kind: 'ok_case'; testcase: TestcaseView }
> => {
  if (!(await problemExists(problemId))) {
    return { kind: 'not_found' };
  }

  if (caseNumber === undefined) {
    const result = await db.query<TestcaseMetadataRow>(
      `SELECT case_number,
              OCTET_LENGTH(input_data::bytea) AS input_bytes,
              OCTET_LENGTH(output_data::bytea) AS output_bytes
       FROM testcases WHERE problem_id = $1 ORDER BY case_number ASC`,
      [problemId],
    );
    return { kind: 'ok', testcases: result.rows };
  }

  const result = await db.query<Pick<TestcaseRow, 'case_number' | 'input_data' | 'output_data'>>(
    'SELECT case_number, input_data, output_data FROM testcases WHERE problem_id = $1 AND case_number = $2',
    [problemId, caseNumber],
  );
  const row = result.rows[0];
  if (!row) {
    return { kind: 'case_not_found' };
  }

  return {
    kind: 'ok_case',
    testcase: {
      caseNumber: row.case_number,
      input: toTestcaseViewPart(row.input_data),
      output: toTestcaseViewPart(row.output_data),
    },
  };
};
