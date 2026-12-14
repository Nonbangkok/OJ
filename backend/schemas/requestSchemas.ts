import { z } from 'zod';
import { seedSchema } from '../authoring/protocol';
import { validateProblemFilename, validateSubmissionFilename } from '../utils/problemFilename';
import { LESSON_ASSET_NAME_PATTERN, LESSON_SLUG_MAX_LENGTH, LESSON_SLUG_PATTERN } from '../constants/lessons';
import {
  ADMIN_USER_LIST_CONFIG,
  AUTHORING_VALIDATION,
  PROBLEM_CATEGORIES,
  PROBLEM_DIFFICULTY_MAX,
  PROBLEM_DIFFICULTY_MIN,
  PROBLEM_DIFFICULTY_STEP,
  PROBLEM_LIST_CONFIG,
  PROBLEM_FILE_ROLES,
  PROBLEM_TYPES,
  ADMIN_PROBLEM_VIEWS,
  ADMIN_PROBLEM_SORTS,
  PROBLEM_VALIDATION,
  STATEMENT_ASSET,
  STRING_LIMITS,
  SUBMISSION_QUERY_CONFIG,
  SUBMISSION_STATUS,
  SUBMISSION_VALIDATION,
  SUPPORTED_LANGUAGES,
  USER_ROLES,
  USER_VALIDATION,
} from '../constants';

const nonEmptyString = z.string().trim().min(1);

export const CHUNKED_BATCH_UPLOAD_CHUNK_BYTES = 25 * 1024 * 1024;
export const CHUNKED_BATCH_UPLOAD_MAX_FILE_BYTES = 2 * 1024 * 1024 * 1024;

/** Body accepted when a client begins a chunked batch ZIP upload. */
export const chunkedBatchUploadInitSchema = z.object({
  fileName: nonEmptyString.max(255),
  fileSize: z.number().int().positive().max(CHUNKED_BATCH_UPLOAD_MAX_FILE_BYTES),
  totalChunks: z.number().int().positive(),
}).strict().refine(
  ({ fileSize, totalChunks }) => totalChunks === Math.ceil(fileSize / CHUNKED_BATCH_UPLOAD_CHUNK_BYTES),
  { message: 'totalChunks must match the file size and chunk size', path: ['totalChunks'] },
);

/** Body accepted when a client asks to assemble a completed chunked upload. */
export const chunkedBatchUploadCompleteSchema = z.object({
  uploadId: z.string().uuid(),
}).strict();
// Categories must come from the fixed list. An empty array means
// uncategorized. Deduplicated and sorted on the way in so equal sets always
// compare equal (the publish provenance guard relies on that).
const problemCategories = z.preprocess(
  (value) => {
    if (value === null || value === undefined) return [];
    if (typeof value === 'string') return value === '' ? [] : [value];
    if (Array.isArray(value)) return [...new Set(value)].sort();
    return value;
  },
  z.array(z.enum(PROBLEM_CATEGORIES)),
);
// Difficulty on the 800–3500 step-100 scale, or null/undefined (Unrated).
const problemDifficulty = z.number().int()
  .min(PROBLEM_DIFFICULTY_MIN)
  .max(PROBLEM_DIFFICULTY_MAX)
  .refine((value) => value % PROBLEM_DIFFICULTY_STEP === 0, {
    message: `difficulty must be a multiple of ${PROBLEM_DIFFICULTY_STEP}`,
  })
  .nullable()
  .optional();
export const expectedRevisionSchema = z.object({
  expectedRevision: z.number().int().positive().max(2147483647),
}).strict();
export const generateAuthoringJobSchema = z.object({
  expectedRevision: z.number().int().positive().max(2147483647),
  seed: seedSchema,
}).strict();
const optionalTrimmedString = z.string().trim().optional();
const dateTimeString = z.string().refine((value) => !Number.isNaN(Date.parse(value)), {
  message: 'Invalid datetime format',
});
const authoringSource = z.string().refine(
  (value) => Buffer.byteLength(value, 'utf8') <= AUTHORING_VALIDATION.MAX_SOURCE_BYTES,
  { message: `Content must not exceed ${AUTHORING_VALIDATION.MAX_SOURCE_BYTES} UTF-8 bytes` },
);
const parseOptionalInteger = (value: unknown): unknown => {
  if (value === '' || value === 'null') {
    return null;
  }
  if (typeof value === 'string' && /^\d+$/.test(value)) {
    return Number(value);
  }
  return value;
};
const optionalBooleanFromForm = z.preprocess(
  (value) => value === 'true' ? true : value === 'false' ? false : value,
  z.boolean().optional(),
);
const positiveIntegerFromForm = z.preprocess(
  (value) => typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value,
  z.number().int().positive(),
);

