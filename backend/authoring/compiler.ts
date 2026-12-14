import { chmod, lstat, mkdtemp, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { findForbiddenInclude, findHeaderSourceRejection, findIncludeRejection } from '../utils/compileGuard';
import { headerPrepareSteps } from '../utils/headerPreparePlan';
import { AUTHORING_RUNNER, failedResult, HeaderSnapshot, JobResult, JobSnapshot, jobSnapshotSchema } from './protocol';
import { runBoundedProcess } from './process';
import type { AuthoringSpool, HeaderFileSet } from './spool';
import { TestcaseError } from './testcases';

type CompileOptions = {
  timeoutMs?: number; signal?: AbortSignal; onCompiled?: (cwd: string) => Promise<JobResult>;
  /** Reads a header job's grader/starter files; required when the snapshot has `header`. */
  spool?: AuthoringSpool;
  /** Also hold the starter's copy of the submission file to the judge's source rules (Verify All). */
  checkStarter?: boolean;
};

/**
 * The judge's own pre-compile rules for a header submission, applied to the
 * reference header (and, on Verify All, to the starter copy students begin
 * from): the include guard, then the header rules against this grader set.
 */
function headerSourceRejection(source: string, header: HeaderSnapshot, files: HeaderFileSet, checkStarter: boolean): string | null {
  const context = { submissionFilename: header.submissionFilename, graderFiles: files.grader,
    starterFilenames: files.starter.map(file => file.filename) };
  const check = (code: string) => findIncludeRejection(code, header.submissionFilename)
    ?? findHeaderSourceRejection(code, context);
  const reference = check(source);
  if (reference) return `[reference ${header.submissionFilename}] ${reference}`;
  const starter = checkStarter ? files.starter.find(file => file.filename === header.submissionFilename) : undefined;
  const starterRejection = starter ? check(starter.content.toString('utf8')) : null;
  return starterRejection ? `[starter ${header.submissionFilename}] ${starterRejection}` : null;
}

/** Removes workspace files as the supervisor and proves they are gone before the next build step. */
async function removeWorkspaceFiles(cwd: string, files: readonly string[]): Promise<void> {
  for (const file of files) {
    const target = path.join(cwd, file);
    await rm(target, { force: true });
    try { await lstat(target); } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue;
      throw error;
    }
    throw new Error('A build input survived its removal');
  }
}

/**
 * Compiles one immutable C++20 source as nobody, then optionally enters its runtime.
 * A header job builds the reference header with the grader set through the
 * judge's two-step prepare plan (`g++ -S`, remove every source, assemble +
 * link, remove the assembly), linked static so it runs in the empty jail.
 */
