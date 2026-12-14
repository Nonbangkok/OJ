import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { AuthoringSpool } from '../../authoring/spool';
import { HeaderSnapshot, JobSnapshot, jobSnapshotSchema } from '../../authoring/protocol';
import { compileJob } from '../../authoring/compiler';
import { headerPrepareSteps } from '../../utils/headerPreparePlan';
import { headerSnapshotOf, isStudentIncludable, validateDraftFileSets } from '../../services/authoringDraftFileService';

const meta = (filename: string, text: string) => ({ filename, sizeBytes: Buffer.byteLength(text),
  sha256: createHash('sha256').update(text).digest('hex') });
const FILES: Record<string, string> = { 'grader:main.cpp': '#include "student.h"\nint main(){}\n', 'grader:api.h': 'int f();\n',
  'starter:student.h': '#include "api.h"\nint f(){return 0;}\n', 'starter:api.h': 'int f();\n' };
const header: HeaderSnapshot = { submissionFilename: 'student.h',
  graderFiles: [meta('main.cpp', FILES['grader:main.cpp']), meta('api.h', FILES['grader:api.h'])],
  starterFiles: [meta('student.h', FILES['starter:student.h']), meta('api.h', FILES['starter:api.h'])] };
const job = (overrides: Partial<JobSnapshot> = {}): JobSnapshot => ({ version: 1, jobId: randomUUID(), draftId: randomUUID(), revision: 1,
  kind: 'compile_solution', source: 'int f(){return 1;}', header, deadline: new Date(Date.now() + 60_000).toISOString(), ...overrides });

describe('header job snapshot schema', () => {
  it('accepts the header part only on the reference build jobs', () => {
    expect(jobSnapshotSchema.safeParse(job()).success).toBe(true);
    expect(jobSnapshotSchema.safeParse(job({ kind: 'compile_generator' })).success).toBe(false);
    expect(jobSnapshotSchema.safeParse(job({ kind: 'run_generator', seed: '1' })).success).toBe(false);
  });

  it('rejects unsafe or ambiguous header file sets', () => {
    const bad: HeaderSnapshot[] = [
      { ...header, submissionFilename: 'student.cpp' },
      { ...header, graderFiles: [] },
      { ...header, graderFiles: [...header.graderFiles, meta('student.h', 'x')] },
      { ...header, graderFiles: [meta('../main.cpp', 'x')] },
      { ...header, graderFiles: [meta('main.cpp', 'x'), meta('main.cpp', 'y')] },
      { ...header, starterFiles: [{ ...meta('big.h', ''), sizeBytes: 1024 * 1024 + 1 }] },
    ];
    for (const value of bad) expect(jobSnapshotSchema.safeParse(job({ header: value })).success).toBe(false);
  });
});

describe('header file delivery', () => {
  let root: string;
  let spool: AuthoringSpool;
  beforeEach(async () => { root = await mkdtemp(path.join(os.tmpdir(), 'oj-header-spool-')); spool = new AuthoringSpool(path.join(root, 'spool')); await spool.initialize(); });
  afterEach(async () => { await rm(root, { recursive: true, force: true }); });
  const reader = (overrides: Record<string, string> = {}) => async (name: string) => Buffer.from({ ...FILES, ...overrides }[name] ?? '');

  it('delivers checked grader and starter bytes beside the snapshot and reads them back', async () => {
    const j = job();
    await spool.deliver(j, undefined, reader());
    expect((await spool.claim())?.header).toEqual(header);
    const files = await spool.readHeaderFiles(j.jobId, header);
    expect(files.grader.map(f => [f.filename, f.content.toString()])).toEqual([['main.cpp', FILES['grader:main.cpp']], ['api.h', FILES['grader:api.h']]]);
    expect(files.starter.map(f => f.filename)).toEqual(['student.h', 'api.h']);
  });

  it('refuses a corrupt capture and files changed after delivery', async () => {
    const corrupt = job();
    await expect(spool.deliver(corrupt, undefined, reader({ 'grader:api.h': 'int g();\n' }))).rejects.toThrow('checksum');
    expect(await spool.claim()).toBeNull();
    await expect(spool.deliver(job(), undefined, undefined)).rejects.toThrow('Header file reader');
    const j = job();
    await spool.deliver(j, undefined, reader()); await spool.claim();
    await writeFile(path.join(root, 'spool', 'active', j.jobId, 'header', 'grader', 'api.h'), 'tampered');
    await expect(spool.readHeaderFiles(j.jobId, header)).rejects.toThrow('Missing or invalid header file');
  });

  it('reports an unreadable header set as invalid inputs before anything compiles', async () => {
    const j = job();
    await spool.deliver(j, undefined, reader()); await spool.claim();
    await rm(path.join(root, 'spool', 'active', j.jobId, 'header'), { recursive: true });
    const result = await compileJob(j, root, { spool });
    expect(result).toEqual(expect.objectContaining({ status: 'failed', errorCode: 'invalid_job_inputs' }));
    await expect(compileJob(job(), root)).rejects.toThrow('spooled grader and starter files');
  });

  it('rejects a reference that breaks the judge source rules before compiling', async () => {
    const cases: Array<[string, RegExp]> = [
      ['#include "secret.h"\nint f(){return 1;}', /secret\.h/],
      ['#define main foo\nint f(){return 1;}', /main/],
      ['asm(".incbin \\"main.cpp\\"");\nint f(){return 1;}', /Compilation rejected/],
      ['#include "/etc/passwd"\n', /non-permitted path/],
    ];
    for (const [source, message] of cases) {
      const j = job({ source });
      await spool.deliver(j, undefined, reader()); await spool.claim();
      const result = await compileJob(j, root, { spool });
      expect(result.errorCode).toBe('header_source_rejected');
      expect(result.log).toMatch(/^\[reference student\.h\] /);
      expect(result.log).toMatch(message);
    }
  });

  it('holds the starter copy of the submission file to the same rules when asked (Verify All)', async () => {
    // A starter that redefines a grader identifier: students would start from a rejected file.
    const starterHeader = { ...header, starterFiles: [meta('student.h', '#define f g\n'), meta('api.h', FILES['starter:api.h'])] };
    const k = job({ header: starterHeader });
    await spool.deliver(k, undefined, reader({ 'starter:student.h': '#define f g\n' })); await spool.claim();
    const result = await compileJob(k, root, { spool, checkStarter: true });
    expect(result.errorCode).toBe('header_source_rejected');
    expect(result.log).toMatch(/^\[starter student\.h\] /);
  });
});