// Common schemas
// :id params for the users/submissions/contests tables (SERIAL ids). A
// non-numeric id previously reached Postgres as-is and blew up as a 500
// cast error (SUB-003); rejecting it here returns a 400 before any query.
export const idParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

// :id params for problem routes — problems use VARCHAR(50) string ids
// (e.g. "aplusb"), so this stays a string schema.
export const problemIdParamSchema = z.object({
  id: nonEmptyString.max(50),
});

export const problemFileRoleParamSchema = z.object({
  id: nonEmptyString.max(50),
  role: z.enum(PROBLEM_FILE_ROLES),
});

export const problemFileParamSchema = problemFileRoleParamSchema.extend({
  filename: z.string().superRefine((name, ctx) => {
    const error = validateProblemFilename(name);
    if (error) ctx.addIssue({ code: 'custom', message: error });
  }),
});

export const usernameParamSchema = z.object({
  username: nonEmptyString.max(STRING_LIMITS.USERNAME),
});

// Auth schemas
export const registerSchema = z.object({
  username: z.string().trim().min(USER_VALIDATION.MIN_USERNAME_LENGTH).max(STRING_LIMITS.USERNAME),
  password: z.string().min(USER_VALIDATION.MIN_PASSWORD_LENGTH).max(STRING_LIMITS.PASSWORD),
});

export const loginSchema = z.object({
  username: nonEmptyString.max(STRING_LIMITS.USERNAME),
  password: nonEmptyString.max(STRING_LIMITS.PASSWORD),
});

// AUTH-004: self-service password change. The current password is verified
// against the stored bcrypt hash before the new one is accepted; the new
// password carries the same policy as registration.
export const changePasswordSchema = z.object({
  currentPassword: nonEmptyString.max(STRING_LIMITS.PASSWORD),
  newPassword: z.string().min(USER_VALIDATION.MIN_PASSWORD_LENGTH).max(STRING_LIMITS.PASSWORD),
});

// AUTH-004: admin-set password reset — the admin supplies the new password
// directly (no email infrastructure exists for a temp-password flow).
export const adminResetUserPasswordSchema = z.object({
  newPassword: z.string().min(USER_VALIDATION.MIN_PASSWORD_LENGTH).max(STRING_LIMITS.PASSWORD),
});

export const updateAdminUserSubmissionLockSchema = z.object({
  locked: z.boolean(),
});

export const updateAdminUsersSubmissionLockSchema = z.object({
  ids: z.array(z.number().int().positive().max(2147483647))
    .min(1).max(ADMIN_USER_LIST_CONFIG.MAX_LIMIT)
    .refine((ids) => new Set(ids).size === ids.length, 'User IDs must be unique'),
  locked: z.boolean(),
}).strict();

// Admin schemas
// The create endpoint sits behind requireAdmin, so allowing role 'admin'
// here (mirroring updateAdminUserSchema) does not widen the authorization
// surface — an admin can already grant admin via the update route.
export const createAdminUserSchema = z.object({
  username: z.string().trim().min(USER_VALIDATION.MIN_USERNAME_LENGTH).max(STRING_LIMITS.USERNAME),
  password: z.string().min(USER_VALIDATION.MIN_PASSWORD_LENGTH).max(STRING_LIMITS.PASSWORD),
  role: z.enum([USER_ROLES.USER, USER_ROLES.STAFF, USER_ROLES.ADMIN]),
});

export const updateAdminUserSchema = z.object({
  username: z.string().trim().min(USER_VALIDATION.MIN_USERNAME_LENGTH).max(STRING_LIMITS.USERNAME),
  role: z.enum([USER_ROLES.USER, USER_ROLES.STAFF, USER_ROLES.ADMIN]),
});

// ADMIN-008: paged admin user list. Defaults keep page 1 at the default limit.
export const adminUsersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(ADMIN_USER_LIST_CONFIG.MAX_LIMIT)
    .default(ADMIN_USER_LIST_CONFIG.DEFAULT_LIMIT),
  search: z.string().trim().max(STRING_LIMITS.USERNAME).optional(),
  role: z.enum(['all', USER_ROLES.USER, USER_ROLES.STAFF, USER_ROLES.ADMIN]).default('all'),
  locked: z.enum(['locked', 'unlocked']).optional(),
}).strict();

