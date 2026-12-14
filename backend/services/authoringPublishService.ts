import { createHash } from 'node:crypto';
import * as db from '../db';
import { ProblemDraftRow, AuthoringJobRow } from '../types/authoring';
import { ACTIVE_JOB_STATUSES, JobDatabase } from './authoringJobQueryService';
import { validVerificationMetadata } from './authoringVerificationService';
import { getDraftFileSets, PROBLEM_FILES_DIGEST_SQL, validateDraftFileSets } from './authoringDraftFileService';
import { pdfArtifactSchema, verificationSchema } from '../authoring/protocol';
import { TESTCASE_LIMITS, validateTestcaseFilename } from '../authoring/testcases';

type PublishFailure = 'not_found' | 'published' | 'revision_conflict' | 'not_ready'
  | 'pdf_not_verified' | 'invalid_testcases' | 'busy' | 'problem_id_conflict'
  | 'published_problem_missing' | 'published_problem_mismatch' | 'published_problem_provenance_missing'
  | 'invalid_header_files' | 'problem_type_locked' | 'submission_filename_locked';
export type PublishResult = { kind: PublishFailure; currentRevision?: number }
  | { kind: 'created' | 'updated'; draftId: string; problemId: string; revision: number;
    caseCount: number; publishedAt: Date; isVisible: boolean; problemType: ProblemDraftRow['problem_type'] };

type Provenance = { problem_id: string; title: string; author: string | null; categories: readonly string[];
  difficulty: number | null; time_limit_ms: number; memory_limit_mb: number;
  problem_type: string; submission_filename: string | null; files_sha256: string | null };

/**
 * Publish only verified artifacts; no reference source is copied into the
 * legacy grader tables. A header draft also publishes its problem type,
 * submission file name and grader/starter files (`problem_files`), so the
 * problem judges exactly like a header problem imported through Batch Upload.
 */
