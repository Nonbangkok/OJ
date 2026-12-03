import type {
  AdminProblem,
  AdminUser,
  AuthUser,
  BatchCreatedUser,
  Contest,
  ContestScoreboardPayload,
  HomeContinue,
  ProblemBase,
  ProblemDetail,
  ProblemSuggestion,
  ProblemSummary,
  RegistrationSettings,
  PasswordChangeSettings,
  SubmissionDetail,
  SubmissionSummary,
  UploadProgress,
  UserSuggestion,
  SiteConfig,
} from './models';

export interface ApiMessageResponse {
  message: string;
}

export interface JobStartResponse extends ApiMessageResponse {
  jobId?: string;
  token?: string;
}

export interface MeAuthenticatedResponse {
  isAuthenticated: true;
  user: AuthUser;
}

export interface MeUnauthenticatedResponse {
  isAuthenticated: false;
}

export type MeResponse = MeAuthenticatedResponse | MeUnauthenticatedResponse;

export interface LoginResponse extends ApiMessageResponse {
  user: AuthUser;
}

export interface RegisterResponse extends ApiMessageResponse {
  user: Pick<AuthUser, 'id' | 'username'>;
}

export type ProblemsWithStatsResponse = ProblemSummary[];
/** One page of the problem list (GET /problems-with-stats). */
export interface ProblemsWithStatsPageResponse {
  problems: ProblemSummary[];
  /** Opaque token for the next page; null when this is the last page. */
  nextCursor: string | null;
  hasMore: boolean;
}
/** Global category tab counts for the public problem list. */
export interface ProblemCategoryCountsResponse {
  categories: Array<{ name: string; count: number }>;
  uncategorized: number;
  total: number;
}
export interface ProblemFilterOptionsResponse {
  collections: Array<{ id: number; name: string }>;
  hasUncollected: boolean;
  /** Authors of visible practice problems (the Author filter's choices). */
  authors?: string[];
}
export type ProblemDetailResponse = ProblemDetail;
export type ContestProblemDetailResponse = ProblemDetail;

export type ContestListResponse = Contest[];
export type ContestDetailResponse = Contest;
export type ContestProblemsResponse = ProblemBase[];
export type ContestScoreboardResponse = ContestScoreboardPayload;

export interface SubmitResponse extends ApiMessageResponse {
  submissionId: number;
  isContestSubmission: boolean;
}

export type SubmissionsResponse = SubmissionSummary[];
export type SubmissionDetailResponse = SubmissionDetail;
export type ProblemSearchResponse = ProblemSuggestion[];
export type UserSearchResponse = UserSuggestion[];


/** Paged admin user list (ADMIN-008): rows + total count + paging echo. */
export interface AdminUsersPageResponse {
  users: AdminUser[];
  total: number;
  page: number;
  limit: number;
}
export type AdminAuthorsResponse = Array<Pick<AdminUser, 'id' | 'username'>>;
export type AdminCreateUserResponse = AdminUser;
export type AdminUpdateUserResponse = AdminUser;
export interface AdminBulkSubmissionLockResponse {
  updatedIds: number[];
  skippedIds: number[];
}

export interface BatchCreateUsersResponse extends ApiMessageResponse {
  users: BatchCreatedUser[];
}

/** One page of the admin problem list (GET /admin/problems). */
export interface AdminProblemsPageResponse {
  problems: AdminProblem[];
  /** Opaque token for the next page; null when this is the last page. */
  nextCursor: string | null;
  hasMore: boolean;
  /** Distinct author filter options over the whole pool. */
  authors: Array<{ name: string }>;
  /** True when at least one problem has an empty/NULL author. */
  hasUnauthoredProblems: boolean;
  /** All matching standalone problems, independent of cursor/page size. */
  bulkEligibleCount: number;
  /** Every problem matching the filters and the view. */
  total?: number;
  /** Per-tab counts under the same filters. */
  viewCounts?: AdminProblemViewCounts;
}
/** Management tabs of the admin problem list. */
export type AdminProblemView = 'attention' | 'hidden' | 'in_contest' | 'header';
export type AdminProblemViewCounts = Record<'all' | AdminProblemView, number>;
export type AdminProblemSort = 'id' | 'title' | 'difficulty' | 'tests';
/** Filter surface for the admin problem list (server-side pagination). */
export interface AdminProblemsQuery {
  search?: string;
  collection?: 'none' | 'all' | number;
  visibility?: 'all' | 'visible' | 'hidden';
  author?: 'none' | 'all' | string;
  view?: AdminProblemView;
  difficultyMin?: number;
  difficultyMax?: number;
  /** Comma-separated categories; any matches. */
  category?: string;
  type?: 'standard' | 'header';
  sort?: AdminProblemSort;
  order?: 'asc' | 'desc';
  limit?: number;
  cursor?: string | null;
}
export type AdminProblemDetailResponse = ProblemDetail;