export const adminUsersRoleBodySchema = z.object({
  ids: z.array(z.number().int().positive()).min(1).max(500)
    .refine((ids) => new Set(ids).size === ids.length, 'User ids must be unique'),
  role: z.enum([USER_ROLES.USER, USER_ROLES.STAFF, USER_ROLES.ADMIN]),
}).strict();

/** Difficulty bounds are multiples of 100 on the 800–3500 scale (shared by the public and admin lists). */
const difficultyBound = z.coerce.number().int()
  .min(PROBLEM_DIFFICULTY_MIN)
  .max(PROBLEM_DIFFICULTY_MAX)
  .refine((value) => value % PROBLEM_DIFFICULTY_STEP === 0, {
    message: `difficulty bound must be a multiple of ${PROBLEM_DIFFICULTY_STEP}`,
  });
const problemCategoryFilter = z.string()
  .transform(value => value.split(','))
  .pipe(z.array(z.enum(['Uncategorized', ...PROBLEM_CATEGORIES] as [string, ...string[]]))
    .min(1)
    .max(PROBLEM_CATEGORIES.length + 1)
    .refine(categories => new Set(categories).size === categories.length, 'categories must be unique'))
  .transform(categories => categories.join(','));

/**
 * Admin problem list (GET /admin/problems): keyset pagination plus the
 * filter-bar surface. `collection` accepts 'all' | 'none' | a numeric id;
 * `visibility` accepts 'all' | 'visible' | 'hidden'; `author` accepts
 * 'all' | 'none' | an exact author name. Everything is optional and
 * defaults to the unfiltered first page.
 */
export const adminProblemFiltersSchema = z.object({
  search: z.string().trim().max(STRING_LIMITS.TITLE).optional(),
  collection: z.union([z.literal('all'), z.literal('none'), z.coerce.number().int().positive()]).optional(),
  visibility: z.enum(['all', 'visible', 'hidden']).optional(),
  author: z.string().trim().max(STRING_LIMITS.AUTHOR).optional(),
  /** Management view tab: needs attention, hidden (standalone), in a contest, header problems. */
  view: z.enum(ADMIN_PROBLEM_VIEWS).optional(),
  difficultyMin: difficultyBound.optional(),
  difficultyMax: difficultyBound.optional(),
  category: problemCategoryFilter.optional(),
  type: z.enum(PROBLEM_TYPES).optional(),
}).strict();

export const adminProblemsQuerySchema = adminProblemFiltersSchema.extend({
  sort: z.enum(ADMIN_PROBLEM_SORTS).optional(),
  order: z.enum(['asc', 'desc']).optional(),
  limit: z.coerce.number().int().min(1).max(PROBLEM_LIST_CONFIG.MAX_LIMIT).optional(),
  cursor: z.string().min(1).max(2048).optional(),
}).strict().refine(
  ({ sort, order }) => order === undefined || sort !== undefined,
  { message: 'order requires sort' },
).refine(
  ({ difficultyMin, difficultyMax }) => difficultyMin === undefined || difficultyMax === undefined || difficultyMin <= difficultyMax,
  { message: 'difficultyMin must not exceed difficultyMax' },
);

export const adminProblemsVisibilitySchema = z.object({
  isVisible: z.boolean(),
  filters: adminProblemFiltersSchema.default({}),
}).strict();

/**
 * One change applied to every selected problem: set (or clear, with null) the
 * difficulty, and add or remove categories. At least one change is required.
 */
export const adminProblemsBulkMetadataSchema = z.object({
  problemIds: z.array(nonEmptyString.max(50)).min(1).max(5000)
    .refine((ids) => new Set(ids).size === ids.length, 'problemIds must not contain duplicates'),
  difficulty: problemDifficulty,
  addCategories: z.array(z.enum(PROBLEM_CATEGORIES)).max(PROBLEM_CATEGORIES.length).optional(),
  removeCategories: z.array(z.enum(PROBLEM_CATEGORIES)).max(PROBLEM_CATEGORIES.length).optional(),
}).strict().refine(
  ({ difficulty, addCategories = [], removeCategories = [] }) => difficulty !== undefined || addCategories.length > 0 || removeCategories.length > 0,
  { message: 'Choose a difficulty or a category to change' },
);

/** IDs selected from the currently loaded admin problem rows for bulk deletion. */
export const adminProblemsBulkDeleteSchema = z.object({
  problemIds: z.array(nonEmptyString.max(50)).min(1).max(5000),
}).strict().refine(({ problemIds }) => new Set(problemIds).size === problemIds.length, {
  message: 'problemIds must not contain duplicates',
  path: ['problemIds'],
});

