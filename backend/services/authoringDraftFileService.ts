import { createHash } from 'node:crypto';
import type { QueryResultRow } from 'pg';
import * as db from '../db';
import { PROBLEM_FILE_ROLES, type ProblemFileRole } from '../constants';
import type { HeaderSnapshot } from '../authoring/protocol';
import { ProblemDraftRow } from '../types/authoring';
import { validateProblemFileSet, type ProblemFileInput } from '../utils/headerProblemFiles';
import { isGraderHeaderFilename } from '../utils/problemFilename';

/** Anything that can run a parameterized query: the pool or a transaction's client. */
type Queryable = { query<T extends QueryResultRow = QueryResultRow>(sql: string, values?: unknown[]): Promise<{ rows: T[] }> };

export interface DraftFileMetadata {
  role: ProblemFileRole;
  filename: string;
  sizeBytes: number;
  sha256: string;
  updatedAt: Date;
}

export type DraftFileSets = Record<ProblemFileRole, ProblemFileInput[]>;

type DraftFileFailure =
  | { kind: 'not_found' }
  | { kind: 'published'; draft: ProblemDraftRow }
  | { kind: 'revision_conflict'; draft: ProblemDraftRow }
  | { kind: 'not_header'; draft: ProblemDraftRow }
  | { kind: 'invalid_files'; message: string };

export type SaveDraftFilesResult = { kind: 'saved'; draft: ProblemDraftRow; files: DraftFileMetadata[] } | DraftFileFailure;
export type DeleteDraftFileResult = SaveDraftFilesResult | { kind: 'file_not_found' };

/**
 * A starter header (`.h`/`.hpp`) other than the submission file: the only
 * names a submission may `#include "..."` (findHeaderSourceRejection), so the
 * workspace marks them "student-includable".
 */
export const isStudentIncludable = (role: ProblemFileRole, filename: string, submissionFilename: string | null): boolean =>
  role === 'starter' && isGraderHeaderFilename(filename) && filename !== submissionFilename;

/** Metadata only; content is measured and hashed in SQL, never shipped to the caller. */
export async function listDraftFiles(draftId: string, database: Queryable = db): Promise<DraftFileMetadata[]> {
  const rows = await database.query<{ role: ProblemFileRole; filename: string; size_bytes: number; sha256: string; updated_at: Date }>(
    `SELECT role, filename, octet_length(content)::int AS size_bytes, encode(sha256(content), 'hex') AS sha256, updated_at
       FROM problem_draft_files WHERE draft_id = $1 ORDER BY role, filename`, [draftId]);
  return rows.rows.map(r => ({ role: r.role, filename: r.filename, sizeBytes: r.size_bytes, sha256: r.sha256, updatedAt: r.updated_at }));
}

export async function getDraftFile(draftId: string, role: ProblemFileRole, filename: string, database: Queryable = db): Promise<Buffer | null> {
  const row = (await database.query<{ content: Buffer }>(
    'SELECT content FROM problem_draft_files WHERE draft_id = $1 AND role = $2 AND filename = $3', [draftId, role, filename])).rows[0];
  return row?.content ?? null;
}

/** Both roles' files with their bytes, sorted by name. */
export async function getDraftFileSets(draftId: string, database: Queryable = db): Promise<DraftFileSets> {
  const rows = (await database.query<{ role: ProblemFileRole; filename: string; content: Buffer }>(
    'SELECT role, filename, content FROM problem_draft_files WHERE draft_id = $1 ORDER BY role, filename', [draftId])).rows;
  return { grader: rows.filter(r => r.role === 'grader').map(({ filename, content }) => ({ filename, content })),
    starter: rows.filter(r => r.role === 'starter').map(({ filename, content }) => ({ filename, content })) };
}

/**
 * The complete-set rules a header draft must meet before it can be built,
 * verified or published: the same rules as the admin and batch upload paths
 * (`utils/headerProblemFiles.ts`), at least one grader source included.
 */
export function validateDraftFileSets(sets: DraftFileSets, submissionFilename: string | null): string | null {
  if (!submissionFilename) return 'A header draft needs a submission file name.';
  for (const role of PROBLEM_FILE_ROLES) {
    const error = validateProblemFileSet(role, sets[role], submissionFilename);
    if (error) return error;
  }
  return null;
}

const sha256 = (content: Buffer) => createHash('sha256').update(content).digest('hex');

