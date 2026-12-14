import { createHash, randomUUID } from 'node:crypto';
import pg from 'pg';
import express from 'express';
import session from 'express-session';
import request from 'supertest';
import unzipper from 'unzipper';
import { ZipArchive } from 'archiver';
import * as db from '../../db';
import draftRoutes from '../../controllers/authoringDraftController';
import draftFileRoutes from '../../controllers/authoringDraftFileController';
import problemRoutes from '../../controllers/problemController';
import { createAuthoringJobRouter } from '../../controllers/authoringJobController';
import { errorHandler } from '../../middleware/errorHandler';
import { runMigrationsFromPool } from '../../scripts/migrate';
import { applyJobResult, queueVerifyJob } from '../../services/authoringJobQueryService';
import { attachRequestUser } from '../../middleware/requestContext';
import { PROBLEM_FILES_DIGEST_SQL } from '../../services/authoringDraftFileService';

jest.unmock('pg');
jest.mock('../../db', () => ({ query: jest.fn(), pool: { connect: jest.fn() }, withTransaction: jest.fn() }));
const databaseUrl = process.env.INTEGRATION_DATABASE_URL;

const STAFF_ID = 900001;
const GRADER_MAIN = '// GRADER_SECRET\n#include <iostream>\n#include "pair.h"\n#include "student.h"\nint main(){int n;std::cin>>n;std::cout<<twice(n)<<"\\n";}\n';
const PAIR_H = '#pragma once\nint twice(int x);\n';
const STARTER_STUDENT = '#include "pair.h"\nint twice(int x) { return 0; }\n';
const REFERENCE = '#include "pair.h"\nint twice(int x) { return 2 * x; }\n';

async function zipOf(entries: [string, string][]): Promise<Buffer> {
  const zip = new ZipArchive(); const chunks: Buffer[] = [];
  zip.on('data', (chunk: Buffer) => chunks.push(chunk));
  for (const [name, data] of entries) zip.append(data, { name });
  await zip.finalize(); return Buffer.concat(chunks);
}

/**
 * Header problems in Problem Authoring (issue #55), against a real database:
 * draft type and file name, the grader/starter file routes, header job
 * snapshots, and the header publish / republish rules.
 */