export type ProblemFileRole = 'grader' | 'starter';

/** GET /admin/problems/:id/files */
export interface ProblemFilesResponse {
  problem_type: 'standard' | 'header';
  submission_filename: string | null;
  files: Array<{ role: ProblemFileRole; filename: string; bytes: number }>;
}

// --- Admin testcase viewer (GET /admin/problems/:id/testcases) -----------

/** Metadata row of the default (list) response — never carries content. */
export interface TestcaseMetadataResponse {
  case_number: number;
  input_bytes: number;
  output_bytes: number;
}

export interface TestcaseListResponse {
  testcases: TestcaseMetadataResponse[];
  total: number;
}

/** One side (input or output) of a single fetched case. */
export interface TestcaseViewPart {
  /** True content size in bytes (before API truncation). */
  bytes: number;
  truncated: boolean;
  content: string;
}

export interface TestcaseViewResponse {
  caseNumber: number;
  input: TestcaseViewPart;
  output: TestcaseViewPart;
}

export interface ProblemExportResponse extends ApiMessageResponse {
  data?: Blob;
}

export interface BatchUploadStartResponse {
  progressId?: string;
  added?: string[];
  skipped?: string[];
  errors?: Array<{ directory: string; message: string }>;
}

export type UploadProgressResponse = UploadProgress;

export type RegistrationSettingsResponse = RegistrationSettings;

export type PasswordChangeSettingsResponse = PasswordChangeSettings;

export type SiteConfigResponse = SiteConfig;

export interface SiteAccessModeUpdateResponse extends ApiMessageResponse {
  accessMode: 'public' | 'private';
}

export interface RegistrationSettingsUpdateResponse extends ApiMessageResponse {
  enabled: boolean;
}

export interface ContestMutationResponse extends ApiMessageResponse {
  contest?: Contest;
}

export interface ProblemMutationResponse extends ApiMessageResponse {
  id?: string;
}

export interface ContestProblemsMutationResponse extends ApiMessageResponse {
  movedProblems?: ProblemBase[];
}

export interface ContestVisibilityMutationResponse extends ApiMessageResponse {
  contest: Pick<Contest, 'id' | 'title' | 'is_visible'>;
}

export interface RejudgeResponse {
  /** Submissions accepted for rejudge (reset + enqueued). */
  queued: number;
  /** Non-judgeable rows excluded from the rejudge. */
  skipped: number;
  /** Rows excluded because a judge was already in flight for them. */
  busy?: number;
}

/** GET /admin/contests/:id/participants */
export interface AdminContestParticipant {
  user_id: number;
  username: string;
  joined_at: string;
}

/** GET /search/index: mirrors SearchIndex* in backend/types/service.ts. */
export interface SearchIndexProblem {
  id: string;
  title: string;
  difficulty: number | null;
  type: 'standard' | 'header';
  status: 'solved' | 'attempted' | null;
  hidden?: true;
}

export interface SearchIndexLesson {
  slug: string;
  title: string;
  trackSlug: string;
  trackTitle: string;
  completed: boolean;
  hidden?: true;
}

export interface SearchIndexContest {
  id: number;
  title: string;
  status: string;
  startTime: string;
  endTime: string;
  hidden?: true;
}

export interface SearchIndexSubmission {
  id: number;
  problemId: string;
  problemTitle: string;
  status: string;
  score: number | null;
  submittedAt: string;
}

/** The Spotlight palette's whole searchable corpus, fetched once per session. */
export interface SearchIndex {
  problems: SearchIndexProblem[];
  lessons: SearchIndexLesson[];
  contests: SearchIndexContest[];
  recent: { continue: HomeContinue | null; submissions: SearchIndexSubmission[] } | null;
}
