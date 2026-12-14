import { randomUUID } from 'crypto';
import * as db from '../../db';
import {
  createProblemDraft,
  getProblemDraft,
  listProblemDrafts,
  startProblemDraftRevision,
  updateProblemDraft,
} from '../../services/authoringDraftQueryService';
import { ProblemDraftRow } from '../../types/authoring';

jest.mock('../../db', () => ({
  query: jest.fn(),
}));

jest.mock('crypto', () => ({
  randomUUID: jest.fn(),
}));

const draftRow = (overrides: Partial<ProblemDraftRow> = {}): ProblemDraftRow => ({
  id: '11111111-1111-4111-8111-111111111111',
  problem_id: 'redgate',
  title: 'Red Gate',
  author_profile_id: null,
  author_aka_name: 'Author',
  author_real_name: 'Example Author',
  language: 'Thai',
  country_code: 'THA',
  author_profile_image_png: null,
  categories: [],
  difficulty: null,
  time_limit_ms: 1000,
  memory_limit_mb: 256,
  problem_type: 'standard',
  submission_filename: null,
  statement_html: '<p>Old statement</p>',
  solution_cpp: 'int main() {}',
  generator_cpp: null,
  latest_pdf: null,
  latest_pdf_revision: null,
  template_version: 'red-gate-v1',
  revision: 3,
  verified_revision: 3,
  status: 'ready',
  created_by: 7,
  created_at: new Date('2026-09-13T00:00:00.000Z'),
  updated_at: new Date('2026-09-13T00:00:00.000Z'),
  published_at: null,
  ...overrides,
});

describe('updateProblemDraft', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('updates only the expected revision and invalidates readiness', async () => {
    const updated = draftRow({
      title: 'New title',
      statement_html: '<p>New statement</p>',
      revision: 4,
      verified_revision: null,
      status: 'draft',
    });
    (db.query as jest.Mock).mockResolvedValueOnce({ rows: [updated] });

    const result = await updateProblemDraft(updated.id, 3, {
      title: 'New title',
      statement_html: '<p>New statement</p>',
    });

    expect(result).toEqual({ kind: 'updated', draft: updated });
    expect(db.query).toHaveBeenCalledWith(
      expect.stringContaining('WHERE id = $1 AND revision = $2 AND status <> \'published\''),
      [updated.id, 3, 'New title', '<p>New statement</p>'],
    );
    expect(db.query).toHaveBeenCalledWith(
      expect.stringContaining("revision = revision + 1, status = 'draft', verified_revision = NULL"),
      expect.any(Array),
    );
  });

  it('returns the current draft when its revision has changed', async () => {
    const current = draftRow({ revision: 4, title: 'Changed elsewhere' });
    (db.query as jest.Mock)
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [current] });

    const result = await updateProblemDraft(current.id, 3, { title: 'My change' });

    expect(result).toEqual({ kind: 'revision_conflict', draft: current });
  });

  it('starts a new draft revision when only the published statement changes', async () => {
    const current = draftRow({ status: 'published', published_at: new Date('2026-09-13T01:00:00.000Z') });
    const updated = draftRow({
      status: 'draft',
      statement_html: '<p>Corrected statement</p>',
      revision: 4,
      verified_revision: null,
      published_at: current.published_at,
    });
    (db.query as jest.Mock).mockResolvedValueOnce({ rows: [updated] });

    const result = await updateProblemDraft(current.id, 3, { statement_html: '<p>Corrected statement</p>' });

    expect(result).toEqual({ kind: 'updated', draft: updated });
    expect(db.query).toHaveBeenCalledWith(
      expect.stringContaining("AND (status <> 'published' OR $4::boolean)"),
      [current.id, 3, '<p>Corrected statement</p>', true],
    );
  });

  it('keeps every other published-draft field read-only', async () => {
    const current = draftRow({ status: 'published', published_at: new Date('2026-09-13T01:00:00.000Z') });
    (db.query as jest.Mock)
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [current] });

    const result = await updateProblemDraft(current.id, 3, { title: 'My change' });

    expect(result).toEqual({ kind: 'published', draft: current });
  });

  it('locks the legacy Problem ID after a published statement revision starts', async () => {
    const current = draftRow({ status: 'draft', published_at: new Date('2026-09-13T01:00:00.000Z') });
    (db.query as jest.Mock)
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [current] });

    const result = await updateProblemDraft(current.id, 3, { problem_id: 'new-problem-id' });

    expect(result).toEqual({ kind: 'published_problem_id_locked', draft: current });
    expect(db.query).toHaveBeenCalledWith(
      expect.stringContaining('AND published_at IS NULL'),
      [current.id, 3, 'new-problem-id'],
    );
  });

  it('returns not_found when the draft does not exist', async () => {
    (db.query as jest.Mock)
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });

    const result = await updateProblemDraft(
      '22222222-2222-4222-8222-222222222222',
      1,
      { title: 'My change' },
    );

    expect(result).toEqual({ kind: 'not_found' });
  });
});