/** The job snapshot's header part, or the reason the file sets cannot be built yet. */
export function headerSnapshotOf(sets: DraftFileSets, submissionFilename: string | null):
  { kind: 'ready'; header: HeaderSnapshot } | { kind: 'invalid'; message: string } {
  const error = validateDraftFileSets(sets, submissionFilename);
  if (error) return { kind: 'invalid', message: error };
  const describe = (files: ProblemFileInput[]) => files.map(f => ({ filename: f.filename, sizeBytes: f.content.length, sha256: sha256(f.content) }));
  return { kind: 'ready', header: { submissionFilename: submissionFilename!, graderFiles: describe(sets.grader), starterFiles: describe(sets.starter) } };
}

/**
 * Digest of a published problem's grader + starter set, computed in SQL so the
 * publish path and the republish guard always hash the same bytes the same
 * way. Recorded as provenance: a republish refuses to overwrite files that
 * were changed outside authoring.
 */
export const PROBLEM_FILES_DIGEST_SQL = `SELECT encode(sha256(convert_to(COALESCE(string_agg(
    role || '/' || filename || ':' || encode(sha256(content), 'hex'), E'\\n' ORDER BY role, filename), ''), 'UTF8')), 'hex') AS digest
  FROM problem_files WHERE problem_id = $1`;

async function lockDraft(client: Queryable, draftId: string, expectedRevision: number):
  Promise<{ kind: 'locked'; draft: ProblemDraftRow } | DraftFileFailure> {
  const draft = (await client.query<ProblemDraftRow>('SELECT * FROM problem_drafts WHERE id = $1 FOR UPDATE', [draftId])).rows[0];
  if (!draft) return { kind: 'not_found' };
  if (draft.status === 'published') return { kind: 'published', draft };
  if (draft.revision !== expectedRevision) return { kind: 'revision_conflict', draft };
  if (draft.problem_type !== 'header') return { kind: 'not_header', draft };
  return { kind: 'locked', draft };
}

const advanceRevision = async (client: Queryable, draftId: string): Promise<ProblemDraftRow> =>
  (await client.query<ProblemDraftRow>(`UPDATE problem_drafts
    SET revision = revision + 1, status = 'draft', verified_revision = NULL, updated_at = NOW()
    WHERE id = $1 RETURNING *`, [draftId])).rows[0];

/**
 * Adds or replaces files of one role and advances the draft revision, in one
 * transaction. `replace` swaps the whole role set (a ZIP upload); `merge`
 * upserts by name. The resulting set must pass the upload rules, except that
 * a grader set may still lack its C++ source while it is being assembled.
 */
export async function saveDraftFiles(draftId: string, expectedRevision: number, role: ProblemFileRole,
  files: readonly ProblemFileInput[], mode: 'merge' | 'replace'): Promise<SaveDraftFilesResult> {
  return db.withTransaction(async (client): Promise<SaveDraftFilesResult> => {
    const locked = await lockDraft(client, draftId, expectedRevision);
    if (locked.kind !== 'locked') return locked;
    const current = (await getDraftFileSets(draftId, client))[role];
    const incoming = new Map(files.map(f => [f.filename, f]));
    if (incoming.size !== files.length) return { kind: 'invalid_files', message: `Duplicate ${role} file name in the upload.` };
    const next = mode === 'replace' ? [...files] : [...current.filter(f => !incoming.has(f.filename)), ...files];
    const error = validateProblemFileSet(role, next, locked.draft.submission_filename, { requireGraderSource: false });
    if (error) return { kind: 'invalid_files', message: error };
    if (mode === 'replace') await client.query('DELETE FROM problem_draft_files WHERE draft_id = $1 AND role = $2', [draftId, role]);
    for (const file of files) {
      await client.query(`INSERT INTO problem_draft_files (draft_id, role, filename, content) VALUES ($1, $2, $3, $4)
        ON CONFLICT (draft_id, role, filename) DO UPDATE SET content = EXCLUDED.content, updated_at = NOW()`,
      [draftId, role, file.filename, file.content]);
    }
    const draft = await advanceRevision(client, draftId);
    return { kind: 'saved', draft, files: await listDraftFiles(draftId, client) };
  });
}

/** Deletes one file and advances the draft revision, in one transaction. */
export async function deleteDraftFile(draftId: string, expectedRevision: number, role: ProblemFileRole,
  filename: string): Promise<DeleteDraftFileResult> {
  return db.withTransaction(async (client): Promise<DeleteDraftFileResult> => {
    const locked = await lockDraft(client, draftId, expectedRevision);
    if (locked.kind !== 'locked') return locked;
    const deleted = await client.query('DELETE FROM problem_draft_files WHERE draft_id = $1 AND role = $2 AND filename = $3 RETURNING filename',
      [draftId, role, filename]);
    if (!deleted.rows.length) return { kind: 'file_not_found' };
    const draft = await advanceRevision(client, draftId);
    return { kind: 'saved', draft, files: await listDraftFiles(draftId, client) };
  });
}