export const batchCreateUsersSchema = z.object({
  prefix: nonEmptyString.max(STRING_LIMITS.PREFIX),
  count: z.number().int().min(1).max(USER_VALIDATION.BATCH_MAX_COUNT),
});

export const updateRegistrationSettingSchema = z.object({
  enabled: z.boolean(),
});

export const updatePasswordChangeSettingSchema = z.object({
  enabled: z.boolean(),
});

export const updateSiteAccessModeSchema = z.object({
  accessMode: z.enum(['public', 'private']),
});

// Contest schemas
export const contestIdParamSchema = idParamSchema;

export const contestProblemParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
  problemId: nonEmptyString,
});

export const contestBodySchema = z.object({
  title: nonEmptyString.max(STRING_LIMITS.TITLE),
  description: optionalTrimmedString,
  startTime: dateTimeString,
  endTime: dateTimeString,
});

export const contestProblemOrderBodySchema = z.object({
  problemIds: z.array(nonEmptyString).min(1).max(100)
    .refine((ids) => new Set(ids).size === ids.length, 'Problem ids must be unique'),
});

export const moveContestProblemsBodySchema = z.object({
  problemIds: z.array(nonEmptyString).min(1),
  action: z.enum(['move_to_contest', 'move_to_main']),
});

// Problem schemas
const problemTypeFields = {
  problem_type: z.enum(PROBLEM_TYPES).optional(),
  submission_filename: z.string().nullable().optional(),
};

/** A supplied submission filename must be a valid header name (checked for header problems). */
const refineSubmissionFilename = (
  value: { problem_type?: (typeof PROBLEM_TYPES)[number]; submission_filename?: string | null },
  ctx: z.RefinementCtx,
): void => {
  if (value.problem_type === 'standard') return;
  if (typeof value.submission_filename === 'string') {
    const error = validateSubmissionFilename(value.submission_filename);
    if (error) {
      ctx.addIssue({ code: 'custom', path: ['submission_filename'], message: error });
    }
  }
};

/** Must match problems.id VARCHAR(50); a longer id passes Zod but 500s on the INSERT/UPDATE. */
const problemIdField = nonEmptyString.max(AUTHORING_VALIDATION.MAX_PROBLEM_ID_LENGTH);

export const createProblemSchema = z.object({
  id: problemIdField,
  title: z.string().trim().min(PROBLEM_VALIDATION.MIN_TITLE_LENGTH).max(STRING_LIMITS.TITLE),
  author: z.string().trim().min(PROBLEM_VALIDATION.MIN_AUTHOR_LENGTH).max(STRING_LIMITS.AUTHOR),
  categories: problemCategories.optional(),
  difficulty: problemDifficulty,
  collection_id: z.number().int().positive().nullable().optional(),
  time_limit_ms: z.number().int().min(PROBLEM_VALIDATION.MIN_TIME_LIMIT_MS),
  memory_limit_mb: z.number().int().min(PROBLEM_VALIDATION.MIN_MEMORY_LIMIT_MB),
  ...problemTypeFields,
}).superRefine(refineSubmissionFilename);

export const updateProblemSchema = z.object({
  id: problemIdField,
  title: z.string().trim().min(PROBLEM_VALIDATION.MIN_TITLE_LENGTH).max(STRING_LIMITS.TITLE).optional(),
  author: z.string().trim().min(PROBLEM_VALIDATION.MIN_AUTHOR_LENGTH).max(STRING_LIMITS.AUTHOR).optional(),
  categories: problemCategories.optional(),
  difficulty: problemDifficulty,
  collection_id: z.number().int().positive().nullable().optional(),
  time_limit_ms: z.number().int().min(PROBLEM_VALIDATION.MIN_TIME_LIMIT_MS).optional(),
  memory_limit_mb: z.number().int().min(PROBLEM_VALIDATION.MIN_MEMORY_LIMIT_MB).optional(),
  ...problemTypeFields,
}).superRefine(refineSubmissionFilename);

export const updateProblemVisibilitySchema = z.object({
  isVisible: z.boolean(),
});

export const updateContestVisibilitySchema = z.object({
  isVisible: z.boolean(),
}).strict();

// Problem Collections (organizational groups, distinct from categories)
const collectionName = z.string().trim().min(1).max(STRING_LIMITS.COLLECTION_NAME);

export const createCollectionSchema = z.object({
  name: collectionName,
});

export const updateCollectionSchema = z.object({
  name: collectionName,
}).strict();

export const collectionIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
}).strict();

export const collectionVisibilityBodySchema = z.object({
  isVisible: z.boolean(),
}).strict();