describe('startProblemDraftRevision', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns an editable draft while keeping the publication linkage', async () => {
    const publishedAt = new Date('2026-09-13T01:00:00.000Z');
    const updated = draftRow({
      status: 'draft',
      revision: 4,
      verified_revision: null,
      published_at: publishedAt,
    });
    (db.query as jest.Mock).mockResolvedValueOnce({ rows: [updated] });

    const result = await startProblemDraftRevision(updated.id);

    expect(result).toEqual({ kind: 'updated', draft: updated });
    expect(db.query).toHaveBeenCalledWith(
      expect.stringContaining("WHERE id = $1 AND status = 'published'"),
      [updated.id],
    );
    expect(db.query).toHaveBeenCalledWith(
      expect.stringContaining("status = 'draft',"),
      [updated.id],
    );
    expect(db.query).toHaveBeenCalledWith(
      expect.stringContaining('revision = revision + 1'),
      [updated.id],
    );
    expect(db.query).toHaveBeenCalledWith(
      expect.stringContaining('verified_revision = NULL'),
      [updated.id],
    );
  });

  it('does not clear published_at so the Problem ID stays locked', async () => {
    const updated = draftRow({ status: 'draft', published_at: new Date('2026-09-13T01:00:00.000Z') });
    (db.query as jest.Mock).mockResolvedValueOnce({ rows: [updated] });

    await startProblemDraftRevision(updated.id);

    const sql = (db.query as jest.Mock).mock.calls[0][0] as string;
    expect(sql).not.toContain('published_at =');
  });

  it('refuses to start a revision for a draft that is not published', async () => {
    const current = draftRow({ status: 'draft' });
    (db.query as jest.Mock)
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [current] });

    const result = await startProblemDraftRevision(current.id);

    expect(result).toEqual({ kind: 'not_published', draft: current });
  });

  it('returns not_found when the draft does not exist', async () => {
    (db.query as jest.Mock)
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });

    const result = await startProblemDraftRevision('22222222-2222-4222-8222-222222222222');

    expect(result).toEqual({ kind: 'not_found' });
  });
});

