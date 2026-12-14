import type { ProblemCategory } from '../../../utils/constants';

/** Standard (stdin/stdout program) or header (a student header compiled with a secret grader). */
export type DraftProblemType = 'standard' | 'header';
export const DEFAULT_SUBMISSION_FILENAME = 'student.h';

export interface DraftFields {
  problemId: string; title: string; authorProfileId: string | null;
  authorAkaName: string; authorRealName: string; language: string; countryCode: string;
  categories: readonly ProblemCategory[];
  /** Codeforces-like rating (800–3500 step 100); null = Unrated. */
  difficulty: number | null;
  timeLimitMs: number; memoryLimitMb: number; statementHtml: string;
  solutionCpp: string; generatorCpp: string | null; templateVersion: string;
  /** Locked once the draft has published a problem. */
  problemType: DraftProblemType;
  /** The header students submit (header drafts only, e.g. student.h); null on a standard draft. */
  submissionFilename: string | null;
}
/** Real testcase pairing facts from the DB (not the status lifecycle). */
export interface DraftTestcaseStats {
  total: number;
  withOutput: number;
}
export interface Draft extends DraftFields {
  id: string; revision: number; verifiedRevision: number | null;
  status: 'draft' | 'generated' | 'ready' | 'published';
  hasLatestPdf: boolean; latestPdfRevision: number | null; hasAuthorProfileImage: boolean;
  updatedAt: string; publishedAt: string | null;
  /** Only the detail read (GET) sends it; save, new-revision and profile refresh leave it out. */
  testcaseStats?: DraftTestcaseStats;
}
/** B7: GET /admin/authoring/drafts row. */
export interface DraftSummary {
  id: string; problemId: string; title: string; authorProfileId: string | null; authorAkaName: string;
  status: Draft['status']; revision: number; verifiedRevision: number | null;
  createdBy: number | null; createdAt: string; updatedAt: string; publishedAt: string | null;
  problemType?: DraftProblemType;
  readiness: {
    hasStatement: boolean; hasSolution: boolean; hasGenerator: boolean;
    testcases: DraftTestcaseStats;
    latestPdfRevision: number | null;
    latestJobs: Partial<Record<string, { status: string; revision: number }>>;
    activeJob: boolean;
    /** Grader and starter file counts (zero on a standard draft). */
    headerFiles?: { grader: number; starter: number };
  };
}
/** One grader or starter file of a header draft (GET /admin/authoring/drafts/:id/files). */
export interface DraftHeaderFile {
  role: 'grader' | 'starter';
  filename: string;
  sizeBytes: number;
  sha256: string;
  updatedAt: string;
  /** A starter header other than the submission file: students may `#include "name"` it. */
  studentIncludable: boolean;
}
export interface DraftHeaderFileList {
  problemType: DraftProblemType;
  submissionFilename: string | null;
  revision: number;
  files: DraftHeaderFile[];
}
export interface Profile {
  id: string;
  userId: number | null;
  akaName: string;
  realName: string;
  defaultLanguage: string;
  countryCode: string;
  hasProfileImage: boolean;
  createdAt: string;
  updatedAt: string;
  /** B8 (list only): drafts using the profile and the linked account's username. */
  draftCount?: number;
  linkedUsername?: string | null;
}
/** B8: GET /admin/author-profiles/user-candidates */
export interface UserCandidate {
  id: number; username: string; role: 'user' | 'staff' | 'admin';
  linkedProfile: { id: string; akaName: string } | null;
}
export interface Asset { id: string; filename: string; sizeBytes: number }
/** Gate response when an author-relevant profile edit would cascade to drafts. */
export interface ProfileUpdateConfirmation {
  confirmationRequired: true;
  affectedDrafts: number;
  affectedPublishedProblems: number;
  profile: Profile;
}
export interface TestcaseMetadata {
  id: string;
  caseNumber: number;
  filename: string;
  inputBytes: number;
  outputBytes: number | null;
  hasOutput: boolean;
  source: string;
  sourceRevision: number;
  createdAt: string;
  updatedAt: string;
}
export interface Job {
  id: string; draftId: string; draftRevision: number; jobType: string; status: string;
  createdAt: string; log?: string; errorCode: string | null; errorMessage: string | null;
  resultSummary?: {
    durationMs?: number; verifiedRevision?: number; errorCode?: string; warnings?: string[];
    pdf?: { sizeBytes: number; templateVersion: string };
    failedCase?: { caseNumber: number; durationMs: number };
    verification?: { checks: Record<string, string>; caseCount: number; totalTestcaseBytes: number;
      memoryLimitMb: number; peakMemoryBytes: null; warnings: string[];
      cases: { caseId: string; caseNumber: number; durationMs: number }[] };
  } | null;
}
export const draftBase = (id: string) => `/admin/authoring/drafts/${encodeURIComponent(id)}`;export const isActive = (job: Job) => ['queued', 'compiling', 'running'].includes(job.status);
/** One draft inside a profile-sync cascade (GET /admin/authoring/profile-syncs/:id). */
export interface ProfileSyncItem {
  draftId: string; problemId: string; title: string;
  status: 'pending' | 'syncing' | 'synced' | 'failed' | 'deferred';
  attempts: number; errorMessage: string | null;
  draftStatus: Draft['status']; published: boolean;
}
/** A profile-sync cascade run (list rows omit items). */
export interface ProfileSyncRun {
  id: string; profileId: string; profileAkaName?: string;
  status: 'queued' | 'running' | 'succeeded' | 'failed';
  resultSummary: { synced: number; failed: number; deferred: number; warnings?: string[] } | null;
  createdAt: string; startedAt?: string | null; finishedAt: string | null;
  progress: { total: number; synced: number; failed: number };
  items?: ProfileSyncItem[];
}
export const editableFields: (keyof DraftFields)[] = ['problemId', 'title', 'authorProfileId', 'authorAkaName',
  'authorRealName', 'language', 'countryCode', 'categories', 'difficulty', 'timeLimitMs', 'memoryLimitMb', 'statementHtml',
  'solutionCpp', 'generatorCpp', 'templateVersion', 'problemType', 'submissionFilename'];