/**
 * Difficulty filtering/sorting plus keyset pagination for the user-facing
 * problem list (/problems-with-stats). difficultyMin/Max are inclusive and
 * exclude Unrated (NULL) problems; sort=difficulty puts NULLs last in both
 * directions. `search` matches id/title (ILIKE, server-side); `category`
 * filters by one or more comma-separated categories from the closed list; any
 * selected category may match, and 'Uncategorized' includes empty category
 * arrays. `cursor` is the opaque
 * next-page token returned by the previous response — it encodes the last
 * row's sort key and is only valid for the same sort/order.
 */
const problemListFilterShape = {
  difficultyMin: difficultyBound.optional(),
  difficultyMax: difficultyBound.optional(),
  search: z.string().trim().max(STRING_LIMITS.TITLE).optional(),
  category: problemCategoryFilter.optional(),
  author: z.string().trim().min(1).max(STRING_LIMITS.AUTHOR).optional(),
  collection: z.union([z.literal('none'), z.coerce.number().int().positive()]).optional(),
  /** Standard problems or header problems (the student submits a header the grader compiles). */
  type: z.enum(PROBLEM_TYPES).optional(),
};
const difficultyRangeOrdered = ({ difficultyMin, difficultyMax }: { difficultyMin?: number; difficultyMax?: number }) =>
  difficultyMin === undefined || difficultyMax === undefined || difficultyMin <= difficultyMax;

/** GET /problem-status-counts: the list filters only (no paging, sort or status). */
export const problemStatusCountsQuerySchema = z.object(problemListFilterShape).strict().refine(
  difficultyRangeOrdered,
  { message: 'difficultyMin must not exceed difficultyMax' },
);

export const problemsWithStatsQuerySchema = z.object({
  status: z.enum(['solved', 'attempted', 'unsolved']).optional(),
  difficultyMin: difficultyBound.optional(),
  difficultyMax: difficultyBound.optional(),
  sort: z.enum(['difficulty']).optional(),
  order: z.enum(['asc', 'desc']).optional(),
  search: z.string().trim().max(STRING_LIMITS.TITLE).optional(),
  category: problemCategoryFilter.optional(),
  author: z.string().trim().min(1).max(STRING_LIMITS.AUTHOR).optional(),
  collection: z.union([z.literal('none'), z.coerce.number().int().positive()]).optional(),
  type: z.enum(PROBLEM_TYPES).optional(),
  limit: z.coerce.number().int().min(1).max(PROBLEM_LIST_CONFIG.MAX_LIMIT).optional(),
  cursor: z.string().min(1).max(2048).optional(),
}).refine(
  ({ difficultyMin, difficultyMax }) =>
    difficultyMin === undefined || difficultyMax === undefined || difficultyMin <= difficultyMax,
  { message: 'difficultyMin must not exceed difficultyMax' },
).refine(
  ({ sort, order }) => order === undefined || sort !== undefined,
  { message: 'order requires sort' },
);

export const progressIdParamSchema = z.object({
  progressId: nonEmptyString,
});

/**
 * Single-case selection for the admin testcase viewer
 * (GET /admin/problems/:id/testcases). Absent => metadata-only list;
 * present => one full case (subject to TESTCASE_VIEWER_CONFIG truncation).
 */
export const problemTestcasesQuerySchema = z.object({
  caseNumber: z.coerce.number().int().positive().optional(),
}).strict();

export const problemExportSchema = z.object({
  problemIds: z.array(nonEmptyString).min(1),
});

// Problem Authoring schemas
export const problemDraftIdParamSchema = z.object({
  id: z.string().uuid(),
}).strict();

export const authorProfileIdParamSchema = problemDraftIdParamSchema;

/** B8: GET /admin/author-profiles/user-candidates */
export const authorProfileUserCandidatesQuerySchema = z.object({
  q: z.string().trim().min(1).max(50),
});

export const compileAuthoringJobSchema = z.object({
  expectedRevision: z.number().int().positive().max(AUTHORING_VALIDATION.MAX_INT),
  target: z.enum(['solution', 'generator']).default('solution'),
}).strict();

export const draftAssetParamsSchema = z.object({
  id: z.string().uuid(),
  assetId: z.string().uuid(),
}).strict();

/**
 * GET /admin/authoring/drafts query. `scope=mine` filters to drafts whose
 * author identity matches the logged-in username (see
 * listProblemDrafts in authoringDraftQueryService).
 */
export const listProblemDraftsQuerySchema = z.object({
  scope: z.enum(['all', 'mine']).default('all'),
}).strict();

