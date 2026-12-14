import { randomUUID } from 'node:crypto';
import pg from 'pg';
import * as db from '../../db';
import { runMigrationsFromPool } from '../../scripts/migrate';
import { getAdminLessonOverview, importLessonBundle, previewLessonImport, setLessonTrackVisibility } from '../../services/lessonImportService';
import {
  findVisibleLessonId,
  getLearnLesson,
  getLearnLessonLinks,
  getLearnTrack,
  getLearnTracks,
  getLessonAsset,
  getProblemLessons,
  setLessonCompleted,
} from '../../services/lessonQueryService';
import { buildLessonBundle, lessonBundleEntries, PNG_1PX, sampleTracks, zipOf } from '../fixtures/lessonBundle';

jest.unmock('pg');
jest.mock('../../db', () => ({ query: jest.fn(), pool: { connect: jest.fn() }, withTransaction: jest.fn() }));

const databaseUrl = process.env.INTEGRATION_DATABASE_URL;

(databaseUrl ? describe : describe.skip)('lessons import and Learn reads (Postgres)', () => {
  const schema = `lesson_${randomUUID().replaceAll('-', '')}`;
  const admin = new pg.Pool({ connectionString: databaseUrl });
  const pool = new pg.Pool({ connectionString: databaseUrl, options: `-c search_path=${schema}`, application_name: schema });
  const guest = { userId: null, isStaff: false };
  let learner: { userId: number; isStaff: false };
  let staff: { userId: number; isStaff: true };

  beforeAll(async () => {
    await admin.query(`CREATE SCHEMA ${schema}`);
    await runMigrationsFromPool(pool);
  });

  beforeEach(async () => {
    await pool.query(`TRUNCATE lesson_imports, lesson_tracks, problems, users, contests RESTART IDENTITY CASCADE`);
    (db.query as jest.Mock).mockImplementation((sql: string, values?: unknown[]) => pool.query(sql, values));
    (db.pool.connect as jest.Mock).mockImplementation(() => pool.connect());
    (db.withTransaction as jest.Mock).mockImplementation(async (body: (client: pg.PoolClient) => Promise<unknown>) => {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await body(client);
        await client.query('COMMIT');
        return result;
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    });
    const users = await pool.query<{ id: number }>(
      `INSERT INTO users (username, password_hash, role) VALUES ('nattapat', 'x', 'user'), ('pim', 'x', 'staff') RETURNING id`,
    );
    learner = { userId: users.rows[0].id, isStaff: false };
    staff = { userId: users.rows[1].id, isStaff: true };
    await pool.query(
      `INSERT INTO problems (id, title, is_visible, difficulty) VALUES
         ('P0001', 'Count Steps', true, 800), ('P0002', 'Range Sum', true, 900), ('P0003', 'Subarray Sum K', true, 1300)`,
    );
  });

  afterAll(async () => {
    await pool.end();
    await admin.query(`DROP SCHEMA ${schema} CASCADE`);
    await admin.end();
  });

  const importSample = async (tracks = sampleTracks(), confirmRemovals = false, hideNewTracks = false) =>
    importLessonBundle(await buildLessonBundle(tracks), { userId: staff.userId, confirmRemovals, hideNewTracks });

  it('previews a first import without writing anything', async () => {
    const plan = await previewLessonImport(await buildLessonBundle(sampleTracks()));
    expect(plan.issues).toEqual([]);
    expect(plan.lessons.added.map((l) => l.slug)).toEqual(['time-complexity', 'prefix-sums', 'bfs']);
    expect(plan.tracks.added).toEqual(['foundations', 'graphs']);
    expect((await pool.query('SELECT COUNT(*)::int AS n FROM lessons')).rows[0].n).toBe(0);
  });

  it('imports tracks, modules, lessons, problems and assets, and records the import', async () => {
    const result = await importSample();
    expect(result.kind).toBe('imported');

    const overview = await getAdminLessonOverview();
    expect(overview.tracks.map((t) => [t.slug, t.module_count, t.lesson_count])).toEqual([['foundations', 1, 2], ['graphs', 1, 1]]);
    expect(overview.imports[0]).toMatchObject({ imported_by: 'pim', source_commit: 'a1b2c3d', added: 3, changed: 0, removed: 0 });

    const problems = await pool.query('SELECT problem_id, position, role FROM lesson_problems ORDER BY problem_id');
    expect(problems.rows).toEqual([
      { problem_id: 'P0001', position: 1, role: 'example' },
      { problem_id: 'P0002', position: 1, role: 'example' },
      { problem_id: 'P0003', position: 2, role: 'practice' },
    ]);
    expect(await getLessonAsset('prefix-sums', 'figure-1.png', guest)).toEqual({ mimeType: 'image/png', data: PNG_1PX });
  });

  it('refuses a bundle that names a problem this grader does not have', async () => {
    const tracks = sampleTracks();
    tracks[1].modules[0].lessons[0].body += '\n\n:::problem P9999';
    tracks[1].modules[0].lessons[0].problems = [{ id: 'P9999', role: 'practice' }];
    const result = await importSample(tracks);
    expect(result.kind).toBe('invalid');
    expect(result.plan.issues).toEqual([{ path: 'graphs/01-traversal/bfs.md', message: 'problem "P9999" does not exist in this grader' }]);
    expect((await pool.query('SELECT COUNT(*)::int AS n FROM lessons')).rows[0].n).toBe(0);
  });

  it('keeps progress across re-imports, diffs by slug, and needs confirmation to delete completed lessons', async () => {
    await importSample();
    const bfsId = (await findVisibleLessonId('bfs', learner))!;
    await setLessonCompleted(learner.userId, bfsId, true);
    const prefixId = (await findVisibleLessonId('prefix-sums', learner))!;
    await setLessonCompleted(learner.userId, prefixId, true);

    const edited = sampleTracks();
    edited[0].modules[0].lessons[1].body += '\n\nแก้นิดหน่อย';
    edited[1].modules[0].lessons = [{ slug: 'dfs', title: 'DFS', body: 'ลงลึกก่อน แล้วค่อยถอย' }];

    const blocked = await importSample(edited);
    expect(blocked.kind).toBe('needs_confirmation');
    expect(blocked.plan.lessons).toMatchObject({
      added: [expect.objectContaining({ slug: 'dfs' })],
      changed: [expect.objectContaining({ slug: 'prefix-sums' })],
      removed: [expect.objectContaining({ slug: 'bfs', usersWithProgress: 1 })],
      unchanged: 1,
    });
    expect(await findVisibleLessonId('bfs', learner)).toBe(bfsId);

    const applied = await importSample(edited, true);
    expect(applied.kind).toBe('imported');
    expect(await findVisibleLessonId('bfs', learner)).toBeNull();
    expect(await findVisibleLessonId('prefix-sums', learner)).toBe(prefixId);
    const progress = await pool.query('SELECT lesson_id FROM lesson_progress WHERE user_id = $1', [learner.userId]);
    expect(progress.rows).toEqual([{ lesson_id: prefixId }]);

    const unchanged = await importSample(edited);
    expect(unchanged.kind).toBe('imported');
    expect(unchanged.plan.lessons).toMatchObject({ added: [], changed: [], removed: [], unchanged: 3 });
  });

  it('removes tracks and modules the bundle no longer has', async () => {
    await importSample();
    const onlyFoundations = sampleTracks().slice(0, 1);
    const result = await importSample(onlyFoundations);
    expect(result.kind).toBe('imported');
    expect(result.plan.tracks.removed).toEqual(['graphs']);
    expect((await pool.query('SELECT slug FROM lesson_tracks')).rows).toEqual([{ slug: 'foundations' }]);
    expect((await pool.query('SELECT COUNT(*)::int AS n FROM lesson_modules')).rows[0].n).toBe(1);
  });

  it('moves a lesson between modules without losing its progress', async () => {
    await importSample();
    const id = (await findVisibleLessonId('bfs', learner))!;
    await setLessonCompleted(learner.userId, id, true);
    const moved = sampleTracks();
    moved[0].modules[0].lessons.push(moved[1].modules[0].lessons[0]);
    moved.pop();
    const result = await importSample(moved);
    expect(result.kind).toBe('imported');
    expect(await findVisibleLessonId('bfs', learner)).toBe(id);
    const track = await getLearnTrack('foundations', learner);
    expect(track!.modules[0].lessons.map((l) => [l.slug, l.completed])).toEqual([
      ['time-complexity', false], ['prefix-sums', false], ['bfs', true],
    ]);
  });

  it('serves tracks, progress counts and the next lesson to continue', async () => {
    await importSample();
    expect((await getLearnTracks(guest)).tracks.map((t) => [t.slug, t.lessonCount, t.completedCount]))
      .toEqual([['foundations', 2, null], ['graphs', 1, null]]);

    await setLessonCompleted(learner.userId, (await findVisibleLessonId('time-complexity', learner))!, true);
    const mine = await getLearnTracks(learner);
    expect(mine.tracks[0].completedCount).toBe(1);
    expect(mine.continueLesson).toEqual({
      trackSlug: 'foundations', trackTitle: 'Foundations', moduleTitle: 'Complexity',
      lessonSlug: 'prefix-sums', lessonTitle: 'Prefix Sums', minutes: 12,
    });
  });

  it('imports new tracks hidden when asked, and leaves existing tracks as staff set them', async () => {
    const foundationsOnly = sampleTracks().slice(0, 1);
    await importSample(foundationsOnly, false, true);
    expect((await getLearnTracks(learner)).tracks).toEqual([]);
    const foundationsId = (await pool.query<{ id: number }>(`SELECT id FROM lesson_tracks WHERE slug = 'foundations'`)).rows[0].id;
    await setLessonTrackVisibility(foundationsId, true);

    const result = await importSample(sampleTracks(), false, true);
    expect(result.plan.tracks.added).toEqual(['graphs']);
    expect((await getLearnTracks(learner)).tracks.map((t) => t.slug)).toEqual(['foundations']);
    expect((await getLearnTrack('graphs', staff))!.track.isVisible).toBe(false);

    // Showing new tracks at once never re-shows a track staff hid.
    await setLessonTrackVisibility(foundationsId, false);
    await importSample(sampleTracks(), false, false);
    expect((await getLearnTracks(learner)).tracks.map((t) => t.slug)).toEqual([]);
  });

  it('continues in the next track once the last-touched track is done', async () => {
    await importSample();
    for (const slug of ['time-complexity', 'prefix-sums']) {
      await setLessonCompleted(learner.userId, (await findVisibleLessonId(slug, learner))!, true);
    }
    expect((await getLearnTracks(learner)).continueLesson).toMatchObject({ trackSlug: 'graphs', lessonSlug: 'bfs' });

    // Done with the last track too: fall back to an earlier track that still has work.
    await setLessonCompleted(learner.userId, (await findVisibleLessonId('prefix-sums', learner))!, false);
    await setLessonCompleted(learner.userId, (await findVisibleLessonId('bfs', learner))!, true);
    expect((await getLearnTracks(learner)).continueLesson).toMatchObject({ trackSlug: 'foundations', lessonSlug: 'prefix-sums' });

    // A hidden track is never the place to continue for a learner.
    await setLessonCompleted(learner.userId, (await findVisibleLessonId('bfs', learner))!, false);
    await setLessonCompleted(learner.userId, (await findVisibleLessonId('prefix-sums', learner))!, true);
    const graphsId = (await pool.query<{ id: number }>(`SELECT id FROM lesson_tracks WHERE slug = 'graphs'`)).rows[0].id;
    await setLessonTrackVisibility(graphsId, false);
    expect((await getLearnTracks(learner)).continueLesson).toBeNull();

    // Everything done: nothing to continue.
    await setLessonTrackVisibility(graphsId, true);
    await setLessonCompleted(learner.userId, (await findVisibleLessonId('bfs', learner))!, true);
    expect((await getLearnTracks(learner)).continueLesson).toBeNull();
  });

  it('counts only the problems a learner can open on the track page', async () => {
    await importSample();
    await pool.query(`INSERT INTO user_problem_rewards (user_id, problem_id, xp_awarded) VALUES ($1, 'P0002', 10), ($1, 'P0003', 10)`, [learner.userId]);
    await pool.query(`UPDATE problems SET is_visible = false WHERE id = 'P0003'`);
    const prefix = (track: Awaited<ReturnType<typeof getLearnTrack>>) =>
      track!.modules[0].lessons.find((l) => l.slug === 'prefix-sums')!;
    expect(prefix(await getLearnTrack('foundations', learner))).toMatchObject({ problemCount: 1, solvedCount: 1 });
    expect(prefix(await getLearnTrack('foundations', staff))).toMatchObject({ problemCount: 2 });
  });

  it('lists the lessons that use a problem, within what the viewer may see', async () => {
    await importSample();
    expect(await getProblemLessons('P0002', guest)).toEqual([
      { trackSlug: 'foundations', trackTitle: 'Foundations', lessonSlug: 'prefix-sums', lessonTitle: 'Prefix Sums', role: 'example' },
    ]);
    expect(await getProblemLessons('P0001', learner)).toEqual([
      expect.objectContaining({ trackSlug: 'foundations', lessonSlug: 'time-complexity', role: 'example' }),
    ]);
    expect(await getProblemLessons('P9999', learner)).toEqual([]);

    const foundationsId = (await pool.query<{ id: number }>(`SELECT id FROM lesson_tracks WHERE slug = 'foundations'`)).rows[0].id;
    await setLessonTrackVisibility(foundationsId, false);
    expect(await getProblemLessons('P0001', learner)).toEqual([]);
    expect(await getProblemLessons('P0001', staff)).toHaveLength(1);
    await setLessonTrackVisibility(foundationsId, true);

    await pool.query(`UPDATE problems SET is_visible = false WHERE id = 'P0002'`);
    expect(await getProblemLessons('P0002', learner)).toEqual([]);
    expect(await getProblemLessons('P0002', staff)).toHaveLength(1);
  });

  it('derives problem status and hides contest problems from learners', async () => {
    await importSample();
    await pool.query(
      `INSERT INTO user_problem_rewards (user_id, problem_id, xp_awarded) VALUES ($1, 'P0002', 10)`,
      [learner.userId],
    );
    await pool.query(
      `INSERT INTO submissions (user_id, problem_id, code, language, overall_status, score, results) VALUES
         ($1, 'P0002', 'x', 'cpp', 'Accepted', 100, '[{"testCase":1,"status":"Accepted"},{"testCase":2,"status":"Accepted"}]'),
         ($1, 'P0002', 'x', 'cpp', 'Wrong Answer', 50, '[{"testCase":1,"status":"Accepted"},{"testCase":2,"status":"Wrong Answer"}]')`,
      [learner.userId],
    );
    const contest = await pool.query<{ id: number }>(
      `INSERT INTO contests (title, start_time, end_time, status) VALUES ('Weekly', NOW(), NOW() + interval '1 hour', 'running') RETURNING id`,
    );
    await pool.query(`UPDATE problems SET contest_id = $1 WHERE id = 'P0003'`, [contest.rows[0].id]);

    const lesson = (await getLearnLesson('prefix-sums', learner))!;
    expect(lesson.lesson.html).toContain('data-lesson="solution" data-problem="P0002"');
    expect(lesson.lesson.completed).toBe(false);
    expect(lesson.previous).toEqual({ slug: 'time-complexity', title: 'Time Complexity' });
    expect(lesson.next).toBeNull();
    expect(lesson.module).toEqual({ slug: 'complexity', title: 'Complexity', lessonCount: 2, completedCount: 0 });
    expect(lesson.problems).toEqual([
      {
        position: 1, role: 'example', available: true, id: 'P0002', title: 'Range Sum', difficulty: 900,
        problemType: 'standard', status: 'solved', bestScore: 100, caseStatuses: ['Accepted', 'Accepted'],
      },
      {
        position: 2, role: 'practice', available: false, id: null, title: null, difficulty: null,
        problemType: null, status: null, bestScore: null, caseStatuses: null,
      },
    ]);

    const asStaff = (await getLearnLesson('prefix-sums', staff))!;
    expect(asStaff.problems[1]).toMatchObject({ available: false, unavailableReason: 'in_contest', id: 'P0003', status: 'not_tried' });

    const asGuest = (await getLearnLesson('prefix-sums', guest))!;
    expect(asGuest.problems[0]).toMatchObject({ id: 'P0002', status: null, bestScore: null, caseStatuses: null });
    expect(asGuest.lesson.completed).toBeNull();

    // The visualizer's slim read carries the same problems and no body.
    const links = (await getLearnLessonLinks('prefix-sums', learner))!;
    expect(links).toEqual({
      lesson: { slug: 'prefix-sums', title: lesson.lesson.title },
      track: lesson.track,
      problems: lesson.problems,
    });
  });

  it('follows problem renames and drops deleted problems from lessons', async () => {
    await importSample();
    await pool.query(`UPDATE problems SET id = 'P0002-renamed' WHERE id = 'P0002'`);
    await pool.query(`DELETE FROM problems WHERE id = 'P0003'`);
    const lesson = (await getLearnLesson('prefix-sums', staff))!;
    expect(lesson.problems.map((p) => p.id)).toEqual(['P0002-renamed']);
  });

  it('restores the problem links of an unchanged lesson once a deleted problem is back', async () => {
    await importSample();
    await pool.query(`DELETE FROM problems WHERE id = 'P0003'`);
    await pool.query(`INSERT INTO problems (id, title, is_visible, difficulty) VALUES ('P0003', 'Subarray Sum K', true, 1300)`);
    const again = await importSample();
    expect(again.kind).toBe('imported');
    expect(again.plan.lessons.changed).toEqual([]);
    const lesson = (await getLearnLesson('prefix-sums', staff))!;
    expect(lesson.problems.map((p) => p.id)).toEqual(['P0002', 'P0003']);
  });

  it('blanks the ids of unavailable problems in the lesson HTML for non-staff', async () => {
    await importSample();
    await pool.query(`UPDATE problems SET is_visible = false WHERE id = 'P0002'`);
    const asLearner = (await getLearnLesson('prefix-sums', learner))!;
    expect(asLearner.lesson.html).not.toContain('P0002');
    expect(asLearner.lesson.html).toContain('data-lesson="problem" data-problem=""');
    expect(asLearner.lesson.html).toContain('data-lesson="solution" data-problem=""');
    const asStaff = (await getLearnLesson('prefix-sums', staff))!;
    expect(asStaff.lesson.html).toContain('data-lesson="problem" data-problem="P0002"');
  });

  it('hides a hidden track and everything in it from non-staff', async () => {
    await importSample();
    const trackId = (await pool.query<{ id: number }>(`SELECT id FROM lesson_tracks WHERE slug = 'graphs'`)).rows[0].id;
    expect(await setLessonTrackVisibility(trackId, false)).toBe(true);
    expect(await setLessonTrackVisibility(99999, false)).toBe(false);

    expect((await getLearnTracks(learner)).tracks.map((t) => t.slug)).toEqual(['foundations']);
    expect(await getLearnTrack('graphs', learner)).toBeNull();
    expect(await getLearnLesson('bfs', learner)).toBeNull();
    expect(await getLearnLessonLinks('bfs', learner)).toBeNull();
    expect(await getLearnLessonLinks('bfs', staff)).not.toBeNull();
    expect(await findVisibleLessonId('bfs', learner)).toBeNull();
    expect((await getLearnTrack('graphs', staff))!.track.isVisible).toBe(false);

    // A re-import keeps the staff's visibility choice.
    await importSample();
    expect(await getLearnTrack('graphs', learner)).toBeNull();
  });

  it('marks and unmarks completion idempotently', async () => {
    await importSample();
    const id = (await findVisibleLessonId('bfs', learner))!;
    const first = await setLessonCompleted(learner.userId, id, true);
    const again = await setLessonCompleted(learner.userId, id, true);
    expect(again).toEqual(first);
    expect(await setLessonCompleted(learner.userId, id, false)).toBeNull();
    expect(await setLessonCompleted(learner.userId, id, false)).toBeNull();
    expect((await pool.query('SELECT COUNT(*)::int AS n FROM lesson_progress')).rows[0].n).toBe(0);
  });

  it('rolls back everything when a write fails part-way', async () => {
    await importSample();
    const entries = lessonBundleEntries(sampleTracks());
    entries['graphs/01-traversal/bfs.md'] = 'เปลี่ยนแล้ว';
    const zip = await zipOf(entries);
    const original = (db.withTransaction as jest.Mock).getMockImplementation()!;
    (db.withTransaction as jest.Mock).mockImplementationOnce(async (body: (client: pg.PoolClient) => Promise<unknown>) =>
      original(async (client: pg.PoolClient) => {
        const failing = Object.create(client) as pg.PoolClient;
        failing.query = ((text: string, values?: unknown[]) => (
          String(text).includes('INSERT INTO lesson_imports')
            ? Promise.reject(new Error('disk full'))
            : client.query(text, values))) as pg.PoolClient['query'];
        return body(failing);
      }));
    await expect(importLessonBundle(zip, { userId: staff.userId, confirmRemovals: false, hideNewTracks: false })).rejects.toThrow('disk full');
    const bfs = await pool.query(`SELECT source_md FROM lessons WHERE slug = 'bfs'`);
    expect(bfs.rows[0].source_md).toContain('เดินทีละชั้น');
  });
});