export async function compileJob(input: JobSnapshot, workRoot: string, options: CompileOptions = {}): Promise<JobResult> {
  const job = jobSnapshotSchema.parse(input);
  if (Date.parse(job.deadline) <= Date.now()) return failedResult(job, 'job_expired');
  let headerFiles: HeaderFileSet | undefined;
  if (job.header) {
    if (!options.spool) throw new Error('A header job needs its spooled grader and starter files');
    try { headerFiles = await options.spool.readHeaderFiles(job.jobId, job.header); }
    catch (error) { if (error instanceof TestcaseError) return failedResult(job, 'invalid_job_inputs'); throw error; }
    const rejection = headerSourceRejection(job.source, job.header, headerFiles, options.checkStarter ?? false);
    if (rejection) return { ...failedResult(job, 'header_source_rejected'), log: rejection.slice(0, 4096) };
  } else if (findForbiddenInclude(job.source)) return failedResult(job, 'forbidden_include');
  if (process.platform !== 'linux' || process.getuid?.() !== 0) throw new Error('Compiler requires the isolated Linux runner');
  const cwd = await mkdtemp(path.join(workRoot, 'compile-'));
  try {
    await chmod(cwd, 0o777);
    const timeoutMs = Math.max(1, Math.min(options.timeoutMs ?? AUTHORING_RUNNER.COMPILE_TIMEOUT_MS,
      AUTHORING_RUNNER.COMPILE_TIMEOUT_MS, Date.parse(job.deadline) - Date.now()));
    const compileDeadline = Date.now() + timeoutMs;
    const runCompiler = (args: readonly string[]) => {
      // Every compiler step of one job shares the single compile budget.
      const remaining = Math.max(1, compileDeadline - Date.now());
      return runBoundedProcess('/usr/bin/prlimit', [
        `--as=${AUTHORING_RUNNER.MEMORY_BYTES}`, `--cpu=${Math.ceil(remaining / 1000) + 1}`,
        `--nproc=${AUTHORING_RUNNER.MAX_PROCESSES}`, `--fsize=${AUTHORING_RUNNER.MAX_BINARY_BYTES}`, '--core=0',
        '--', '/usr/bin/g++', ...args,
      ], { cwd, timeoutMs: remaining, uid: 65534, gid: 65534, maxLogBytes: AUTHORING_RUNNER.MAX_DIAGNOSTIC_BYTES, signal: options.signal });
    };
    let execution: Awaited<ReturnType<typeof runBoundedProcess>> | undefined;
    if (job.header && headerFiles) {
      // Byte-exact grader files, then the reference as the submission file, as the judge writes them.
      for (const file of headerFiles.grader) await writeFile(path.join(cwd, file.filename), file.content, { mode: 0o644, flag: 'wx' });
      await writeFile(path.join(cwd, job.header.submissionFilename), job.source, { mode: 0o644, flag: 'wx' });
      const logs: string[] = [];
      let durationMs = 0;
      for (const step of headerPrepareSteps(headerFiles.grader.map(file => file.filename), job.header.submissionFilename, 'program')) {
        if (step.kind === 'remove') { await removeWorkspaceFiles(cwd, step.files); continue; }
        // The judge runs the binary in its workspace; the runner runs it in an empty chroot jail.
        execution = await runCompiler(step.stage === 'link' ? [...step.command.args, '-static'] : step.command.args);
        logs.push(execution.log); durationMs += execution.durationMs;
        execution = { ...execution, log: logs.join(''), durationMs };
        if (execution.reason !== 'exited' || execution.exitCode !== 0) break;
      }
    } else {
      const filename = job.kind === 'compile_solution' || job.kind === 'generate_outputs' ? 'solution.cpp' : 'generator.cpp';
      await writeFile(path.join(cwd, filename), job.source, { mode: 0o644 });
      execution = await runCompiler(['-std=c++20', '-O2', '-pipe', '-fdiagnostics-color=never', '-fmax-errors=30',
        ...(job.kind === 'run_generator' || job.kind === 'generate_outputs' ? ['-static'] : []),
        filename, '-o', 'program']);
    }
    if (!execution) throw new Error('The build ran no compiler step');
    const result = failedResult(job, 'compile_error');
    if (execution.reason === 'timeout') { result.status = 'timed_out'; result.errorCode = 'compile_timeout'; }
    else if (execution.reason === 'output_limit') result.errorCode = 'diagnostic_limit';
    else if (execution.reason === 'aborted') result.errorCode = 'runner_interrupted';
    else if (execution.reason === 'spawn_error') result.errorCode = 'runner_error';
    else if (execution.exitCode === 0) { result.status = 'succeeded'; result.errorCode = null; }
    const neutralLog = execution.log.replaceAll(cwd, '[workspace]').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '');
    // A partial multibyte character can expand into U+FFFD: leave three bytes of headroom.
    result.log = Buffer.from(neutralLog).subarray(0, AUTHORING_RUNNER.MAX_LOG_BYTES - 3).toString('utf8');
    result.durationMs = Math.min(AUTHORING_RUNNER.JOB_TIMEOUT_MS, execution.durationMs);
    result.exitCode = execution.exitCode;
    if (result.status === 'succeeded' && options.onCompiled) {
      const run = await options.onCompiled(cwd);
      run.log = Buffer.from(result.log + run.log).subarray(0, AUTHORING_RUNNER.MAX_LOG_BYTES - 3).toString('utf8');
      run.durationMs += result.durationMs;
      return run;
    }
    return result;
  } finally { await rm(cwd, { recursive: true, force: true }); }
}