const authorProfileFields = {
  userId: z.preprocess(
    parseOptionalInteger,
    z.number().int().positive().nullable(),
  ),
  akaName: nonEmptyString.max(AUTHORING_VALIDATION.MAX_AKA_NAME_LENGTH),
  realName: nonEmptyString.max(AUTHORING_VALIDATION.MAX_REAL_NAME_LENGTH),
  defaultLanguage: nonEmptyString.max(AUTHORING_VALIDATION.MAX_LANGUAGE_LENGTH),
  countryCode: z.string().regex(/^[A-Z]{3}$/),
};

export const createAuthorProfileSchema = z.object({
  ...authorProfileFields,
  userId: authorProfileFields.userId.default(null),
}).strict();

export const updateAuthorProfileSchema = z.object({
  userId: z.preprocess(
    parseOptionalInteger,
    z.number().int().positive().nullable().optional(),
  ),
  akaName: authorProfileFields.akaName.optional(),
  realName: authorProfileFields.realName.optional(),
  defaultLanguage: authorProfileFields.defaultLanguage.optional(),
  countryCode: authorProfileFields.countryCode.optional(),
  removeProfileImage: optionalBooleanFromForm,
  // Confirmation gate for the profile auto-sync cascade: set after the client
  // has shown the affected-draft/published-problem counts to the admin.
  confirmed: optionalBooleanFromForm,
}).strict();

/** A header problem's submission file name (`student.h`): a `.h`/`.hpp` name with no path. */
const draftSubmissionFilename = z.string().superRefine((name, ctx) => {
  const error = validateSubmissionFilename(name);
  if (error) ctx.addIssue({ code: 'custom', message: error });
});

const editableProblemDraftFields = {
  problemId: nonEmptyString.max(AUTHORING_VALIDATION.MAX_PROBLEM_ID_LENGTH),
  title: nonEmptyString.max(AUTHORING_VALIDATION.MAX_TITLE_LENGTH),
  authorProfileId: z.string().uuid().nullable(),
  authorAkaName: nonEmptyString.max(AUTHORING_VALIDATION.MAX_AKA_NAME_LENGTH),
  authorRealName: nonEmptyString.max(AUTHORING_VALIDATION.MAX_REAL_NAME_LENGTH),
  language: nonEmptyString.max(AUTHORING_VALIDATION.MAX_LANGUAGE_LENGTH),
  countryCode: z.string().regex(/^[A-Z]{3}$/),
  categories: problemCategories,
  difficulty: problemDifficulty,
  timeLimitMs: z.number().int().min(PROBLEM_VALIDATION.MIN_TIME_LIMIT_MS)
    .max(AUTHORING_VALIDATION.MAX_INT),
  memoryLimitMb: z.number().int().min(PROBLEM_VALIDATION.MIN_MEMORY_LIMIT_MB)
    .max(AUTHORING_VALIDATION.MAX_INT),
  statementHtml: authoringSource,
  solutionCpp: authoringSource,
  generatorCpp: authoringSource.nullable(),
  templateVersion: nonEmptyString.max(AUTHORING_VALIDATION.MAX_TEMPLATE_VERSION_LENGTH),
  problemType: z.enum(PROBLEM_TYPES),
  submissionFilename: draftSubmissionFilename,
};

export const createProblemDraftSchema = z.object({
  ...editableProblemDraftFields,
  authorProfileId: editableProblemDraftFields.authorProfileId.default(null),
  authorAkaName: editableProblemDraftFields.authorAkaName.optional(),
  authorRealName: editableProblemDraftFields.authorRealName.optional(),
  language: editableProblemDraftFields.language.optional(),
  countryCode: editableProblemDraftFields.countryCode.optional(),
  categories: editableProblemDraftFields.categories.default([]),
  difficulty: editableProblemDraftFields.difficulty.default(null),
  statementHtml: editableProblemDraftFields.statementHtml.default(''),
  solutionCpp: editableProblemDraftFields.solutionCpp.default(''),
  generatorCpp: editableProblemDraftFields.generatorCpp.default(null),
  templateVersion: editableProblemDraftFields.templateVersion.default('red-gate-v1'),
  problemType: editableProblemDraftFields.problemType.default('standard'),
  submissionFilename: editableProblemDraftFields.submissionFilename.optional(),
}).strict().superRefine((value, context) => {
  if (value.problemType === 'standard' && value.submissionFilename !== undefined) {
    context.addIssue({
      code: 'custom',
      path: ['submissionFilename'],
      message: 'Only header problems have a submission file name',
    });
  }
  if (value.authorProfileId !== null) {
    return;
  }
  for (const field of ['authorAkaName', 'authorRealName', 'language', 'countryCode'] as const) {
    if (value[field] === undefined) {
      context.addIssue({
        code: 'custom',
        path: [field],
        message: `${field} is required when no author profile is selected`,
      });
    }
  }
});