(databaseUrl ? describe : describe.skip)('authoring header drafts', () => {
  const schema = `hdr_${randomUUID().replaceAll('-', '')}`;
  const admin = new pg.Pool({ connectionString: databaseUrl });
  const pool = new pg.Pool({ connectionString: databaseUrl, options: `-c search_path=${schema}` });
  const database = { pool, query: pool.query.bind(pool) };
  const app = express(); app.use(express.json());
  app.use(session({ secret: 'header-draft-test', resave: false, saveUninitialized: false }));
  app.use((req, _res, next) => { const role = req.header('x-test-role');
    if (role) { req.session.userId = STAFF_ID; req.session.role = role; } next(); });
  app.use(attachRequestUser);
  app.use(createAuthoringJobRouter(true)); app.use(draftFileRoutes); app.use(problemRoutes); app.use(draftRoutes);
  app.use(errorHandler);

  beforeAll(async () => { await admin.query(`CREATE SCHEMA ${schema}`); await runMigrationsFromPool(pool); });
  beforeEach(async () => {
    await pool.query('TRUNCATE problem_drafts, problems, users CASCADE');
    await pool.query("INSERT INTO users (id, username, password_hash, role) VALUES ($1, 'author', 'x', 'staff')", [STAFF_ID]);
    (db.query as jest.Mock).mockImplementation((sql, values) => pool.query(sql, values));
    (db.pool.connect as jest.Mock).mockImplementation(() => pool.connect());
    (db.withTransaction as jest.Mock).mockImplementation(async (body: (client: pg.PoolClient) => Promise<unknown>) => {
      const client = await pool.connect();
      try { await client.query('BEGIN'); const result = await body(client); await client.query('COMMIT'); return result; }
      catch (error) { await client.query('ROLLBACK'); throw error; }
      finally { client.release(); }
    });
  });
  afterAll(async () => { await pool.end(); await admin.query(`DROP SCHEMA ${schema} CASCADE`); await admin.end(); });

  const as = (role = 'staff') => ({ 'x-test-role': role });
  const pdf = Buffer.from('%PDF-1.4\n%%EOF');
  const createBody = (overrides: Record<string, unknown> = {}) => ({ problemId: 'hdr-test', title: 'Header test',
    authorProfileId: null, authorAkaName: 'AKA', authorRealName: 'Real', language: 'Thai', countryCode: 'THA',
    timeLimitMs: 1000, memoryLimitMb: 256, statementHtml: '<h1>Twice</h1>', solutionCpp: REFERENCE,
    problemType: 'header', ...overrides });
  const createDraft = async (overrides: Record<string, unknown> = {}) => {
    const response = await request(app).post('/admin/authoring/drafts').set(as()).send(createBody(overrides));
    expect(response.status).toBe(201);
    return response.body as { id: string; revision: number; problemType: string; submissionFilename: string | null };
  };
  const filesBase = (id: string, role = 'grader') => `/admin/authoring/drafts/${id}/files/${role}`;
  const upload = (id: string, role: string, revision: number, files: [string, string][], userRole = 'staff') => {
    let req = request(app).post(filesBase(id, role)).set(as(userRole)).field('expectedRevision', String(revision));
    for (const [name, content] of files) req = req.attach('files', Buffer.from(content), name);
    return req;
  };
  const revisionOf = async (id: string) => (await pool.query('SELECT revision FROM problem_drafts WHERE id=$1', [id])).rows[0].revision as number;
  /** A header draft with a complete grader + starter set and two testcase pairs. */
  const completeDraft = async (problemId = 'hdr-test') => {
    const d = await createDraft({ problemId });
    expect((await upload(d.id, 'grader', 1, [['main.cpp', GRADER_MAIN], ['pair.h', PAIR_H]])).status).toBe(200);
    expect((await upload(d.id, 'starter', 2, [['student.h', STARTER_STUDENT], ['pair.h', PAIR_H], ['main.cpp', '// public main\n']])).status).toBe(200);
    for (const [n, input, output] of [[1, '3\n', '6\n'], [2, '5\n', '10\n']] as const) {
      await pool.query(`INSERT INTO problem_draft_testcases (id,draft_id,case_number,original_input_filename,input_data,output_data,source,source_revision)
        VALUES ($1,$2,$3,$4,$5,$6,'uploaded',1)`, [randomUUID(), d.id, n, `${n}.in`, input, output]);
    }
    return { ...d, revision: 3 };
  };
  /** Stand-in for a successful runner Verify All at `revision` (the runtime itself is covered elsewhere). */
  const verify = async (id: string, revision: number) => {
    const queued = await queueVerifyJob(id, revision, database);
    if (queued.kind !== 'queued') throw new Error(queued.kind);
    const captured = queued.job.request_snapshot!;
    const bytes = [...captured.cases!, ...captured.expectedOutputs!].reduce((sum, c) => sum + c.sizeBytes, 0);
    const applied = await applyJobResult(queued.job.id, { version: 1, jobId: queued.job.id, draftId: id, revision,
      status: 'succeeded', errorCode: null, log: '', durationMs: 1, exitCode: 0,
      pdf: { sizeBytes: pdf.length, sha256: createHash('sha256').update(pdf).digest('hex'), templateVersion: 'red-gate-v1' },
      verification: { checks: { pdf: 'passed', solution: 'passed', generator: 'skipped', execution: 'passed' },
        cases: captured.cases!.map(c => ({ caseId: c.caseId, caseNumber: c.caseNumber, durationMs: 1 })),
        caseCount: captured.cases!.length, totalTestcaseBytes: bytes, memoryLimitMb: 256, peakMemoryBytes: null, warnings: ['n/a'] } },
    database, undefined, async () => pdf);
    expect(applied).toBe(true);
    return queued.job;
  };
  const publish = (id: string, revision: number) => request(app).post(`/admin/authoring/drafts/${id}/publish`).set(as()).send({ expectedRevision: revision });
  const problemFiles = async (id = 'hdr-test') => (await pool.query(
    'SELECT role, filename, content FROM problem_files WHERE problem_id=$1 ORDER BY role, filename', [id])).rows
    .map(r => [r.role, r.filename, r.content.toString('utf8')]);

  describe('draft type and submission file name', () => {
    it('creates a header draft with the default file name and a standard draft with none', async () => {
      const header = await createDraft();
      expect(header).toEqual(expect.objectContaining({ problemType: 'header', submissionFilename: 'student.h' }));
      const named = await createDraft({ problemId: 'named', submissionFilename: 'queue.hpp' });
      expect(named.submissionFilename).toBe('queue.hpp');
      const standard = await createDraft({ problemId: 'std', problemType: undefined });
      expect(standard).toEqual(expect.objectContaining({ problemType: 'standard', submissionFilename: null }));
      const list = await request(app).get('/admin/authoring/drafts').set(as());
      expect(list.body.map((d: { problemId: string; problemType: string }) => [d.problemId, d.problemType]).sort())
        .toEqual([['hdr-test', 'header'], ['named', 'header'], ['std', 'standard']]);
    });

    it('rejects an invalid submission file name and a file name on a standard draft', async () => {
      for (const submissionFilename of ['student.cpp', '../student.h', '.hidden.h', 'a/b.h']) {
        expect((await request(app).post('/admin/authoring/drafts').set(as()).send(createBody({ submissionFilename }))).status).toBe(400);
      }
      expect((await request(app).post('/admin/authoring/drafts').set(as())
        .send(createBody({ problemType: 'standard', submissionFilename: 'student.h' }))).status).toBe(400);
      expect((await request(app).post('/admin/authoring/drafts').set(as()).send(createBody({ problemType: 'interactive' }))).status).toBe(400);
    });

    it('switches type while unpublished, but never away from header while files remain', async () => {
      const d = await createDraft({ problemType: 'standard' });
      const patch = (body: Record<string, unknown>) => request(app).patch(`/admin/authoring/drafts/${d.id}`).set(as()).send(body);
      expect((await patch({ expectedRevision: 1, submissionFilename: 'x.h' })).body.code).toBe('not_header');
      const toHeader = await patch({ expectedRevision: 1, problemType: 'header' });
      expect(toHeader.status).toBe(200);
      expect(toHeader.body).toEqual(expect.objectContaining({ problemType: 'header', submissionFilename: 'student.h', revision: 2 }));
      expect((await upload(d.id, 'grader', 2, [['main.cpp', GRADER_MAIN]])).status).toBe(200);
      const blocked = await patch({ expectedRevision: 3, problemType: 'standard' });
      expect(blocked.status).toBe(409); expect(blocked.body.code).toBe('header_files_present');
      expect((await request(app).delete(`${filesBase(d.id)}/main.cpp?expectedRevision=3`).set(as())).status).toBe(200);
      const back = await patch({ expectedRevision: 4, problemType: 'standard' });
      expect(back.status).toBe(200);
      expect(back.body).toEqual(expect.objectContaining({ problemType: 'standard', submissionFilename: null }));
    });

    it('refuses a submission file name that a grader file already uses', async () => {
      const d = await createDraft();
      expect((await upload(d.id, 'grader', 1, [['main.cpp', GRADER_MAIN], ['queue.h', '// q']])).status).toBe(200);
      const conflict = await request(app).patch(`/admin/authoring/drafts/${d.id}`).set(as()).send({ expectedRevision: 2, submissionFilename: 'queue.h' });
      expect(conflict.status).toBe(409); expect(conflict.body.code).toBe('submission_filename_conflict');
      const renamed = await request(app).patch(`/admin/authoring/drafts/${d.id}`).set(as()).send({ expectedRevision: 2, submissionFilename: 'answer.hpp' });
      expect(renamed.status).toBe(200); expect(renamed.body.submissionFilename).toBe('answer.hpp');
    });
  });

  describe('grader and starter file routes', () => {
    it('are staff|admin only and validate params and body', async () => {
      const d = await createDraft();
      expect((await request(app).get(`/admin/authoring/drafts/${d.id}/files`)).status).toBe(401);
      expect((await request(app).get(`/admin/authoring/drafts/${d.id}/files`).set(as('user'))).status).toBe(403);
      expect((await upload(d.id, 'grader', 1, [['main.cpp', GRADER_MAIN]], 'user')).status).toBe(403);
      expect((await request(app).get(`/admin/authoring/drafts/${d.id}/files`).set(as('admin'))).status).toBe(200);
      expect((await upload(d.id, 'secret', 1, [['main.cpp', GRADER_MAIN]])).status).toBe(400);
      expect((await request(app).post(filesBase(d.id)).set(as()).attach('files', Buffer.from('x'), 'main.cpp')).status).toBe(400);
      expect((await request(app).post(filesBase(d.id)).set(as()).field('expectedRevision', '1')).status).toBe(400);
      expect((await request(app).get(`/admin/authoring/drafts/not-a-uuid/files`).set(as())).status).toBe(400);
    });

    it('stores byte-exact files, advances the revision and marks student-includable starter headers', async () => {
      const d = await createDraft();
      const tis620 = Buffer.from([0xa1, 0xd2, 0xc3, 0x0a]);
      const first = await request(app).post(filesBase(d.id)).set(as()).field('expectedRevision', '1')
        .attach('files', Buffer.from(GRADER_MAIN), 'main.cpp').attach('files', tis620, 'thai.h');
      expect(first.status).toBe(200); expect(first.body.draftRevision).toBe(2);
      const stored = (await pool.query("SELECT content FROM problem_draft_files WHERE filename='thai.h'")).rows[0].content;
      expect(Buffer.compare(stored, tis620)).toBe(0);
      expect((await upload(d.id, 'starter', 2, [['student.h', STARTER_STUDENT], ['pair.h', PAIR_H], ['notes.txt', 'hi']])).status).toBe(200);
      const listed = await request(app).get(`/admin/authoring/drafts/${d.id}/files`).set(as());
      expect(listed.body).toEqual(expect.objectContaining({ problemType: 'header', submissionFilename: 'student.h', revision: 3 }));
      expect(listed.body.files.map((f: { role: string; filename: string; studentIncludable: boolean; sizeBytes: number }) =>
        [f.role, f.filename, f.studentIncludable, f.sizeBytes])).toEqual([
        ['grader', 'main.cpp', false, Buffer.byteLength(GRADER_MAIN)], ['grader', 'thai.h', false, 4],
        ['starter', 'notes.txt', false, 2], ['starter', 'pair.h', true, Buffer.byteLength(PAIR_H)], ['starter', 'student.h', false, Buffer.byteLength(STARTER_STUDENT)],
      ]);
      const download = await request(app).get(`${filesBase(d.id)}/thai.h`).set(as()).buffer(true)
        .parse((res, done) => { const chunks: Buffer[] = []; res.on('data', c => chunks.push(Buffer.from(c))); res.on('end', () => done(null, Buffer.concat(chunks))); });
      expect(download.status).toBe(200); expect(Buffer.compare(download.body, tis620)).toBe(0);
      expect(download.headers['x-content-type-options']).toBe('nosniff');
      expect((await request(app).get(`${filesBase(d.id)}/missing.h`).set(as())).status).toBe(404);
    });

    it('applies the upload rules: grader extensions, no grader named like the submission, miscased starters, duplicates', async () => {
      const d = await createDraft();
      for (const [role, name] of [['grader', 'student.h'], ['grader', 'notes.txt'], ['grader', 'main.Cpp'], ['starter', 'main.CXX']] as const) {
        const response = await upload(d.id, role, 1, [[name, '// x']]);
        expect(response.status).toBe(400); expect(response.body.code).toBe('invalid_header_files');
      }
      expect((await upload(d.id, 'grader', 1, [['a.cpp', 'int x;'], ['a.cc', 'int y;']])).body.code).toBe('invalid_header_files');
      expect((await upload(d.id, 'grader', 1, [['.hidden.cpp', 'int x;']])).status).toBe(400);
      // A grader set may still lack its source while it is assembled.
      expect((await upload(d.id, 'grader', 1, [['pair.h', PAIR_H]])).status).toBe(200);
      expect(await revisionOf(d.id)).toBe(2);
    });

    it('enforces the 1 MiB per-file and 20-file caps', async () => {
      const d = await createDraft();
      const big = await request(app).post(filesBase(d.id)).set(as()).field('expectedRevision', '1')
        .attach('files', Buffer.alloc(1024 * 1024 + 1, 97), 'big.h');
      expect(big.status).toBe(413);
      let many = request(app).post(filesBase(d.id)).set(as()).field('expectedRevision', '1');
      for (let i = 0; i < 21; i += 1) many = many.attach('files', Buffer.from('//'), `f${i}.h`);
      expect((await many).status).toBe(400);
      expect(await revisionOf(d.id)).toBe(1);
    });

    it('replaces a whole role from a flat ZIP and rejects folders', async () => {
      const d = await createDraft();
      expect((await upload(d.id, 'grader', 1, [['old.cpp', '// old']])).status).toBe(200);
      const replaced = await request(app).put(filesBase(d.id)).set(as()).field('expectedRevision', '2')
        .attach('filesZip', await zipOf([['main.cpp', GRADER_MAIN], ['pair.h', PAIR_H]]), 'grader.zip');
      expect(replaced.status).toBe(200);
      expect(replaced.body.files.map((f: { filename: string }) => f.filename)).toEqual(['main.cpp', 'pair.h']);
      const nested = await request(app).put(filesBase(d.id)).set(as()).field('expectedRevision', '3')
        .attach('filesZip', await zipOf([['dir/main.cpp', GRADER_MAIN]]), 'grader.zip');
      expect(nested.status).toBe(400);
      expect((await problemFilesOfDraft(d.id)).map(f => f[1])).toEqual(['main.cpp', 'pair.h']);
    });

    it('refuses stale revisions, standard drafts and published drafts', async () => {
      const d = await createDraft();
      const stale = await upload(d.id, 'grader', 5, [['main.cpp', GRADER_MAIN]]);
      expect(stale.status).toBe(409); expect(stale.body).toEqual(expect.objectContaining({ code: 'revision_conflict', currentRevision: 1 }));
      const standard = await createDraft({ problemId: 'std', problemType: 'standard' });
      expect((await upload(standard.id, 'grader', 1, [['main.cpp', GRADER_MAIN]])).body.code).toBe('not_header_draft');
      const missing = await upload(randomUUID(), 'grader', 1, [['main.cpp', GRADER_MAIN]]);
      expect(missing.status).toBe(404);
      expect((await request(app).delete(`${filesBase(d.id)}/nope.cpp?expectedRevision=1`).set(as())).status).toBe(404);
    });

    it('previews the starter ZIP students will download', async () => {
      const d = await completeDraft();
      const zip = await request(app).get(`/admin/authoring/drafts/${d.id}/starter`).set(as()).buffer(true)
        .parse((res, done) => { const chunks: Buffer[] = []; res.on('data', c => chunks.push(Buffer.from(c))); res.on('end', () => done(null, Buffer.concat(chunks))); });
      expect(zip.status).toBe(200);
      expect(zip.headers['content-disposition']).toContain('hdr-test-starter.zip');
      const entries = (await unzipper.Open.buffer(zip.body)).files;
      expect(entries.map(e => e.path).sort()).toEqual(['main.cpp', 'pair.h', 'student.h']);
      const empty = await createDraft({ problemId: 'empty' });
      expect((await request(app).get(`/admin/authoring/drafts/${empty.id}/starter`).set(as())).status).toBe(404);
    });
  });

  async function problemFilesOfDraft(id: string) {
    return (await pool.query('SELECT role, filename FROM problem_draft_files WHERE draft_id=$1 ORDER BY role, filename', [id])).rows
      .map(r => [r.role, r.filename]);
  }

  describe('header jobs', () => {
    it('refuse to build an incomplete file set and capture the files of a complete one', async () => {
      const d = await createDraft();
      const queue = (action: string, revision: number) => request(app).post(`/admin/authoring/drafts/${d.id}/jobs/${action}`).set(as())
        .send({ expectedRevision: revision });
      const noGrader = await queue('compile', 1);
      expect(noGrader.status).toBe(400);
      expect(noGrader.body).toEqual(expect.objectContaining({ code: 'invalid_header_files' }));
      expect(noGrader.body.message).toMatch(/at least one C\+\+ source/);
      expect((await upload(d.id, 'grader', 1, [['main.cpp', GRADER_MAIN], ['pair.h', PAIR_H]])).status).toBe(200);
      const queued = await queue('compile', 2);
      expect(queued.status).toBe(202);
      const job = (await pool.query('SELECT request_snapshot FROM authoring_jobs WHERE id=$1', [queued.body.id])).rows[0];
      expect(job.request_snapshot.header).toEqual({ submissionFilename: 'student.h', starterFiles: [],
        graderFiles: [['main.cpp', GRADER_MAIN], ['pair.h', PAIR_H]].map(([filename, text]) => ({ filename,
          sizeBytes: Buffer.byteLength(text), sha256: createHash('sha256').update(text).digest('hex') })) });
      expect(job.request_snapshot.source).toBe(REFERENCE);
      const captured = (await pool.query('SELECT name, content FROM authoring_job_files WHERE job_id=$1 ORDER BY name', [queued.body.id])).rows;
      expect(captured.map(r => [r.name, r.content.toString('utf8')])).toEqual([['grader:main.cpp', GRADER_MAIN], ['grader:pair.h', PAIR_H]]);
      // Generators stay standalone programs: no header part in their snapshot.
      await pool.query("UPDATE authoring_jobs SET status='failed' WHERE id=$1", [queued.body.id]);
      await pool.query("UPDATE problem_drafts SET generator_cpp='int main(){}' WHERE id=$1", [d.id]);
      const generator = await request(app).post(`/admin/authoring/drafts/${d.id}/jobs/compile`).set(as()).send({ expectedRevision: 2, target: 'generator' });
      expect(generator.status).toBe(202);
      expect((await pool.query('SELECT request_snapshot FROM authoring_jobs WHERE id=$1', [generator.body.id])).rows[0].request_snapshot.header).toBeUndefined();
    });

    it('carries the header part into Verify All with the expected outputs', async () => {
      const d = await completeDraft();
      const queued = await queueVerifyJob(d.id, d.revision, database);
      if (queued.kind !== 'queued') throw new Error(queued.kind);
      expect(queued.job.request_snapshot!.header!.starterFiles.map(f => f.filename)).toEqual(['main.cpp', 'pair.h', 'student.h']);
      const names = (await pool.query('SELECT name FROM authoring_job_files WHERE job_id=$1 ORDER BY name', [queued.job.id])).rows.map(r => r.name);
      expect(names.filter((n: string) => /^(grader|starter):/.test(n))).toEqual(['grader:main.cpp', 'grader:pair.h',
        'starter:main.cpp', 'starter:pair.h', 'starter:student.h']);
    });
  });

  describe('publish and republish', () => {
    it('publishes a hidden header problem with its type, file name and byte-exact files', async () => {
      const d = await completeDraft();
      await verify(d.id, d.revision);
      const response = await publish(d.id, d.revision);
      expect(response.status).toBe(201);
      expect(response.body).toEqual(expect.objectContaining({ problemId: 'hdr-test', problemType: 'header', isVisible: false, caseCount: 2 }));
      const problem = (await pool.query('SELECT * FROM problems WHERE id=$1', ['hdr-test'])).rows[0];
      expect(problem).toEqual(expect.objectContaining({ problem_type: 'header', submission_filename: 'student.h', is_visible: false }));
      expect(await problemFiles()).toEqual([['grader', 'main.cpp', GRADER_MAIN], ['grader', 'pair.h', PAIR_H],
        ['starter', 'main.cpp', '// public main\n'], ['starter', 'pair.h', PAIR_H], ['starter', 'student.h', STARTER_STUDENT]]);
      const provenance = (await pool.query('SELECT * FROM authoring_published_problems WHERE draft_id=$1', [d.id])).rows[0];
      const digest = (await pool.query(PROBLEM_FILES_DIGEST_SQL, ['hdr-test'])).rows[0].digest;
      expect(provenance).toEqual(expect.objectContaining({ problem_type: 'header', submission_filename: 'student.h', files_sha256: digest }));
      // The reference header is never published; graders reach staff only.
      expect(JSON.stringify(problem)).not.toContain('2 * x');
      expect((await request(app).get('/problems/hdr-test/starter').set(as('user'))).status).toBe(404);
      const staffStarter = await request(app).get('/problems/hdr-test/starter').set(as('staff'));
      expect(staffStarter.status).toBe(200);
    });

    it('republishes in place: same problem, new files, still header', async () => {
      const d = await completeDraft();
      await verify(d.id, d.revision); expect((await publish(d.id, d.revision)).status).toBe(201);
      const reopened = await request(app).post(`/admin/authoring/drafts/${d.id}/new-revision`).set(as());
      expect(reopened.status).toBe(200);
      const revision = reopened.body.revision as number;
      const newMain = GRADER_MAIN.replace('GRADER_SECRET', 'GRADER_V2');
      expect((await upload(d.id, 'grader', revision, [['main.cpp', newMain]])).status).toBe(200);
      await request(app).delete(`/admin/authoring/drafts/${d.id}/files/starter/main.cpp?expectedRevision=${revision + 1}`).set(as()).expect(200);
      await verify(d.id, revision + 2);
      const response = await publish(d.id, revision + 2);
      expect(response.status).toBe(200);
      expect(response.body).toEqual(expect.objectContaining({ problemId: 'hdr-test', problemType: 'header' }));
      expect((await pool.query('SELECT COUNT(*)::int AS n FROM problems')).rows[0].n).toBe(1);
      expect(await problemFiles()).toEqual([['grader', 'main.cpp', newMain], ['grader', 'pair.h', PAIR_H],
        ['starter', 'pair.h', PAIR_H], ['starter', 'student.h', STARTER_STUDENT]]);
      const provenance = (await pool.query('SELECT files_sha256 FROM authoring_published_problems WHERE draft_id=$1', [d.id])).rows[0];
      expect(provenance.files_sha256).toBe((await pool.query(PROBLEM_FILES_DIGEST_SQL, ['hdr-test'])).rows[0].digest);
    });

    it('keeps the type locked after the first publication', async () => {
      const d = await completeDraft();
      await verify(d.id, d.revision); expect((await publish(d.id, d.revision)).status).toBe(201);
      const reopened = await request(app).post(`/admin/authoring/drafts/${d.id}/new-revision`).set(as());
      const locked = await request(app).patch(`/admin/authoring/drafts/${d.id}`).set(as())
        .send({ expectedRevision: reopened.body.revision, problemType: 'standard' });
      expect(locked.status).toBe(409); expect(locked.body.code).toBe('problem_type_locked');
    });

    it('refuses to overwrite header files edited outside authoring', async () => {
      const d = await completeDraft();
      await verify(d.id, d.revision); expect((await publish(d.id, d.revision)).status).toBe(201);
      await pool.query("UPDATE problem_files SET content=$1 WHERE problem_id='hdr-test' AND filename='main.cpp' AND role='grader'", [Buffer.from('// hand edit')]);
      const reopened = await request(app).post(`/admin/authoring/drafts/${d.id}/new-revision`).set(as());
      await verify(d.id, reopened.body.revision);
      const response = await publish(d.id, reopened.body.revision);
      expect(response.status).toBe(409); expect(response.body.code).toBe('published_problem_mismatch');
      expect((await problemFiles()).find(f => f[1] === 'main.cpp' && f[0] === 'grader')![2]).toBe('// hand edit');
    });

    it('lets the file name change on republish only while the problem has no submissions', async () => {
      const d = await completeDraft();
      await verify(d.id, d.revision); expect((await publish(d.id, d.revision)).status).toBe(201);
      const rename = async () => {
        const reopened = await request(app).post(`/admin/authoring/drafts/${d.id}/new-revision`).set(as());
        const patched = await request(app).patch(`/admin/authoring/drafts/${d.id}`).set(as())
          .send({ expectedRevision: reopened.body.revision, submissionFilename: 'answer.h' });
        expect(patched.status).toBe(200);
        await verify(d.id, patched.body.revision);
        return publish(d.id, patched.body.revision);
      };
      const user = (await pool.query("INSERT INTO users (username,password_hash,role) VALUES ('u','x','user') RETURNING id")).rows[0].id;
      await pool.query("INSERT INTO submissions (user_id,problem_id,code,language,overall_status,score) VALUES ($1,'hdr-test','x','cpp','Accepted',100)", [user]);
      const locked = await rename();
      expect(locked.status).toBe(409); expect(locked.body.code).toBe('submission_filename_locked');
      expect((await pool.query("SELECT submission_filename FROM problems WHERE id='hdr-test'")).rows[0].submission_filename).toBe('student.h');
      await pool.query('DELETE FROM submissions');
      await pool.query("UPDATE problem_drafts SET status='published' WHERE id=$1", [d.id]);
      const renamed = await rename();
      expect(renamed.status).toBe(200);
      expect((await pool.query("SELECT submission_filename FROM problems WHERE id='hdr-test'")).rows[0].submission_filename).toBe('answer.h');
    });

    it('never publishes a standard draft over a header problem, nor a header draft over an existing id', async () => {
      await pool.query("INSERT INTO problems (id,title,problem_type,submission_filename) VALUES ('taken','Imported','header','student.h')");
      const d = await completeDraft('taken');
      await verify(d.id, d.revision);
      const conflict = await publish(d.id, d.revision);
      expect(conflict.status).toBe(409); expect(conflict.body.code).toBe('problem_id_conflict');
      expect(await problemFiles('taken')).toEqual([]);

      // A standard publication whose problem was turned into a header problem
      // by hand is not matched by the standard republish guard.
      const std = await createDraft({ problemId: 'std-pub', problemType: 'standard', solutionCpp: '#include <iostream>\nint main(){}' });
      await pool.query(`INSERT INTO problem_draft_testcases (id,draft_id,case_number,original_input_filename,input_data,output_data,source,source_revision)
        VALUES ($1,$2,1,'1.in','1','2','uploaded',1)`, [randomUUID(), std.id]);
      await verify(std.id, 1); expect((await publish(std.id, 1)).status).toBe(201);
      await pool.query("UPDATE problems SET problem_type='header', submission_filename='student.h' WHERE id='std-pub'");
      const reopened = await request(app).post(`/admin/authoring/drafts/${std.id}/new-revision`).set(as());
      await verify(std.id, reopened.body.revision);
      const mismatch = await publish(std.id, reopened.body.revision);
      expect(mismatch.status).toBe(409); expect(mismatch.body.code).toBe('published_problem_mismatch');
    });

    it('deletes draft files with the draft and leaves the published files alone', async () => {
      const d = await completeDraft();
      await verify(d.id, d.revision); expect((await publish(d.id, d.revision)).status).toBe(201);
      expect((await request(app).delete(`/admin/authoring/drafts/${d.id}`).set(as())).status).toBe(200);
      expect((await pool.query('SELECT COUNT(*)::int AS n FROM problem_draft_files')).rows[0].n).toBe(0);
      expect((await problemFiles()).length).toBe(5);
    });
  });
});
