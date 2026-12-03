import express, { Request, Response, Router } from 'express';
import { requireAuth } from '../middleware/auth';
import { requirePublicAccess } from '../middleware/siteAccess';
import { requireSubmissionsUnlocked } from '../middleware/submissionLock';
import { parseSubmissionForm } from '../middleware/upload';
import { processContestSubmission, processSubmission } from '../services/submissionService';
import { USER_ROLES } from '../constants';
import {
  getSubmissionDetail,
  getSubmissions,
  searchProblems,
  searchUsers,
  validateAndQueueSubmission,
} from '../services/submissionQueryService';
import {
  MessageResponse,
  SearchQuery,
  SubmissionListQuery,
  SubmitRequestBody,
  SubmitSuccessResponse,
} from '../types/api';
import { getSearchIndex } from '../services/searchIndexService';
import type { SearchIndex } from '../types/service';
import { asyncHandler, AppError } from '../middleware/errorHandler';
import { validateRequest } from '../middleware/validation';
import { getGlobalRanking, type RankingWindow } from '../services/rankingService';
import { submitLimiter } from '../middleware/rateLimit';
import { enqueueTrackedJudgeTask } from '../services/judgeQueue';
import {
  idParamSchema,
  searchIndexQuerySchema,
  searchQuerySchema,
  submissionDetailQuerySchema,
  submissionsQuerySchema,
  scoreboardQuerySchema,
  submitSchema,
} from '../schemas/requestSchemas';
import { ContestSubmissionDetailRow, SubmissionDetailRow } from '../types/models';

const router: Router = express.Router();

router.post(
  '/submit',
  submitLimiter,
  requireAuth,
  requireSubmissionsUnlocked,
  parseSubmissionForm,
  validateRequest({ body: submitSchema }),
  asyncHandler(async (req: Request, res: Response<SubmitSuccessResponse | MessageResponse>) => {
    const userId = req.user?.id;
    if (!userId) {
      throw new AppError('Authentication required', 401);
    }

    const submissionPayload = req.body as SubmitRequestBody;
    const queueResult = await validateAndQueueSubmission(submissionPayload, userId, req.user?.role);

    res.status(202).json({
      message: queueResult.isContestSubmission
        ? 'Contest submission received and is being processed.'
        : 'Submission received and is being processed.',
      submissionId: queueResult.submissionId,
      isContestSubmission: queueResult.isContestSubmission,
    });

    // Dispatch the actual compile/run work through the judge concurrency gate so
    // that at most JUDGE_CONFIG.MAX_CONCURRENT_JUDGES run at once; excess queue.
    // The tracked variant registers the row as in-flight for its whole
    // queued+running lifetime, so rejudge can refuse to double-judge it
    // (JUDGE-004) and contest-end migration can drain it (JUDGE-005).
    if (queueResult.isContestSubmission) {
      enqueueTrackedJudgeTask(
        () => processContestSubmission(queueResult.submissionId),
        { table: 'contest_submissions', submissionId: queueResult.submissionId },
        Number(submissionPayload.contestId),
      );
      return;
    }

    enqueueTrackedJudgeTask(
      () => processSubmission(queueResult.submissionId),
      { table: 'submissions', submissionId: queueResult.submissionId },
    );
  }),
);

router.get(
  '/submissions',
  // PUBLIC mode: guests may read the sanitized public feed (the list DTO
  // carries no source code, logs, or private metadata — those live behind
  // /submissions/:id which stays requireAuth). PRIVATE mode: 401 for guests.
  requirePublicAccess,
  validateRequest({ query: submissionsQuerySchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user?.id ?? null;
    const role = req.user?.role;

    // Guest context: the public feed only. Personal filters and the
    // staff-only problem/user filters are meaningless without a user.
    const isStaffOrAdmin = !!userId
      && (role === USER_ROLES.ADMIN || role === USER_ROLES.STAFF);
    const submissions = await getSubmissions(
      req.query as SubmissionListQuery,
      userId ?? 0,
      isStaffOrAdmin,
    );
    res.json(submissions);
  }),
);

router.get(
  '/search/index',
  requirePublicAccess,
  validateRequest({ query: searchIndexQuerySchema }),
  asyncHandler(async (req: Request, res: Response<SearchIndex>) => {
    const role = req.user?.role;
    res.set('Cache-Control', 'private, no-store');
    res.json(await getSearchIndex({
      userId: req.user?.id ?? null,
      isStaff: role === USER_ROLES.ADMIN || role === USER_ROLES.STAFF,
    }));
  }),
);

router.get(
  '/search/problems',
  requireAuth,
  validateRequest({ query: searchQuerySchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const { q, contestId } = req.query as SearchQuery;
    if (!q) {
      res.json([]);
      return;
    }

    // Server-side role enforcement: the filter UI is staff/admin-only, but
    // the endpoint itself is reachable by every authenticated user, so the
    // visibility predicate must not trust the client (PROBLEM-001).
    const user = req.user;
    if (!user) {
      throw new AppError('Authentication required', 401);
    }

    const problems = await searchProblems(q, { userId: user.id, role: user.role }, contestId);
    res.json(problems);
  }),
);

router.get(
  '/search/users',
  requireAuth,
  validateRequest({ query: searchQuerySchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const { q, contestId } = req.query as SearchQuery;
    if (!q) {
      res.json([]);
      return;
    }

    const userId = req.user?.id;
    const role = req.user?.role;
    const isStaffOrAdmin = !!userId
      && (role === USER_ROLES.ADMIN || role === USER_ROLES.STAFF);

    const users = await searchUsers(q, contestId, isStaffOrAdmin);
    res.json(users);
  }),
);

router.get(
  '/submissions/:id',
  requireAuth,
  validateRequest({ params: idParamSchema, query: submissionDetailQuerySchema }),
  asyncHandler(async (req: Request, res: Response<SubmissionDetailRow | ContestSubmissionDetailRow | MessageResponse>) => {
    const id = String(req.params.id);
    const contestId = typeof req.query.contestId === 'string' ? req.query.contestId : undefined;
    const userId = req.user?.id;
    const role = req.user?.role;
    if (!userId) {
      throw new AppError('Authentication required', 401);
    }

    const submission = await getSubmissionDetail(id, contestId);
    if (!submission) {
      throw new AppError('Submission not found.', 404);
    }

    const isOwner = submission.user_id === userId;
    const isStaffOrAdmin = role === USER_ROLES.ADMIN || role === USER_ROLES.STAFF;
    if (!isOwner && !isStaffOrAdmin) {
      throw new AppError('You are not authorized to view this submission.', 403);
    }

    res.json(submission);
  }),
);

router.get(
  '/scoreboard',
  // Global XP ranking (B3). Public read-only in PUBLIC mode (username,
  // avatar flag, XP, solved, level); PRIVATE mode still requires authentication.
  requirePublicAccess,
  validateRequest({ query: scoreboardQuerySchema }),
  asyncHandler(async (req: Request, res: Response) => {
    // validateRequest writes the Zod defaults back into req.query.
    const { window, page } = req.query as unknown as { window: RankingWindow; page: number };
    res.json(await getGlobalRanking({ window, page, viewerId: req.user?.id ?? null }));
  }),
);

export default router;
