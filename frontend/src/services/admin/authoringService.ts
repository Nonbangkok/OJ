import api from '../api';
import type {
  Asset,
  Draft,
  DraftFields,
  DraftHeaderFile,
  DraftHeaderFileList,
  DraftSummary,
  Job,
  Profile,
  ProfileSyncRun,
  ProfileUpdateConfirmation,
  TestcaseMetadata,
  UserCandidate,
} from '../../features/admin/authoring/types';

const draftsBase = '/admin/authoring/drafts';
const profilesBase = '/admin/author-profiles';
const draftBase = (id: string) => `${draftsBase}/${encodeURIComponent(id)}`;
const testcasesBase = (id: string) => `${draftBase(id)}/testcases`;
const draftFilesBase = (id: string, role?: DraftHeaderFile['role']) =>
  `${draftBase(id)}/files${role ? `/${role}` : ''}`;

/**
 * The server derives the submission file name of a header draft (student.h by
 * default) and has none on a standard draft, so a null name is never sent.
 */
function withoutNullFilename<T extends { submissionFilename?: string | null }>(body: T): T {
  if (body.submissionFilename !== null) return body;
  const { submissionFilename: _omitted, ...rest } = body;
  return rest as T;
}

export interface DraftSaveRequest {
  expectedRevision: number;
}

export interface JobStartRequest {
  expectedRevision: number;
  target?: string;
  seed?: string;
}

export interface TestcaseListResponse {
  revision: number;
  testcases: TestcaseMetadata[];
}

export interface TestcaseContents extends TestcaseMetadata {
  input: string;
  output: string | null;
}

export interface StatementPreviewContext {
  html: string;
  assets: Array<{ id: string; filename: string }>;
}

