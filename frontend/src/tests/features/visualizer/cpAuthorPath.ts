import fs from 'fs';
import path from 'path';

/**
 * Where the CP-Author checkout is, shared by every visualizer suite that reads lessons or header-problems.
 * Override with CP_AUTHOR_DIR (the checkout root); CP_AUTHOR_LESSONS (the lessons folder) keeps working. The default is
 * the sibling checkout, `<repo>/../CP-Author`.
 *
 * Locally a suite skips when the checkout is absent. When CI is set it FAILS instead, so the "shown code is the lesson's
 * code" guard can never turn into silent skips.
 */
export const CP_AUTHOR_ROOT = process.env.CP_AUTHOR_DIR ?? path.resolve(process.cwd(), '..', '..', 'CP-Author');
export const CP_AUTHOR_LESSONS = process.env.CP_AUTHOR_LESSONS ?? path.join(CP_AUTHOR_ROOT, 'lessons');
export const CP_AUTHOR_HEADER_PROBLEMS = path.join(CP_AUTHOR_ROOT, 'header-problems');

/** `describe` when `present`; otherwise `describe.skip` locally, and a thrown error (a failed suite) under CI. */
export function describeWithCpAuthor(present: boolean, what: string): jest.Describe {
  if (present) return describe;
  if (process.env.CI) {
    throw new Error(
      `CI is set but ${what} is missing (CP-Author root: ${CP_AUTHOR_ROOT}). Check out Nonbangkok/CP-Author next to the repo or set CP_AUTHOR_DIR.`,
    );
  }
  return describe.skip;
}

