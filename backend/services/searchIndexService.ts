import { query } from '../db';
import { SEARCH_INDEX } from '../constants';
import { getContinue } from './homeQueryService';
import { STATUS_CLAUSE } from './problemQueryService';
import type {
  SearchIndex, SearchIndexContest, SearchIndexLesson, SearchIndexProblem, SearchIndexSubmission,
} from '../types/service';

/** Same predicate as VISIBLE_STANDALONE in homeQueryService. */
const VISIBLE_STANDALONE = 'p.is_visible = true AND p.contest_id IS NULL';

export interface SearchViewer { userId: number | null; isStaff: boolean }

const getProblems = async ({ userId, isStaff }: SearchViewer): Promise<SearchIndexProblem[]> => {
  const result = await query<{
    id: string; title: string; difficulty: number | null; problem_type: 'standard' | 'header';
    status: 'solved' | 'attempted' | null; hidden: boolean;
  }>(`
    SELECT p.id, p.title, p.difficulty, p.problem_type,
      CASE WHEN ${STATUS_CLAUSE.solved} THEN 'solved' WHEN ${STATUS_CLAUSE.attempted} THEN 'attempted' END AS status,
      NOT (${VISIBLE_STANDALONE}) AS hidden
    FROM problems p
    WHERE (${VISIBLE_STANDALONE}) OR $2
    ORDER BY p.id
    LIMIT ${SEARCH_INDEX.MAX_PROBLEMS}
  `, [userId, isStaff]);
  return result.rows.map((r) => ({
    id: r.id,
    title: r.title,
    difficulty: r.difficulty,
    type: r.problem_type,
    status: r.status,
    ...(isStaff && r.hidden ? { hidden: true as const } : {}),
  }));
};

const getLessons = async ({ userId, isStaff }: SearchViewer): Promise<SearchIndexLesson[]> => {
  const result = await query<{
    slug: string; title: string; track_slug: string; track_title: string; completed: boolean; track_visible: boolean;
  }>(`
    SELECT l.slug, l.title, t.slug AS track_slug, t.title AS track_title, t.is_visible AS track_visible,
      EXISTS (SELECT 1 FROM lesson_progress lp WHERE lp.lesson_id = l.id AND lp.user_id = $1) AS completed
    FROM lessons l
    JOIN lesson_modules m ON m.id = l.module_id
    JOIN lesson_tracks t ON t.id = m.track_id
    WHERE t.is_visible OR $2
    ORDER BY t.position, m.position, l.position
    LIMIT ${SEARCH_INDEX.MAX_LESSONS}
  `, [userId, isStaff]);
  return result.rows.map((r) => ({
    slug: r.slug,
    title: r.title,
    trackSlug: r.track_slug,
    trackTitle: r.track_title,
    completed: r.completed,
    ...(isStaff && !r.track_visible ? { hidden: true as const } : {}),
  }));
};

const getContests = async ({ isStaff }: SearchViewer): Promise<SearchIndexContest[]> => {
  const result = await query<{
    id: number; title: string; status: string; start_time: Date; end_time: Date; is_visible: boolean;
  }>(`
    SELECT id, title, status, start_time, end_time, is_visible
    FROM contests
    WHERE is_visible OR $1
    ORDER BY start_time DESC
    LIMIT ${SEARCH_INDEX.MAX_CONTESTS}
  `, [isStaff]);
  return result.rows.map((r) => ({
    id: r.id,
    title: r.title,
    status: r.status,
    startTime: new Date(r.start_time).toISOString(),
    endTime: new Date(r.end_time).toISOString(),
    ...(isStaff && !r.is_visible ? { hidden: true as const } : {}),
  }));
};

const getRecent = async ({ userId, isStaff }: SearchViewer): Promise<SearchIndex['recent']> => {
  if (userId === null) return null;
  const [cont, submissions] = await Promise.all([
    getContinue(userId),
    query<{
      id: number; problem_id: string; title: string; overall_status: string; score: number | null; submitted_at: Date;
    }>(`
      SELECT s.id, s.problem_id, p.title, s.overall_status, s.score, s.submitted_at
      FROM submissions s
      JOIN problems p ON p.id = s.problem_id AND ((${VISIBLE_STANDALONE}) OR $2)
      WHERE s.user_id = $1
      ORDER BY s.submitted_at DESC, s.id DESC
      LIMIT ${SEARCH_INDEX.RECENT_SUBMISSIONS}
    `, [userId, isStaff]),
  ]);
  return {
    continue: cont,
    submissions: submissions.rows.map((r): SearchIndexSubmission => ({
      id: Number(r.id),
      problemId: r.problem_id,
      problemTitle: r.title,
      status: r.overall_status,
      score: r.score === null ? null : Number(r.score),
      submittedAt: new Date(r.submitted_at).toISOString(),
    })),
  };
};

/** The Spotlight palette's corpus for one viewer: catalogue, lessons, contests and their own recent activity. */
export const getSearchIndex = async (viewer: SearchViewer): Promise<SearchIndex> => {
  const [problems, lessons, contests, recent] = await Promise.all([
    getProblems(viewer), getLessons(viewer), getContests(viewer), getRecent(viewer),
  ]);
  return { problems, lessons, contests, recent };
};