describe('problem draft reads and creation', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('creates a draft with an application-generated UUID and safe initial state', async () => {
    const id = '33333333-3333-4333-8333-333333333333';
    const profileImage = Buffer.from('profile snapshot png');
    const created = draftRow({
      id,
      revision: 1,
      verified_revision: null,
      status: 'draft',
      statement_html: '',
      solution_cpp: '',
      author_profile_image_png: profileImage,
    });
    (randomUUID as jest.Mock).mockReturnValue(id);
    (db.query as jest.Mock).mockResolvedValueOnce({ rows: [created] });

    const result = await createProblemDraft({
      problem_id: 'redgate',
      title: 'Red Gate',
      author_profile_id: null,
      author_aka_name: 'Author',
      author_real_name: 'Example Author',
      language: 'Thai',
      country_code: 'THA',
      author_profile_image_png: profileImage,
      categories: [],
      time_limit_ms: 1000,
      memory_limit_mb: 256,
      created_by: 7,
    });

    expect(result).toEqual(created);
    expect(db.query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO problem_drafts'),
      [
        id,
        'redgate',
        'Red Gate',
        null,
        'Author',
        'Example Author',
        'Thai',
        'THA',
        profileImage,
        [],
        null,
        1000,
        256,
        '',
        '',
        null,
        'red-gate-v1',
        7,
        'standard',
        null,
      ],
    );
  });

  it('lists draft summaries without loading private sources or binary artifacts', async () => {
    const summaries = [{
      id: '11111111-1111-4111-8111-111111111111',
      problem_id: 'redgate',
      title: 'Red Gate',
      author_aka_name: 'Author',
      status: 'draft',
      revision: 3,
      verified_revision: null,
      created_by: 7,
      created_at: new Date('2026-09-13T00:00:00.000Z'),
      updated_at: new Date('2026-09-13T00:00:00.000Z'),
    }];
    (db.query as jest.Mock).mockResolvedValueOnce({ rows: summaries });

    const result = await listProblemDrafts();

    expect(result).toEqual(summaries);
    const sql = (db.query as jest.Mock).mock.calls[0][0] as string;
    // B7 readiness may only measure the sources (octet_length, no detoast); it never selects them.
    const withoutLengths = sql.replace(/octet_length\(problem_drafts\.(statement_html|solution_cpp|generator_cpp)\)/g, '');
    expect(withoutLengths).not.toContain('solution_cpp');
    expect(withoutLengths).not.toContain('generator_cpp');
    expect(withoutLengths).not.toContain('statement_html');
    expect(sql).not.toMatch(/latest_pdf(?!_revision)/);
    expect(sql).not.toContain('profile_image_png');
    expect(sql).toContain('ORDER BY problem_drafts.updated_at DESC, problem_drafts.id ASC');
    // No scope → no filter parameters.
    expect(db.query).toHaveBeenCalledWith(expect.any(String), []);
  });

  describe('scope=mine (username ↔ Author Profile AKA matching)', () => {
    it('filters by the AKA join when scope is mine', async () => {
      (db.query as jest.Mock).mockResolvedValueOnce({ rows: [] });

      await listProblemDrafts({ scope: 'mine', username: 'newadmin' });

      const [sql, params] = (db.query as jest.Mock).mock.calls[0] as [string, unknown[]];
      expect(params).toEqual(['newadmin']);
      expect(sql).toContain('LOWER(aka_name) = LOWER($1)');
      // Both identity carriers participate: the linked profile AND the
      // draft's own AKA snapshot (a profile link cleared by ON DELETE SET
      // NULL must not orphan the author's drafts).
      expect(sql).toContain('LOWER(problem_drafts.author_aka_name) = LOWER($1)');
    });

    it('normalizes case like the username uniqueness rule does', async () => {
      (db.query as jest.Mock).mockResolvedValueOnce({ rows: [] });

      await listProblemDrafts({ scope: 'mine', username: 'NewAdmin' });

      const [sql, params] = (db.query as jest.Mock).mock.calls[0] as [string, unknown[]];
      // The raw username is passed once; the SQL compares on LOWER() for
      // both sides, mirroring users_username_lower_unique.
      expect(params).toEqual(['NewAdmin']);
      expect(sql).toContain('LOWER(aka_name) = LOWER($1)');
      expect(sql).toContain('LOWER(problem_drafts.author_aka_name) = LOWER($1)');
    });

    it('returns no drafts without a username (no fallback to all drafts)', async () => {
      const result = await listProblemDrafts({ scope: 'mine' });

      expect(result).toEqual([]);
      // Crucially, no query runs — there is nothing to match, and the
      // unfiltered list must never leak through the "mine" scope.
      expect(db.query).not.toHaveBeenCalled();
    });
  });

  it('returns a complete draft by id', async () => {
    const draft = draftRow();
    (db.query as jest.Mock).mockResolvedValueOnce({ rows: [draft] });

    await expect(getProblemDraft(draft.id)).resolves.toEqual(draft);
    expect(db.query).toHaveBeenCalledWith(
      'SELECT * FROM problem_drafts WHERE id = $1',
      [draft.id],
    );
  });

  it('returns null when a draft id does not exist', async () => {
    (db.query as jest.Mock).mockResolvedValueOnce({ rows: [] });

    await expect(getProblemDraft('44444444-4444-4444-8444-444444444444')).resolves.toBeNull();
  });
});