const authoringService = {
  // Drafts
  /**
   * `scope: 'mine'` asks the backend to filter by the logged-in username ↔
   * Author Profile AKA identity (exact, case-normalized match — never a
   * display-name or substring comparison). Without it every draft is listed.
   */
  listDrafts: async (scope: 'all' | 'mine' = 'all'): Promise<DraftSummary[]> => {
    const response = await api.get<DraftSummary[]>(draftsBase, {
      params: scope === 'mine' ? { scope } : {},
    });
    return response.data;
  },
  createDraft: async (fields: DraftFields): Promise<Draft> => {
    const response = await api.post<Draft>(draftsBase, withoutNullFilename(fields));
    return response.data;
  },
  getDraft: async (id: string): Promise<Draft> => {
    const response = await api.get<Draft>(draftBase(id));
    return response.data;
  },
  saveDraft: async (id: string, body: DraftSaveRequest & Partial<DraftFields>): Promise<Draft> => {
    const response = await api.patch<Draft>(draftBase(id), withoutNullFilename(body));
    return response.data;
  },
  startNewRevision: async (id: string): Promise<Draft> => {
    const response = await api.post<Draft>(`${draftBase(id)}/new-revision`, {});
    return response.data;
  },
  /** Permanently deletes a draft and its draft-only artifacts. The published
   *  problem (if any) is never deleted by the backend. */
  deleteDraft: async (id: string): Promise<{ message: string; problemId: string; wasPublished: boolean }> => {
    const response = await api.delete<{ message: string; problemId: string; wasPublished: boolean }>(draftBase(id));
    return response.data;
  },
  refreshAuthorProfile: async (id: string, expectedRevision: number): Promise<Draft> => {
    const response = await api.post<Draft>(`${draftBase(id)}/refresh-author-profile`, {
      expectedRevision,
    });
    return response.data;
  },
  publishDraft: async (id: string, expectedRevision: number): Promise<void> => {
    await api.post(`${draftBase(id)}/publish`, { expectedRevision });
  },
  previewStatement: async (id: string, statementHtml: string): Promise<{ html: string }> => {
    const response = await api.post<{ html: string }>(`${draftBase(id)}/preview`, {
      statementHtml,
    });
    return response.data;
  },
  getPreviewContext: async (id: string): Promise<StatementPreviewContext> => {
    const response = await api.get<StatementPreviewContext>(`${draftBase(id)}/preview-context`);
    return response.data;
  },
  draftAssetUrl: (id: string, assetId: string): string => {
    const base = api.defaults?.baseURL || '';
    const url = new URL(`${base.replace(/\/$/, '')}${draftBase(id)}/assets/${encodeURIComponent(assetId)}`, window.location.origin);
    if (url.origin !== window.location.origin) throw new Error('Statement assets must be served from this site');
    return `${url.pathname}${url.search}`;
  },
  draftPdfUrl: (id: string, revision: number | null): string =>
    `${(api.defaults?.baseURL || '').replace(/\/$/, '')}${draftBase(id)}/pdf?revision=${revision}`,

  // Jobs
  getJobs: async (id: string): Promise<Job[]> => {
    const response = await api.get<Job[]>(`${draftBase(id)}/jobs`);
    return response.data;
  },
  getJob: async (jobId: string): Promise<Job> => {
    const response = await api.get<Job>(`/admin/authoring/jobs/${encodeURIComponent(jobId)}`);
    return response.data;
  },
  startJob: async (
    id: string,
    action: 'compile' | 'generate' | 'outputs' | 'pdf' | 'verify',
    body: JobStartRequest
  ): Promise<Job> => {
    const response = await api.post<Job>(`${draftBase(id)}/jobs/${action}`, body);
    return response.data;
  },

  // Profile sync cascades
  listProfileSyncs: async (): Promise<ProfileSyncRun[]> => {
    const response = await api.get<ProfileSyncRun[]>('/admin/authoring/profile-syncs');
    return response.data;
  },
  getProfileSync: async (syncId: string): Promise<ProfileSyncRun> => {
    const response = await api.get<ProfileSyncRun>(`/admin/authoring/profile-syncs/${encodeURIComponent(syncId)}`);
    return response.data;
  },

  // Statement assets
  listAssets: async (id: string): Promise<Asset[]> => {
    const response = await api.get<Asset[]>(`${draftBase(id)}/assets`);
    return response.data;
  },
  uploadAsset: async (id: string, data: FormData): Promise<void> => {
    await api.post(`${draftBase(id)}/assets`, data);
  },
  deleteAsset: async (id: string, assetId: string, expectedRevision: number): Promise<void> => {
    await api.delete(`${draftBase(id)}/assets/${encodeURIComponent(assetId)}`, {
      params: { expectedRevision },
    });
  },

  // Testcase files
  listTestcases: async (id: string): Promise<TestcaseListResponse> => {
    const response = await api.get<TestcaseListResponse>(testcasesBase(id));
    return response.data;
  },
  getTestcase: async (id: string, caseId: string): Promise<TestcaseContents> => {
    const response = await api.get<TestcaseContents>(
      `${testcasesBase(id)}/${encodeURIComponent(caseId)}`
    );
    return response.data;
  },
  appendTestcase: async (id: string, data: FormData): Promise<{ revision: number }> => {
    const response = await api.post<{ revision: number }>(testcasesBase(id), data);
    return response.data;
  },
  replaceTestcase: async (
    id: string,
    caseId: string,
    data: FormData
  ): Promise<{ revision: number }> => {
    const response = await api.patch<{ revision: number }>(
      `${testcasesBase(id)}/${encodeURIComponent(caseId)}`,
      data
    );
    return response.data;
  },
  deleteTestcase: async (
    id: string,
    caseId: string,
    expectedRevision: number
  ): Promise<{ revision: number }> => {
    const response = await api.delete<{ revision: number }>(
      `${testcasesBase(id)}/${encodeURIComponent(caseId)}`,
      { data: { expectedRevision } }
    );
    return response.data;
  },

  // Header problem files (grader + starter)
  listDraftFiles: async (id: string): Promise<DraftHeaderFileList> => {
    const response = await api.get<DraftHeaderFileList>(draftFilesBase(id));
    return response.data;
  },
  /** Adds or overwrites loose files in one role. */
  uploadDraftFiles: async (
    id: string,
    role: DraftHeaderFile['role'],
    files: File[],
    expectedRevision: number
  ): Promise<{ draftRevision: number; files: DraftHeaderFile[] }> => {
    const data = new FormData();
    data.append('expectedRevision', String(expectedRevision));
    for (const file of files) data.append('files', file, file.name);
    const response = await api.post<{ draftRevision: number; files: DraftHeaderFile[] }>(draftFilesBase(id, role), data);
    return response.data;
  },
  /** Replaces every file of one role with the entries of a flat ZIP. */
  replaceDraftFilesZip: async (
    id: string,
    role: DraftHeaderFile['role'],
    zip: File,
    expectedRevision: number
  ): Promise<{ draftRevision: number; files: DraftHeaderFile[] }> => {
    const data = new FormData();
    data.append('expectedRevision', String(expectedRevision));
    data.append('filesZip', zip, zip.name);
    const response = await api.put<{ draftRevision: number; files: DraftHeaderFile[] }>(draftFilesBase(id, role), data);
    return response.data;
  },
  deleteDraftFile: async (
    id: string,
    role: DraftHeaderFile['role'],
    filename: string,
    expectedRevision: number
  ): Promise<{ draftRevision: number; files: DraftHeaderFile[] }> => {
    const response = await api.delete<{ draftRevision: number; files: DraftHeaderFile[] }>(
      `${draftFilesBase(id, role)}/${encodeURIComponent(filename)}`,
      { params: { expectedRevision } }
    );
    return response.data;
  },
  /** One stored file's bytes, decoded as UTF-8 text for the preview. */
  getDraftFileText: async (id: string, role: DraftHeaderFile['role'], filename: string): Promise<string> => {
    const response = await api.get<ArrayBuffer>(`${draftFilesBase(id, role)}/${encodeURIComponent(filename)}`, {
      responseType: 'arraybuffer',
    });
    return new TextDecoder().decode(response.data);
  },
  draftFileUrl: (id: string, role: DraftHeaderFile['role'], filename: string): string =>
    `${(api.defaults?.baseURL || '').replace(/\/$/, '')}${draftFilesBase(id, role)}/${encodeURIComponent(filename)}`,
  /** The starter ZIP exactly as students will download it after publishing. */
  draftStarterUrl: (id: string): string =>
    `${(api.defaults?.baseURL || '').replace(/\/$/, '')}${draftBase(id)}/starter`,

  // Author profiles
  /** B8: accounts a profile can be linked to (staff), prefix matches first. */
  searchUserCandidates: async (q: string): Promise<UserCandidate[]> => {
    const response = await api.get<UserCandidate[]>('/admin/author-profiles/user-candidates', { params: { q } });
    return response.data;
  },
  listProfiles: async (): Promise<Profile[]> => {
    const response = await api.get<Profile[]>(profilesBase);
    return response.data;
  },
  createProfile: async (data: FormData): Promise<Profile> => {
    const response = await api.post<Profile>(profilesBase, data);
    return response.data;
  },
  updateProfile: async (id: string, data: FormData): Promise<Profile> => {
    const response = await api.patch<Profile>(
      `${profilesBase}/${encodeURIComponent(id)}`,
      data
    );
    return response.data;
  },
  /** Deletes an author profile. The backend blocks with 409 while active
   *  (unpublished) drafts still reference the profile. */
  deleteProfile: async (id: string): Promise<{ message: string; detachedDrafts: number }> => {
    const response = await api.delete<{ message: string; detachedDrafts: number }>(
      `${profilesBase}/${encodeURIComponent(id)}`
    );
    return response.data;
  },
  /**
   * Profile update with the confirmation gate: an author-relevant change
   * without `confirmed` returns the cascade impact instead of saving, so the
   * caller can ask the admin before cascading to drafts and published problems.
   */
  updateProfileWithGate: async (
    id: string,
    data: FormData,
    confirmed = false
  ): Promise<Profile | ProfileUpdateConfirmation> => {
    if (confirmed) data.append('confirmed', 'true');
    const response = await api.patch<Profile | ProfileUpdateConfirmation>(
      `${profilesBase}/${encodeURIComponent(id)}`,
      data
    );
    return response.data;
  },
  profileImageUrl: (id: string): string => `${profilesBase}/${encodeURIComponent(id)}/image`,
};

export default authoringService;
