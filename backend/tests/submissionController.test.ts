import request from 'supertest';
import express, { Express, Request, Response, NextFunction } from 'express';
import session from 'express-session';
import submissionRouter from '../controllers/submissionController';
import * as db from '../db';
import { processContestSubmission, processSubmission } from '../services/submissionService';
import { errorHandler } from '../middleware/errorHandler';
import { getSearchIndex } from '../services/searchIndexService';
import { getSiteAccessMode } from '../services/siteSettingsService';

// Mock dependencies
jest.mock('../db');
jest.mock('../services/siteSettingsService', () => ({
    getSiteAccessMode: jest.fn().mockResolvedValue('public'),
    updateSiteAccessMode: jest.fn(),
    resetSiteAccessModeCache: jest.fn(),
}));
jest.mock('../services/submissionService');
jest.mock('../services/searchIndexService', () => ({ getSearchIndex: jest.fn() }));
jest.mock('../middleware/auth', () => ({
    requireAuth: (req: Request, _res: Response, next: NextFunction) => {
        // Keep an explicitly staged identity (staff/admin apps below) instead
        // of stomping it — the default stays a regular user. Handlers read
        // req.user (post-revalidation), not raw session fields.
        req.user = req.user ?? { id: 1, username: 'user1', role: 'user', hasAvatar: false };
        next();
    },
}));