export const refreshProblemDraftAuthorSchema = z.object({
  expectedRevision: z.number().int().positive(),
}).strict();

export const createStatementAssetSchema = z.object({
  expectedRevision: positiveIntegerFromForm,
  filename: nonEmptyString.max(STATEMENT_ASSET.MAX_FILENAME_LENGTH).optional(),
}).strict();

export const deleteStatementAssetQuerySchema = z.object({
  expectedRevision: positiveIntegerFromForm,
}).strict();

export const updateProblemDraftSchema = z.object({
  expectedRevision: z.number().int().positive(),
  problemId: editableProblemDraftFields.problemId.optional(),
  title: editableProblemDraftFields.title.optional(),
  authorProfileId: editableProblemDraftFields.authorProfileId.optional(),
  authorAkaName: editableProblemDraftFields.authorAkaName.optional(),
  authorRealName: editableProblemDraftFields.authorRealName.optional(),
  language: editableProblemDraftFields.language.optional(),
  countryCode: editableProblemDraftFields.countryCode.optional(),
  categories: editableProblemDraftFields.categories.optional(),
  difficulty: editableProblemDraftFields.difficulty.optional(),
  timeLimitMs: editableProblemDraftFields.timeLimitMs.optional(),
  memoryLimitMb: editableProblemDraftFields.memoryLimitMb.optional(),
  statementHtml: editableProblemDraftFields.statementHtml.optional(),
  solutionCpp: editableProblemDraftFields.solutionCpp.optional(),
  generatorCpp: editableProblemDraftFields.generatorCpp.optional(),
  templateVersion: editableProblemDraftFields.templateVersion.optional(),
  problemType: editableProblemDraftFields.problemType.optional(),
  submissionFilename: editableProblemDraftFields.submissionFilename.optional(),
}).strict().refine(
  ({ expectedRevision: _expectedRevision, ...updates }) => Object.keys(updates).length > 0,
  { message: 'At least one draft field must be provided' },
).refine(
  ({ problemType, submissionFilename }) => problemType !== 'standard' || submissionFilename === undefined,
  { message: 'Only header problems have a submission file name', path: ['submissionFilename'] },
);

/** :id + :role of the draft grader/starter file routes. */
export const draftFileRoleParamsSchema = z.object({
  id: z.string().uuid(),
  role: z.enum(PROBLEM_FILE_ROLES),
}).strict();

/** :id + :role + :filename of one draft grader/starter file. */
export const draftFileParamsSchema = draftFileRoleParamsSchema.extend({
  filename: z.string().superRefine((name, ctx) => {
    const error = validateProblemFilename(name);
    if (error) ctx.addIssue({ code: 'custom', message: error });
  }),
}).strict();

/** Multipart text field of a draft file upload (the files themselves are multer's). */
export const draftFileUploadBodySchema = z.object({
  expectedRevision: positiveIntegerFromForm,
}).strict();

export const draftFileDeleteQuerySchema = z.object({
  expectedRevision: positiveIntegerFromForm,
}).strict();

// Submission schemas
// Highest page requestable on the submissions list. Guards pathological
// offsets; combined with LIST_LIMIT this reaches the newest 100k submissions.
export const SUBMISSION_QUERY_PAGE_MAX = 500;

export const submitSchema = z.object({
  problemId: nonEmptyString,
  language: z.enum(SUPPORTED_LANGUAGES),
  code: nonEmptyString.max(SUBMISSION_VALIDATION.MAX_CODE_LENGTH),
  contestId: nonEmptyString.optional(),
});

export const submissionsQuerySchema = z.object({
  filter: optionalTrimmedString,
  problemId: optionalTrimmedString,
  contestId: optionalTrimmedString,
  filterProblemId: optionalTrimmedString,
  filterUserId: optionalTrimmedString,
  verdict: z.enum(Object.values(SUBMISSION_STATUS) as [string, ...string[]]).optional(),
  // SUB-004: page-based access past the hard 200-row cap. Page 1 (default)
  // is the previous behavior; the cap per page stays at LIST_LIMIT.
  page: z.coerce.number().int().min(1).max(SUBMISSION_QUERY_PAGE_MAX).default(1),
}).strict();

