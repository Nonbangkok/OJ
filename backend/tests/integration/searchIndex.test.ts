import { randomUUID } from 'node:crypto';
import pg from 'pg';
import * as db from '../../db';
import { runMigrationsFromPool } from '../../scripts/migrate';
import { getSearchIndex } from '../../services/searchIndexService';
import { getHomeSummary } from '../../services/homeQueryService';

jest.unmock('pg');
jest.mock('../../db', () => ({ query: jest.fn(), pool: { connect: jest.fn() } }));
const databaseUrl = process.env.INTEGRATION_DATABASE_URL;
(databaseUrl ? describe : describe.skip)('GET /search/index service', () => {
  const schema = `search_${randomUUID().replaceAll('-', '')}`;
  const admin = new pg.Pool({ connectionString: databaseUrl });
  const pool = new pg.Pool({ connectionString: databaseUrl, options: `-c search_path=${schema}`, application_name: schema });
  const user = { userId: 1, isStaff: false };
  const staff = { userId: 2, isStaff: true };

  beforeAll(async () => { await admin.query(`CREATE SCHEMA ${schema}`); await runMigrationsFromPool(pool); });
  beforeEach(async () => {
    await pool.query('TRUNCATE submissions, lesson_progress, lessons, lesson_modules, lesson_tracks, problems, contests, users CASCADE');
    await pool.query("INSERT INTO users (id, username, password_hash, role) VALUES (1, 'user', 'x', 'user'), (2, 'staff', 'x', 'staff')");
    await pool.query(`INSERT INTO contests (id, title, start_time, end_time, status, is_visible) VALUES
      (1, 'c1', NOW() - INTERVAL '2 hours', NOW() + INTERVAL '1 hour', 'running', true),
      (2, 'c2', NOW() - INTERVAL '1 hour', NOW() + INTERVAL '1 hour', 'running', false)`);
    await problem('pub', {});
    await problem('hid', { visible: false });
    await problem('inc', { contest: 1 });
    await pool.query(`INSERT INTO lesson_tracks (id, slug, title, position, is_visible) VALUES (1, 't1', 'Track 1', 1, true), (2, 't2', 'Track 2', 2, false)`);
    await pool.query(`INSERT INTO lesson_modules (id, track_id, slug, title, position) VALUES (1, 1, 'm1', 'M1', 1), (2, 2, 'm2', 'M2', 1)`);
    for (const [id, mod, slug] of [[1, 1, 'l1'], [2, 2, 'l2']] as const) {
      await pool.query(
        `INSERT INTO lessons (id, module_id, slug, title, position, reading_minutes, source_md, content_html, content_hash)
         VALUES ($1, $2, $3, $3, 1, 1, '', '', repeat('a', 64))`, [id, mod, slug]);
    }
    (db.query as jest.Mock).mockImplementation((sql, values) => pool.query(sql, values));
    (db.pool.connect as jest.Mock).mockImplementation(() => pool.connect());
  });
  afterAll(async () => { await pool.end(); await admin.query(`DROP SCHEMA ${schema} CASCADE`); await admin.end(); });

  const problem = (id: string, opts: { visible?: boolean; contest?: number | null }) =>
    pool.query(
      `INSERT INTO problems (id, title, author, categories, time_limit_ms, memory_limit_mb, is_visible, contest_id)
       VALUES ($1, $2, 'A', '{}', 1000, 256, $3, $4)`,
      [id, `Title ${id}`, opts.visible ?? true, opts.contest ?? null],
    );
  const submit = async (userId: number, problemId: string, score: number) =>
    (await pool.query(
      `INSERT INTO submissions (user_id, problem_id, code, language, overall_status, score, results)
       VALUES ($1, $2, 'x', 'cpp', $3, $4, '[]'::jsonb) RETURNING id`,
      [userId, problemId, score === 100 ? 'Accepted' : 'Wrong Answer', score],
    )).rows[0].id as number;

  it('non-staff receive only visible standalone problems, visible tracks and visible contests', async () => {
    const index = await getSearchIndex(user);
    expect(index.problems.map(p => p.id)).toEqual(['pub']);
    expect(index.lessons.map(l => l.slug)).toEqual(['l1']);
    expect(index.contests.map(c => c.id)).toEqual([1]);
    for (const row of [...index.problems, ...index.lessons, ...index.contests]) expect(row).not.toHaveProperty('hidden');
  });

  it('staff receive everything and hidden rows are flagged', async () => {
    const index = await getSearchIndex(staff);
    expect(index.problems.map(p => p.id)).toEqual(['hid', 'inc', 'pub']);
    const byId = Object.fromEntries(index.problems.map(p => [p.id, p]));
    expect(byId.hid.hidden).toBe(true);
    expect(byId.inc.hidden).toBe(true);
    expect(byId.pub).not.toHaveProperty('hidden');
    expect(index.lessons.find(l => l.slug === 'l2')?.hidden).toBe(true);
    expect(index.lessons.find(l => l.slug === 'l1')).not.toHaveProperty('hidden');
    expect(index.contests.find(c => c.id === 2)?.hidden).toBe(true);
    expect(index.contests.find(c => c.id === 1)).not.toHaveProperty('hidden');
  });

  it("status follows the viewer's best score", async () => {
    await submit(1, 'pub', 40);
    expect((await getSearchIndex(user)).problems[0]).toMatchObject({ id: 'pub', status: 'attempted', type: 'standard' });
    await submit(1, 'pub', 100);
    expect((await getSearchIndex(user)).problems[0].status).toBe('solved');
    expect((await getSearchIndex(staff)).problems.find(p => p.id === 'pub')?.status).toBeNull();
  });

  it('guests get no status and no recent data', async () => {
    await submit(1, 'pub', 100);
    const index = await getSearchIndex({ userId: null, isStaff: false });
    expect(index.recent).toBeNull();
    expect(index.problems.every(p => p.status === null)).toBe(true);
    expect(index.lessons.every(l => l.completed === false)).toBe(true);
  });

  it('lesson completed reflects lesson_progress', async () => {
    await pool.query('INSERT INTO lesson_progress (user_id, lesson_id) VALUES (1, 1)');
    const index = await getSearchIndex(user);
    expect(index.lessons[0]).toMatchObject({ slug: 'l1', trackSlug: 't1', trackTitle: 'Track 1', completed: true });
  });

  it('recent submissions are the viewer\'s own, newest first, capped at 5', async () => {
    for (let i = 0; i < 6; i++) await submit(1, 'pub', 10);
    await submit(2, 'pub', 10);
    const submissions = (await getSearchIndex(user)).recent!.submissions;
    expect(submissions).toHaveLength(5);
    const ids = submissions.map(s => s.id);
    expect(ids).toEqual([...ids].sort((a, b) => b - a));
    expect(new Set(ids).size).toBe(5);
    expect(submissions.every(s => s.problemId === 'pub')).toBe(true);
    expect(submissions[0]).toMatchObject({ problemTitle: 'Title pub', status: 'Wrong Answer', score: 10 });
    expect(typeof submissions[0].submittedAt).toBe('string');
  });

  it('recent submissions follow submitted_at, not id (a contest finish re-inserts older rows)', async () => {
    const newer = await submit(1, 'pub', 10);
    const migrated = await submit(1, 'pub', 20);
    await pool.query("UPDATE submissions SET submitted_at = NOW() - INTERVAL '1 day' WHERE id = $1", [migrated]);
    expect(migrated).toBeGreaterThan(newer);
    expect((await getSearchIndex(user)).recent!.submissions.map(s => s.id)).toEqual([newer, migrated]);
  });

  it('recent submissions skip problems the viewer can no longer open', async () => {
    await submit(1, 'pub', 10);
    await pool.query("UPDATE problems SET contest_id = 1 WHERE id = 'pub'");
    expect((await getSearchIndex(user)).recent!.submissions).toEqual([]);
  });

  it('recent.continue equals the home continue', async () => {
    await submit(1, 'pub', 40);
    const index = await getSearchIndex(user);
    expect(index.recent!.continue).not.toBeNull();
    expect(index.recent!.continue).toEqual((await getHomeSummary(1)).continue);
  });
});