describe('Submission Controller', () => {
    let app: Express;
    let requestUser: NonNullable<Request['user']>;

    beforeEach(() => {
        app = express();
        app.use(express.json());
        app.use(session({
            secret: 'test-secret',
            resave: false,
            saveUninitialized: false,
        }));
        // Handlers read the user context (req.user), not raw session fields.
        app.use((req: Request, _res: Response, next: NextFunction) => {
            req.user = requestUser;
            next();
        });
        app.use('/', submissionRouter);
        app.use(errorHandler);
        jest.clearAllMocks();
        requestUser = { id: 1, username: 'user1', role: 'user', hasAvatar: false };
    });

    describe('POST /submit', () => {
        it('rejects new submissions from a locked regular user before touching submission data', async () => {
            requestUser = { ...requestUser, submissionsLocked: true };
            const res = await request(app)
                .post('/submit')
                .send({ problemId: 'P1', language: 'cpp', code: 'int main(){}' });

            expect(res.status).toBe(403);
            expect(res.body.message).toMatch(/locked/i);
            expect(db.query).not.toHaveBeenCalled();
            expect(processSubmission).not.toHaveBeenCalled();
        });

        it('does not apply the submission lock to staff', async () => {
            requestUser = { ...requestUser, role: 'staff', submissionsLocked: true };
            (db.query as jest.Mock)
                .mockResolvedValueOnce({ rows: [{ 1: 1 }] })
                .mockResolvedValueOnce({ rows: [{ 1: 1 }] })
                .mockResolvedValueOnce({ rows: [{ id: 404 }] });

            const res = await request(app)
                .post('/submit')
                .send({ problemId: 'P1', language: 'cpp', code: 'int main(){}' });
            expect(res.status).toBe(202);
        });
        it('should return 400 for invalid payload (zod validation)', async () => {
            const res = await request(app)
                .post('/submit')
                .send({ problemId: '', language: 'cpp', code: '' });

            expect(res.status).toBe(400);
            expect(res.body.message).toBe('Validation failed');
            expect(Array.isArray(res.body.errors)).toBe(true);
        });

        it('should return 400 if language is not supported', async () => {
            const res = await request(app)
                .post('/submit')
                .send({ problemId: 'P1', language: 'kotlin', code: 'println(1)' });

            expect(res.status).toBe(400);
            expect(res.body.message).toBe('Validation failed');
        });

        it('should accept a python submission', async () => {
            (db.query as jest.Mock).mockResolvedValueOnce({ rows: [{ 1: 1 }] }); // Testcase exists check (DB-06)
            (db.query as jest.Mock).mockResolvedValueOnce({ rows: [{ 1: 1 }] }); // Problem exists check
            (db.query as jest.Mock).mockResolvedValueOnce({ rows: [{ id: 303 }] }); // Insertion result

            const res = await request(app)
                .post('/submit')
                .send({ problemId: 'P1', language: 'python', code: 'print("hello")' });

            expect(res.status).toBe(202);
            expect(res.body.submissionId).toBe(303);
            expect(processSubmission).toHaveBeenCalledWith(303);
        });

        it('should accept a valid regular submission', async () => {
            (db.query as jest.Mock).mockResolvedValueOnce({ rows: [{ 1: 1 }] }); // Testcase exists check (DB-06)
            (db.query as jest.Mock).mockResolvedValueOnce({ rows: [{ 1: 1 }] }); // Problem exists check
            (db.query as jest.Mock).mockResolvedValueOnce({ rows: [{ id: 101 }] }); // Insertion result

            const res = await request(app)
                .post('/submit')
                .send({ problemId: 'P1', language: 'cpp', code: '#include <iostream>' });

            expect(res.status).toBe(202);
            expect(res.body.submissionId).toBe(101);
            expect(processSubmission).toHaveBeenCalledWith(101);
        });

        it('should return 400 if problem is not available', async () => {
            (db.query as jest.Mock).mockResolvedValueOnce({ rows: [{ 1: 1 }] }); // Testcase exists check (DB-06)
            (db.query as jest.Mock).mockResolvedValueOnce({ rows: [] }); // Problem not found or invisible

            const res = await request(app)
                .post('/submit')
                .send({ problemId: 'P1', language: 'cpp', code: '#include <iostream>' });

            expect(res.status).toBe(400);
            expect(res.body.message).toBe('Problem is not available for submission.');
        });

        it('should return 400 when the problem has no test cases (DB-06/JUDGE-010)', async () => {
            (db.query as jest.Mock).mockResolvedValueOnce({ rows: [] }); // Testcase check: none

            const res = await request(app)
                .post('/submit')
                .send({ problemId: 'EMPTY', language: 'cpp', code: '#include <iostream>' });

            expect(res.status).toBe(400);
            expect(res.body.message).toContain('no test cases yet');
            // Nothing was queued or inserted.
            expect(processSubmission).not.toHaveBeenCalled();
            expect(db.query).toHaveBeenCalledTimes(1);
        });

        it('should accept a valid contest submission and queue contest judge', async () => {
            (db.query as jest.Mock)
                .mockResolvedValueOnce({ rows: [{ 1: 1 }] }) // testcase exists check (DB-06)
                .mockResolvedValueOnce({
                    rows: [{ id: 1, status: 'running', start_time: new Date(Date.now() - 3600_000), end_time: new Date(Date.now() + 3600_000), is_visible: true }]
                }) // contest exists + running
                .mockResolvedValueOnce({ rows: [{ exists: 1 }] }) // participant check
                .mockResolvedValueOnce({ rows: [{ exists: 1 }] }) // problem in contest
                .mockResolvedValueOnce({ rows: [{ id: 202 }] }); // insert contest submission

            const res = await request(app)
                .post('/submit')
                .send({ problemId: 'CP1', language: 'cpp', code: '#include <iostream>', contestId: '1' });

            expect(res.status).toBe(202);
            expect(res.body.submissionId).toBe(202);
            expect(res.body.isContestSubmission).toBe(true);
            expect(processContestSubmission).toHaveBeenCalledWith(202);
            expect(processSubmission).not.toHaveBeenCalled();
        });

        it('should return 403 when user is not a contest participant', async () => {
            (db.query as jest.Mock)
                .mockResolvedValueOnce({ rows: [{ 1: 1 }] }) // testcase exists check (DB-06)
                .mockResolvedValueOnce({
                    rows: [{ id: 1, status: 'running', start_time: new Date(Date.now() - 3600_000), end_time: new Date(Date.now() + 3600_000), is_visible: true }]
                })
                .mockResolvedValueOnce({ rows: [] }); // participant check

            const res = await request(app)
                .post('/submit')
                .send({ problemId: 'CP1', language: 'cpp', code: '#include <iostream>', contestId: '1' });

            expect(res.status).toBe(403);
            expect(res.body.message).toBe('You must join the contest before submitting.');
        });

        it('should return 400 when contest is not running', async () => {
            (db.query as jest.Mock)
                .mockResolvedValueOnce({ rows: [{ 1: 1 }] }) // testcase exists check (DB-06)
                .mockResolvedValueOnce({
                    rows: [{ id: 1, status: 'scheduled', start_time: new Date(Date.now() - 3600_000), end_time: new Date(Date.now() + 3600_000), is_visible: true }]
                });

            const res = await request(app)
                .post('/submit')
                .send({ problemId: 'CP1', language: 'cpp', code: '#include <iostream>', contestId: '1' });

            expect(res.status).toBe(400);
            expect(res.body.message).toContain('Contest is not running');
        });
    });

    describe('GET /submissions', () => {
        it('should return a list of submissions', async () => {
            const mockSubmissions = [
                { id: 101, username: 'testuser', problem_id: 'P1', overall_status: 'Accepted' }
            ];
            (db.query as jest.Mock).mockResolvedValueOnce({ rows: mockSubmissions });

            const res = await request(app).get('/submissions');

            expect(res.status).toBe(200);
            expect(res.body).toEqual(mockSubmissions);
            // PROBLEM-001: non-staff feed filters hidden/contest problems.
            expect(db.query).toHaveBeenCalledWith(
                expect.stringContaining('p.is_visible = true AND p.contest_id IS NULL'),
                [],
            );
        });

        it('should return filtered submissions for mine filter', async () => {
            (db.query as jest.Mock).mockResolvedValueOnce({
                rows: [{ id: 301, username: 'u1', problem_id: 'P1', overall_status: 'Accepted' }]
            });

            const res = await request(app).get('/submissions?filter=mine');

            expect(res.status).toBe(200);
            expect(res.body.length).toBe(1);
        });

        it('should reject a contest feed for a non-participant (SUB-002)', async () => {
            // 1. contest exists, 2. participant check -> not a participant
            (db.query as jest.Mock)
                .mockResolvedValueOnce({ rows: [{ status: 'running', is_visible: true }] })
                .mockResolvedValueOnce({ rows: [] });

            const res = await request(app).get('/submissions?contestId=1');

            expect(res.status).toBe(403);
            expect(res.body.message).toBe('You must join this contest to view its submissions.');
        });

        it('should return 404 for a contest feed when the contest does not exist', async () => {
            (db.query as jest.Mock).mockResolvedValueOnce({ rows: [] });

            const res = await request(app).get('/submissions?contestId=999');

            expect(res.status).toBe(404);
            expect(res.body.message).toBe('Contest not found.');
        });

        it('should return a contest feed for a participant', async () => {
            const mockRows = [{ id: 5, username: 'u1', problem_id: 'CP1' }];
            (db.query as jest.Mock)
                .mockResolvedValueOnce({ rows: [{ status: 'running', is_visible: true }] }) // contest exists
                .mockResolvedValueOnce({ rows: [{ exists: 1 }] }) // participant
                .mockResolvedValueOnce({ rows: mockRows }); // feed rows

            const res = await request(app).get('/submissions?contestId=1');

            expect(res.status).toBe(200);
            expect(res.body).toEqual(mockRows);
        });

        it('should return 200 for staff on a contest feed without a participant row', async () => {
            const staffApp = express();
            staffApp.use(express.json());
            staffApp.use(session({ secret: 'test-secret', resave: false, saveUninitialized: false }));
            staffApp.use((req: Request, _res: Response, next: NextFunction) => {
                req.user = { id: 1, username: 'user1', role: 'staff', hasAvatar: false };
                next();
            });
            staffApp.use('/', submissionRouter);
            staffApp.use(errorHandler);

            const mockRows = [{ id: 5, username: 'u1', problem_id: 'CP1' }];
            (db.query as jest.Mock)
                .mockResolvedValueOnce({ rows: [{ status: 'running', is_visible: true }] })
                .mockResolvedValueOnce({ rows: mockRows });

            const res = await request(staffApp).get('/submissions?contestId=1');

            expect(res.status).toBe(200);
            expect(res.body).toEqual(mockRows);
        });

        it('should accept a page param and reject out-of-range pages (SUB-004)', async () => {
            (db.query as jest.Mock).mockResolvedValue({ rows: [] });

            const ok = await request(app).get('/submissions?page=2');
            expect(ok.status).toBe(200);

            const tooHigh = await request(app).get('/submissions?page=501');
            expect(tooHigh.status).toBe(400);
            expect(tooHigh.body.message).toBe('Validation failed');

            const zero = await request(app).get('/submissions?page=0');
            expect(zero.status).toBe(400);
        });
    });

    describe('GET /search/index', () => {
        const index = { problems: [], lessons: [], contests: [], recent: null };

        it('answers with the index and no-store', async () => {
            (getSearchIndex as jest.Mock).mockResolvedValue(index);
            const res = await request(app).get('/search/index');
            expect(res.status).toBe(200);
            expect(res.body).toEqual(index);
            expect(res.headers['cache-control']).toBe('private, no-store');
            expect(getSearchIndex).toHaveBeenCalledWith({ userId: 1, isStaff: false });
        });

        it('rejects query parameters', async () => {
            const res = await request(app).get('/search/index?q=x');
            expect(res.status).toBe(400);
            expect(getSearchIndex).not.toHaveBeenCalled();
        });

        it('a PRIVATE-mode guest gets 401', async () => {
            (getSiteAccessMode as jest.Mock).mockResolvedValueOnce('private');
            requestUser = undefined as unknown as NonNullable<Request['user']>;
            const res = await request(app).get('/search/index');
            expect(res.status).toBe(401);
            expect(getSearchIndex).not.toHaveBeenCalled();
        });
    });

    describe('GET /search/problems', () => {
        it('should return empty array when q is missing', async () => {
            const res = await request(app).get('/search/problems');

            expect(res.status).toBe(200);
            expect(res.body).toEqual([]);
            expect(db.query).not.toHaveBeenCalled();
        });

        it('restricts the default search to visible, non-contest problems for regular users (PROBLEM-001)', async () => {
            (db.query as jest.Mock).mockResolvedValueOnce({
                rows: [{ id: 'P1', title: 'Public Problem' }],
            });

            const res = await request(app).get('/search/problems?q=prob');

            expect(res.status).toBe(200);
            expect(res.body).toEqual([{ id: 'P1', title: 'Public Problem' }]);
            const [sql, params] = (db.query as jest.Mock).mock.calls[0];
            expect(sql).toContain('is_visible = true AND contest_id IS NULL');
            expect(params).toEqual(['%prob%']);
        });

        it('searches the full catalog for staff (PROBLEM-001)', async () => {
            const staffApp = express();
            staffApp.use(express.json());
            staffApp.use(session({ secret: 'test-secret', resave: false, saveUninitialized: false }));
            staffApp.use((req: Request, _res: Response, next: NextFunction) => {
                req.user = { id: 1, username: 'user1', role: 'staff', hasAvatar: false };
                next();
            });
            staffApp.use('/', submissionRouter);
            staffApp.use(errorHandler);

            (db.query as jest.Mock).mockResolvedValueOnce({
                rows: [{ id: 'DRAFT1', title: 'Draft' }],
            });

            const res = await request(staffApp).get('/search/problems?q=dr');

            expect(res.status).toBe(200);
            const [sql] = (db.query as jest.Mock).mock.calls[0];
            expect(sql).not.toContain('is_visible = true');
            expect(res.body).toEqual([{ id: 'DRAFT1', title: 'Draft' }]);
        });

        it('hides contest-problem search from non-participants (PROBLEM-001)', async () => {
            // 1. contest exists (status running), 2. participant check -> no.
            (db.query as jest.Mock)
                .mockResolvedValueOnce({ rows: [{ status: 'running', is_visible: true }] })
                .mockResolvedValueOnce({ rows: [] });

            const res = await request(app).get('/search/problems?q=apl&contestId=1');

            expect(res.status).toBe(200);
            expect(res.body).toEqual([]);
            // Only the contest + participant lookups ran — no problem query.
            expect(db.query).toHaveBeenCalledTimes(2);
        });

        it('returns contest problems to a participant', async () => {
            (db.query as jest.Mock)
                .mockResolvedValueOnce({ rows: [{ status: 'running', is_visible: true }] }) // contest exists
                .mockResolvedValueOnce({ rows: [{ exists: 1 }] }) // participant
                .mockResolvedValueOnce({ rows: [{ id: 'aplusb', title: 'A Plus B' }] });

            const res = await request(app).get('/search/problems?q=apl&contestId=1');

            expect(res.status).toBe(200);
            expect(res.body).toEqual([{ id: 'aplusb', title: 'A Plus B' }]);
        });

        it('returns contest problems to staff without a participant row', async () => {
            const staffApp = express();
            staffApp.use(express.json());
            staffApp.use(session({ secret: 'test-secret', resave: false, saveUninitialized: false }));
            staffApp.use((req: Request, _res: Response, next: NextFunction) => {
                req.user = { id: 1, username: 'user1', role: 'admin', hasAvatar: false };
                next();
            });
            staffApp.use('/', submissionRouter);
            staffApp.use(errorHandler);

            (db.query as jest.Mock)
                .mockResolvedValueOnce({ rows: [{ status: 'finished', is_visible: true }] }) // contest exists
                .mockResolvedValueOnce({ rows: [{ id: 'aplusb', title: 'A Plus B' }] }); // snapshot search

            const res = await request(staffApp).get('/search/problems?q=apl&contestId=1');

            expect(res.status).toBe(200);
            expect(res.body).toEqual([{ id: 'aplusb', title: 'A Plus B' }]);
        });
    });

    describe('GET /submissions/:id', () => {
        it('should return 403 when user is not owner and not staff/admin', async () => {
            (db.query as jest.Mock).mockResolvedValueOnce({
                rows: [{ id: 10, user_id: 99, username: 'other-user' }]
            });

            const res = await request(app).get('/submissions/10');

            expect(res.status).toBe(403);
            expect(res.body.message).toBe('You are not authorized to view this submission.');
        });

        describe('compiler output visibility', () => {
            // The sanitised compiler message lives in results[0].output; it
            // must reach only the people allowed to see the code.
            const compilerMessage = "submission.cpp:2:12: error: 'uint64_t' was not declared in this scope; "
                + "this is probably fixable by adding '#include <cstdint>'";
            const compileErrorRow = (userId: number) => ({
                id: 10,
                user_id: userId,
                username: userId === 1 ? 'user1' : 'other-user',
                problem_id: 'P1',
                problem_name: 'Problem 1',
                code: 'int main(){uint64_t x;}',
                language: 'cpp',
                overall_status: 'Compilation Error',
                score: 0,
                results: [{ status: 'Compilation Error', output: compilerMessage }],
            });

            it('returns the compiler output to the submitter', async () => {
                (db.query as jest.Mock).mockResolvedValueOnce({ rows: [compileErrorRow(1)] });

                const res = await request(app).get('/submissions/10');

                expect(res.status).toBe(200);
                expect(res.body.results[0].output).toBe(compilerMessage);
            });

            it.each(['staff', 'admin'] as const)('returns the compiler output to %s', async (role) => {
                requestUser = { id: 5, username: role, role, hasAvatar: false };
                (db.query as jest.Mock).mockResolvedValueOnce({ rows: [compileErrorRow(99)] });

                const res = await request(app).get('/submissions/10');

                expect(res.status).toBe(200);
                expect(res.body.results[0].output).toBe(compilerMessage);
            });

            it('does not return the compiler output to another regular user', async () => {
                (db.query as jest.Mock).mockResolvedValueOnce({ rows: [compileErrorRow(99)] });

                const res = await request(app).get('/submissions/10');

                expect(res.status).toBe(403);
                expect(res.body).not.toHaveProperty('results');
                expect(res.body).not.toHaveProperty('code');
                expect(JSON.stringify(res.body)).not.toContain('uint64_t');
            });

            it('does not return a contest submission\'s compiler output to another participant', async () => {
                (db.query as jest.Mock).mockResolvedValueOnce({ rows: [{ ...compileErrorRow(99), contest_id: 3 }] });

                const res = await request(app).get('/submissions/10?contestId=3');

                expect(res.status).toBe(403);
                expect(JSON.stringify(res.body)).not.toContain('uint64_t');
                // The lookup was scoped to the contest: its contest_submissions
                // rows, or its moved submissions rows once finished, by id AND contest.
                const detailSql = String((db.query as jest.Mock).mock.calls[0][0]);
                expect(detailSql).toContain('FROM contest_submissions WHERE contest_id = $2');
                expect(detailSql).toContain('FROM submissions WHERE contest_id = $2');
                expect(detailSql).toContain('WHERE cs.id = $1 AND cs.contest_id = $2');
            });

            it.each([
                ['general feed', '/submissions', []],
                ['contest feed', '/submissions?contestId=3', [
                    { rows: [{ id: 3, status: 'running', is_visible: true }] },
                    { rows: [{ exists: 1 }] },
                ]],
            ])('keeps results out of the %s query', async (_label, url, setup) => {
                for (const response of setup) {
                    (db.query as jest.Mock).mockResolvedValueOnce(response);
                }
                (db.query as jest.Mock).mockResolvedValueOnce({ rows: [] });

                const res = await request(app).get(url);

                expect(res.status).toBe(200);
                const feedSql = (db.query as jest.Mock).mock.calls
                    .map(([sql]) => String(sql))
                    .find((sql) => /FROM (contest_)?submissions/.test(sql) && /overall_status/.test(sql));
                expect(feedSql).toBeDefined();
                // The only read of `results` is the per-case status list for
                // the testcase strip; no output, log or compiler text leaves.
                expect(feedSql).toContain("jsonb_agg(r->>'status')");
                const withoutStatusList = feedSql!.replace(/COALESCE\(\(SELECT jsonb_agg\(r->>'status'\)[\s\S]*?AS case_statuses/, '');
                // What the query returns: the select list (the contest feed's row
                // source reads `results` only for that status list).
                const selectList = withoutStatusList.slice(0, withoutStatusList.search(/\bFROM\b/));
                expect(selectList).not.toMatch(/\bresults\b/);
                expect(feedSql).not.toMatch(/\.\*/);
                expect(feedSql).not.toMatch(/\bcode\b/);
            });
        });

        it('should return 400 for a non-numeric id instead of a 500 cast error (SUB-003)', async () => {
            const res = await request(app).get('/submissions/abc');

            expect(res.status).toBe(400);
            expect(res.body.message).toBe('Validation failed');
            // Rejected before any query runs — no PG cast attempt.
            expect(db.query).not.toHaveBeenCalled();
        });

        it('should return 400 for a zero or negative id (SUB-003)', async () => {
            expect((await request(app).get('/submissions/0')).status).toBe(400);
            expect((await request(app).get('/submissions/-5')).status).toBe(400);
            expect(db.query).not.toHaveBeenCalled();
        });
    });

    describe('GET /submissions verdict filter', () => {
        it('rejects an unknown verdict with 400', async () => {
            expect((await request(app).get('/submissions?verdict=Great')).status).toBe(400);
            expect(db.query).not.toHaveBeenCalled();
        });

        it('passes a known verdict to the list query', async () => {
            (db.query as jest.Mock).mockResolvedValue({ rows: [] });
            const res = await request(app).get('/submissions?verdict=Time%20Limit%20Exceeded');
            expect(res.status).toBe(200);
            const [sql, params] = (db.query as jest.Mock).mock.calls.at(-1);
            expect(String(sql)).toContain('overall_status = $');
            expect(params).toContain('Time Limit Exceeded');
        });
    });

    describe('GET /scoreboard', () => {
        it('returns the XP ranking envelope with the viewer row', async () => {
            const row = { rank: 1, username: 'u1', has_avatar: false, xp: 120, solved: 3, total_xp: 120 };
            (db.query as jest.Mock).mockImplementation((sql: string) =>
                Promise.resolve({ rows: String(sql).includes('AS total FROM ranked') ? [{ total: 1 }] : [row] }));

            const res = await request(app).get('/scoreboard?window=week&page=1');

            expect(res.status).toBe(200);
            expect(res.body).toMatchObject({ total: 1, page: 1, pageSize: 50, window: 'week' });
            expect(res.body.rows[0]).toMatchObject({ rank: 1, username: 'u1', hasAvatar: false, xp: 120, solved: 3, level: 2, tier: 'Novice' });
            expect(res.body.viewer).toMatchObject({ username: 'u1' });
        });

        it('rejects window=month and page=0 with 400', async () => {
            expect((await request(app).get('/scoreboard?window=month')).status).toBe(400);
            expect((await request(app).get('/scoreboard?page=0')).status).toBe(400);
            expect(db.query).not.toHaveBeenCalled();
        });
    });
});