/** GET /scoreboard: the global XP ranking window and page (B3). */
export const scoreboardQuerySchema = z.object({
  window: z.enum(['all', 'week']).default('all'),
  page: z.coerce.number().int().min(1).max(10000).default(1),
}).strict();

export const searchQuerySchema = z.object({
  q: optionalTrimmedString,
  contestId: optionalTrimmedString,
});

export const searchIndexQuerySchema = z.object({}).strict();

export const submissionDetailQuerySchema = z.object({
  contestId: optionalTrimmedString,
});

// Analytics schemas
// days: 7/30/90 windowed, or 0 for all-time.
export const ANALYTICS_ALL_TIME_DAYS = 0;

export const analyticsOverviewQuerySchema = z.object({
  days: z.coerce.number().int().refine((d) => [0, 7, 30, 90].includes(d), {
    message: 'days must be 0, 7, 30, or 90',
  }).default(30),
});

export const analyticsUsersQuerySchema = z.object({
  search: z.string().trim().max(100).default(''),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
  sortBy: z.enum(['username', 'submissions', 'solved', 'acRate', 'lastActive']).default('submissions'),
  sortDir: z.enum(['asc', 'desc']).default('desc'),
});

export const analyticsProblemsQuerySchema = z.object({
  search: z.string().trim().max(100).default(''),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
  sortBy: z.enum(['title', 'category', 'submissions', 'accepted', 'acRate', 'solvers']).default('submissions'),
  sortDir: z.enum(['asc', 'desc']).default('desc'),
});

export const analyticsUserIdParamSchema = z.object({
  userId: z.coerce.number().int().positive(),
});

export const analyticsProblemIdParamSchema = z.object({
  problemId: nonEmptyString.max(50),
});

export const analyticsContestIdParamSchema = z.object({
  contestId: z.coerce.number().int().positive(),
});

/** :id params that must be positive integers (contest similarity etc.). */
export const numericContestIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const analyticsSubmissionsQuerySchema = z.object({
  problemId: z.string().trim().max(50).optional(),
  userId: z.coerce.number().int().positive().optional(),
  verdict: z.string().trim().max(50).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

/** Retention (idle/never-submitted) analytics query. */
export const analyticsRetentionQuerySchema = z.object({
  idleDays: z.coerce.number().int().min(1).max(365).default(30),
});

/** Which analysis dataset a CSV export covers. */
export const analyticsExportKindSchema = z.enum(['users', 'problems', 'submissions']);

export const analyticsExportQuerySchema = z.object({
  type: analyticsExportKindSchema,
  search: z.string().trim().max(100).optional(),
  problemId: z.string().trim().max(50).optional(),
  userId: z.coerce.number().int().positive().optional(),
  verdict: z.string().trim().max(50).optional(),
  sortBy: z.string().trim().max(30).optional(),
  sortDir: z.enum(['asc', 'desc']).optional(),
});

// ---------- Lessons (Learn) ----------

const lessonSlug = z.string().max(LESSON_SLUG_MAX_LENGTH).regex(LESSON_SLUG_PATTERN);

export const learnTrackParamsSchema = z.object({ trackSlug: lessonSlug });
export const learnLessonParamsSchema = z.object({ lessonSlug });
export const learnLessonAssetParamsSchema = z.object({
  lessonSlug,
  name: z.string().regex(LESSON_ASSET_NAME_PATTERN),
});

/** Problems use VARCHAR(50) string ids, like problemIdParamSchema. */
export const learnProblemParamsSchema = z.object({ problemId: nonEmptyString.max(50) });

export const lessonProgressBodySchema = z.object({ completed: z.boolean() }).strict();

/**
 * `?dryRun=1` previews; `?confirmRemovals=1` allows deleting completed lessons;
 * `?hideNewTracks=0` makes tracks the bundle adds visible at once (by default
 * they arrive hidden for review; existing tracks keep their visibility).
 */
const flagValue = z.enum(['0', '1', 'true', 'false']);
const queryFlag = flagValue.optional()
  .transform((value) => value === '1' || value === 'true');
const queryFlagDefaultOn = flagValue.optional()
  .transform((value) => value === undefined || value === '1' || value === 'true');
export const lessonImportQuerySchema = z.object({
  dryRun: queryFlag,
  confirmRemovals: queryFlag,
  hideNewTracks: queryFlagDefaultOn,
}).strict();

export const lessonTrackIdParamsSchema = z.object({ id: z.coerce.number().int().positive() });
export const lessonTrackVisibilityBodySchema = z.object({ isVisible: z.boolean() }).strict();