describe('shared header prepare plan', () => {
  it('compiles every grader source with -S, removes every source, links the assembly, then removes it', () => {
    const steps = headerPrepareSteps(['main.cpp', 'api.h', 'helper.cc'], 'student.h', 'program');
    expect(steps.map(s => s.kind === 'remove' ? ['remove', ...s.files] : [s.stage, ...s.command.args.filter(a => !a.startsWith('-f') && !a.startsWith('-std'))]))
      .toEqual([
        ['compile', '-S', 'helper.cc', 'main.cpp'],
        ['remove', 'main.cpp', 'api.h', 'helper.cc', 'student.h'],
        ['link', '-s', 'helper.s', 'main.s', '-o', 'program'],
        ['remove', 'helper.s', 'main.s'],
      ]);
    expect(() => headerPrepareSteps(['api.h'], 'student.h', 'program')).toThrow('no grader source');
    expect(() => headerPrepareSteps(['a.cpp', 'a.cc'], 'student.h', 'program')).toThrow('share an assembly');
  });
});

describe('draft file set rules', () => {
  const file = (filename: string, text = '//') => ({ filename, content: Buffer.from(text) });
  it('require a complete, judge-buildable set before any header job', () => {
    expect(validateDraftFileSets({ grader: [file('api.h')], starter: [] }, 'student.h')).toMatch(/at least one C\+\+ source/);
    expect(validateDraftFileSets({ grader: [file('main.cpp'), file('student.h')], starter: [] }, 'student.h')).toMatch(/student\.h/);
    expect(validateDraftFileSets({ grader: [file('main.cpp')], starter: [file('x.CXX')] }, 'student.h')).toMatch(/casing/);
    expect(validateDraftFileSets({ grader: [file('main.cpp')], starter: [] }, null)).toMatch(/submission file name/);
    expect(validateDraftFileSets({ grader: [file('main.cpp')], starter: [file('student.h')] }, 'student.h')).toBeNull();
    const snapshot = headerSnapshotOf({ grader: [file('main.cpp', 'int main(){}')], starter: [] }, 'student.h');
    expect(snapshot).toEqual({ kind: 'ready', header: { submissionFilename: 'student.h', starterFiles: [],
      graderFiles: [{ filename: 'main.cpp', sizeBytes: 12, sha256: createHash('sha256').update('int main(){}').digest('hex') }] } });
  });

  it('mark only starter headers other than the submission file as student-includable', () => {
    expect(isStudentIncludable('starter', 'api.h', 'student.h')).toBe(true);
    expect(isStudentIncludable('starter', 'api.hpp', 'student.h')).toBe(true);
    expect(isStudentIncludable('starter', 'student.h', 'student.h')).toBe(false);
    expect(isStudentIncludable('starter', 'main.cpp', 'student.h')).toBe(false);
    expect(isStudentIncludable('grader', 'api.h', 'student.h')).toBe(false);
  });
});
