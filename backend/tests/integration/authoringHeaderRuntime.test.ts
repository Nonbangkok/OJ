import { chmod, mkdtemp, readdir, rm } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { compileJob } from '../../authoring/compiler';
import { generateOutputs } from '../../authoring/outputs';
import { AuthoringSpool } from '../../authoring/spool';
import { HeaderSnapshot, JobSnapshot, Verification } from '../../authoring/protocol';
import * as compileGuard from '../../utils/compileGuard';

const GRADER_MAIN = `// GRADER_COMMENT_SENTINEL
#include <iostream>
#include "api.h"
int main() { long long n; if (!(std::cin >> n)) return 0; std::cout << twice(n) << "\\n"; }
`;
const API_H = '#pragma once\n#include "student.h"\n';
const STARTER = '#pragma once\nlong long twice(long long x) { return 0; }\n';
const REFERENCE = '#pragma once\nlong long twice(long long x) { return 2 * x; }\n';
const WRONG = '#pragma once\nlong long twice(long long x) { return x + 2; }\n';

const describeRunner = process.platform === 'linux' && process.getuid?.() === 0 ? describe : describe.skip;
/**
 * The runner's header build (issue #55): the reference header is compiled
 * with the grader set by the judge's two-step prepare plan and run in the
 * same empty jail as every reference solution.
 */
describeRunner('header reference builds in the authoring runner', () => {
  let root: string;
  let spool: AuthoringSpool;
  beforeEach(async () => {
    root = await mkdtemp(path.join(os.tmpdir(), 'oj-header-runtime-'));
    await chmod(root, 0o755);
    spool = new AuthoringSpool(path.join(root, 'spool'));
    await spool.initialize();
  });
  afterEach(async () => { jest.restoreAllMocks(); await rm(root, { recursive: true, force: true }); });

  const files: Record<string, string> = { 'grader:main.cpp': GRADER_MAIN, 'grader:api.h': API_H, 'starter:student.h': STARTER };
  const meta = (filename: string, text: string) => ({ filename, sizeBytes: Buffer.byteLength(text), sha256: createHash('sha256').update(text).digest('hex') });
  const header: HeaderSnapshot = { submissionFilename: 'student.h',
    graderFiles: [meta('main.cpp', GRADER_MAIN), meta('api.h', API_H)], starterFiles: [meta('student.h', STARTER)] };
  const inputs = ['21\n', '-4\n'];
  const cases = inputs.map((text, index) => ({ ...meta(`${index + 1}.in`, text), caseId: randomUUID(), caseNumber: index + 1 }));
  async function deliver(kind: JobSnapshot['kind'], source: string, expected?: string[]): Promise<JobSnapshot> {
    const job: JobSnapshot = { version: 1, jobId: randomUUID(), draftId: randomUUID(), revision: 1, kind, source, header,
      deadline: new Date(Date.now() + 120_000).toISOString(),
      ...(kind === 'compile_solution' ? {} : { cases, limits: { timeLimitMs: 2000, memoryLimitMb: 128 } }),
      ...(expected ? { expectedOutputs: cases.map((c, i) => ({ ...c, ...meta(c.filename, expected[i]) })),
        pdf: { document: { templateVersion: 'red-gate-v1' as const, title: 't', taskCode: 't', akaName: 'a', realName: 'a',
          language: 'x', countryCode: 'THA', statementHtml: '<p>t</p>' }, assets: [],
        avatar: { ...meta('avatar.png', 'png'), mimeType: 'image/png' as const } } } : {}) };
    await spool.deliver(job, async index => inputs[index], async name => Buffer.from(name === 'avatar' ? 'png'
      : name.startsWith('output:') ? expected![cases.findIndex(c => name === `output:${c.caseId}`)] : files[name]));
    return (await spool.claim())!;
  }
  const verification = (): Verification => ({ checks: { pdf: 'passed', solution: 'pending', generator: 'skipped', execution: 'pending' },
    cases: [], caseCount: cases.length, totalTestcaseBytes: 0, memoryLimitMb: 128, peakMemoryBytes: null, warnings: ['n/a'] });

  it('compiles the reference with the grader and leaves no workspace behind', async () => {
    const result = await compileJob(await deliver('compile_solution', REFERENCE), root, { spool });
    expect(result).toEqual(expect.objectContaining({ status: 'succeeded', errorCode: null, exitCode: 0 }));
    expect((await readdir(root)).filter(name => name.startsWith('compile-'))).toEqual([]);
  });

  it('reports compile errors with the real file names, not the grader source text', async () => {
    const result = await compileJob(await deliver('compile_solution', '#pragma once\nlong long twice(long long x) { return missing_name; }\n'), root, { spool });
    expect(result.errorCode).toBe('compile_error');
    expect(result.log).toContain('student.h');
    expect(result.log).toContain('missing_name');
    expect(result.log).not.toContain('GRADER_COMMENT_SENTINEL');
  });

  it('generates outputs by running the grader with the reference, exactly as the judge would', async () => {
    const result = await generateOutputs(await deliver('generate_outputs', REFERENCE), root, spool);
    expect(result.status).toBe('succeeded');
    expect(await spool.readOutput(result.jobId, 0, result.outputs![0])).toBe('42\n');
    expect(await spool.readOutput(result.jobId, 1, result.outputs![1])).toBe('-8\n');
  });

  it('accepts a correct reference and rejects a wrong one on Verify All', async () => {
    const ok = await generateOutputs(await deliver('verify_all', REFERENCE, ['42\n', '-8\n']), root, spool, { verification: verification() });
    expect(ok.status).toBe('succeeded');
    const wrong = await generateOutputs(await deliver('verify_all', WRONG, ['42\n', '-8\n']), root, spool, { verification: verification() });
    expect(wrong.errorCode).toBe('wrong_answer');
    expect(wrong.failedCase?.caseNumber).toBe(1);
  });

  it('treats signed overflow as a runtime error, like the judge flags do', async () => {
    const overflow = '#pragma once\nlong long twice(long long x) { int y = 2147483647; y += (int)x; return y; }\n';
    const result = await generateOutputs(await deliver('generate_outputs', overflow), root, spool);
    expect(result.errorCode).toBe('solution_runtime_error');
  });

  it('runs the reference with every source already removed', async () => {
    const probe = `#pragma once
#include <fstream>
long long twice(long long x) {
  for (const char* name : {"main.cpp", "api.h", "student.h", "main.s", "/main.cpp"})
    if (std::ifstream(name).good()) return -1;
  return 2 * x;
}
`;
    const result = await generateOutputs(await deliver('generate_outputs', probe), root, spool);
    expect(result.status).toBe('succeeded');
    expect(await spool.readOutput(result.jobId, 0, result.outputs![0])).toBe('42\n');
  });

  it('leaves the assembler nothing to embed even past the source rules', async () => {
    // Defence in depth, as in the judge: with the lexical rules switched off,
    // the grader is already gone when the assembler would read it.
    jest.spyOn(compileGuard, 'findHeaderSourceRejection').mockReturnValue(null);
    jest.spyOn(compileGuard, 'findIncludeRejection').mockReturnValue(null);
    const incbin = `#pragma once
__attribute__((used, section(".rodata.x\\n.global leak\\nleak:\\n.inc" "bin \\"main.cpp\\"\\n.byte 0\\n#"))) static const char d = 0;
long long twice(long long x) { return 2 * x; }
`;
    const result = await compileJob(await deliver('compile_solution', incbin), root, { spool });
    expect(result.errorCode).toBe('compile_error');
    expect(result.log).not.toContain('GRADER_COMMENT_SENTINEL');
  });
});