export async function publishProblemDraft(draftId: string, expectedRevision: number,
  database: JobDatabase = db): Promise<PublishResult> {
  const client = await database.pool.connect();
  try {
    await client.query('BEGIN');
    const draft = (await client.query<ProblemDraftRow>('SELECT * FROM problem_drafts WHERE id=$1 FOR UPDATE', [draftId])).rows[0];
    const reject = async (kind: PublishFailure): Promise<PublishResult> => {
      await client.query('ROLLBACK'); return { kind, ...(draft ? { currentRevision: draft.revision } : {}) };
    };
    if (!draft) return await reject('not_found');
    if (draft.status === 'published') return await reject('published');
    if (draft.revision !== expectedRevision) return await reject('revision_conflict');
    if ((await client.query('SELECT 1 FROM authoring_jobs WHERE draft_id=$1 AND status=ANY($2::text[]) LIMIT 1',
      [draftId, ACTIVE_JOB_STATUSES])).rows.length) return await reject('busy');
    if (draft.status !== 'ready' || draft.verified_revision !== draft.revision || !validVerificationMetadata(draft)) return await reject('not_ready');

    const verification = (await client.query<AuthoringJobRow>(`SELECT * FROM authoring_jobs
      WHERE draft_id=$1 AND job_type='verify_all' ORDER BY created_at DESC,id DESC LIMIT 1`, [draftId])).rows[0];
    const summary = verification?.result_summary;
    const report = verificationSchema.safeParse(summary?.verification);
    if (!verification || verification.status !== 'succeeded' || verification.draft_revision !== draft.revision
      || summary?.verifiedRevision !== draft.revision || !report.success
      || report.data.checks.pdf !== 'passed' || report.data.checks.solution !== 'passed' || report.data.checks.execution !== 'passed'
      || report.data.checks.generator !== (draft.generator_cpp?.trim() ? 'passed' : 'skipped')) return await reject('not_ready');

    const manifest = pdfArtifactSchema.safeParse(summary?.pdf);
    if (!draft.latest_pdf || draft.latest_pdf_revision !== draft.revision || !manifest.success
      || manifest.data.templateVersion !== draft.template_version || manifest.data.sizeBytes !== draft.latest_pdf.length
      || manifest.data.sha256 !== createHash('sha256').update(draft.latest_pdf).digest('hex')) return await reject('pdf_not_verified');

    // Load metadata only. SQL copies large testcase contents inside the transaction.
    const cases = (await client.query<{ id: string; case_number: number; filename: string; input_bytes: number; output_bytes: number | null }>(
      `SELECT id,case_number,original_input_filename AS filename,octet_length(input_data) AS input_bytes,
       octet_length(output_data) AS output_bytes FROM problem_draft_testcases WHERE draft_id=$1 ORDER BY case_number LIMIT $2`,
      [draftId, TESTCASE_LIMITS.MAX_CASES + 1])).rows;
    let total = 0;
    if (!cases.length || cases.length > TESTCASE_LIMITS.MAX_CASES || cases.length !== report.data.caseCount
      || cases.length !== report.data.cases.length) return await reject('invalid_testcases');
    for (const [i, c] of cases.entries()) {
      try { validateTestcaseFilename(c.filename); } catch { return await reject('invalid_testcases'); }
      if (c.output_bytes === null || c.input_bytes > TESTCASE_LIMITS.MAX_FILE_BYTES || c.output_bytes > TESTCASE_LIMITS.MAX_FILE_BYTES
        || report.data.cases[i].caseId !== c.id || report.data.cases[i].caseNumber !== c.case_number) return await reject('invalid_testcases');
      total += c.input_bytes + c.output_bytes;
    }
    if (total > TESTCASE_LIMITS.MAX_TOTAL_BYTES || total !== report.data.totalTestcaseBytes) return await reject('invalid_testcases');

    // Every file change advances the revision, so the verified revision pins
    // the file sets; the complete-set rules are re-checked anyway so nothing
    // the judge could not build ever ships.
    const isHeader = draft.problem_type === 'header';
    if (isHeader && validateDraftFileSets(await getDraftFileSets(draftId, client), draft.submission_filename)) {
      return await reject('invalid_header_files');
    }

    const isRepublish = draft.published_at !== null;
    let isVisible = false;
    let legacyProblemId = draft.problem_id;
    if (isRepublish) {
      const provenance = (await client.query<Provenance>(`SELECT problem_id,title,author,categories,difficulty,
          time_limit_ms,memory_limit_mb,problem_type,submission_filename,files_sha256
          FROM authoring_published_problems WHERE draft_id=$1 FOR UPDATE`, [draftId])).rows[0];
      if (!provenance) return await reject('published_problem_provenance_missing');
      legacyProblemId = provenance.problem_id;
      // A draft's type is locked at its first publication; a publication of the
      // other type cannot be matched safely.
      if (provenance.problem_type !== draft.problem_type) return await reject('problem_type_locked');
      if (isHeader && draft.submission_filename !== provenance.submission_filename) {
        // Old submissions would otherwise be rejudged under another file name.
        const used = await client.query<{ used: boolean }>(`SELECT (EXISTS (SELECT 1 FROM submissions WHERE problem_id=$1)
          OR EXISTS (SELECT 1 FROM contest_submissions WHERE problem_id=$1)) AS used`, [legacyProblemId]);
        if (used.rows[0]?.used) return await reject('submission_filename_locked');
      }
      // Match the last authoring publication, not the current draft. This permits
      // authoring metadata edits while refusing to overwrite legacy edits made
      // outside the authoring workflow. A standard draft only ever updates a
      // standard problem; a header draft only the header problem it published,
      // with the file name and the exact file set it published.
      const values: unknown[] = [legacyProblemId, draft.title, draft.author_aka_name, [...draft.categories], draft.difficulty,
        draft.latest_pdf, draft.time_limit_ms, draft.memory_limit_mb, provenance.title, provenance.author,
        [...provenance.categories], provenance.difficulty, provenance.time_limit_ms, provenance.memory_limit_mb];
      if (isHeader) values.push(draft.submission_filename, provenance.submission_filename, provenance.files_sha256);
      const updated = await client.query<{ is_visible: boolean }>(`UPDATE problems SET
        title=$2,author=$3,categories=$4::text[],difficulty=$5,problem_pdf=$6,time_limit_ms=$7,memory_limit_mb=$8
        ${isHeader ? ',submission_filename=$15' : ''}
        WHERE id=$1 AND title=$9 AND author IS NOT DISTINCT FROM $10
          AND categories IS NOT DISTINCT FROM $11
          AND difficulty IS NOT DISTINCT FROM $12
          AND time_limit_ms=$13 AND memory_limit_mb=$14
          ${isHeader
    ? `AND problem_type='header' AND submission_filename=$16
          AND (${PROBLEM_FILES_DIGEST_SQL.replace('$1', 'problems.id')})=$17`
    : "AND problem_type='standard'"}
        RETURNING is_visible`, values);
      if (!updated.rows.length) {
        const existing = await client.query('SELECT 1 FROM problems WHERE id=$1', [legacyProblemId]);
        return await reject(existing.rows.length ? 'published_problem_mismatch' : 'published_problem_missing');
      }
      isVisible = updated.rows[0].is_visible;
      await client.query('DELETE FROM testcases WHERE problem_id=$1', [legacyProblemId]);
    } else {
      // ON CONFLICT targets only the Problem ID, including races with the legacy upload path.
      // Never upsert: another author's published problem must remain untouched.
      const inserted = await client.query(`INSERT INTO problems
        (id,title,author,categories,difficulty,problem_pdf,time_limit_ms,memory_limit_mb,is_visible,problem_type,submission_filename)
        VALUES ($1,$2,$3,$4::text[],$5,$6,$7,$8,false,$9,$10) ON CONFLICT (id) DO NOTHING RETURNING id`,
        [draft.problem_id, draft.title, draft.author_aka_name, [...draft.categories], draft.difficulty, draft.latest_pdf,
          draft.time_limit_ms, draft.memory_limit_mb, draft.problem_type, isHeader ? draft.submission_filename : null]);
      if (!inserted.rows.length) return await reject('problem_id_conflict');
    }
    await client.query(`INSERT INTO testcases (problem_id,case_number,input_data,output_data)
      SELECT $1,case_number,input_data,output_data FROM problem_draft_testcases WHERE draft_id=$2 ORDER BY case_number`, [legacyProblemId, draftId]);
    let filesDigest: string | null = null;
    if (isHeader) {
      // The grader and starter sets replace the published ones byte for byte.
      await client.query('DELETE FROM problem_files WHERE problem_id=$1', [legacyProblemId]);
      await client.query(`INSERT INTO problem_files (problem_id,role,filename,content)
        SELECT $1,role,filename,content FROM problem_draft_files WHERE draft_id=$2`, [legacyProblemId, draftId]);
      filesDigest = (await client.query<{ digest: string }>(PROBLEM_FILES_DIGEST_SQL, [legacyProblemId])).rows[0].digest;
    }
    const submissionFilename = isHeader ? draft.submission_filename : null;
    if (isRepublish) {
      await client.query(`UPDATE authoring_published_problems SET title=$2,author=$3,categories=$4::text[],difficulty=$5,time_limit_ms=$6,memory_limit_mb=$7,
        submission_filename=$8,files_sha256=$9,updated_at=NOW() WHERE draft_id=$1`, [draftId, draft.title, draft.author_aka_name,
        [...draft.categories], draft.difficulty, draft.time_limit_ms, draft.memory_limit_mb, submissionFilename, filesDigest]);
    } else {
      await client.query(`INSERT INTO authoring_published_problems
        (draft_id,problem_id,title,author,categories,difficulty,time_limit_ms,memory_limit_mb,problem_type,submission_filename,files_sha256)
        VALUES ($1,$2,$3,$4,$5::text[],$6,$7,$8,$9,$10,$11)`, [draftId, draft.problem_id, draft.title, draft.author_aka_name,
        [...draft.categories], draft.difficulty, draft.time_limit_ms, draft.memory_limit_mb, draft.problem_type, submissionFilename, filesDigest]);
    }
    const published = (await client.query<{ published_at: Date }>(isRepublish
      ? `UPDATE problem_drafts SET status='published',updated_at=NOW() WHERE id=$1 RETURNING published_at`
      : `UPDATE problem_drafts SET status='published',published_at=NOW(),updated_at=NOW() WHERE id=$1 RETURNING published_at`,
    [draftId])).rows[0];
    await client.query('COMMIT');
    return { kind: isRepublish ? 'updated' : 'created', draftId, problemId: legacyProblemId, revision: draft.revision,
      caseCount: cases.length, publishedAt: published.published_at, isVisible, problemType: draft.problem_type };
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}
