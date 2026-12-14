/**
 * Header problems in Problem Authoring (issue #55).
 *
 * - `problem_drafts` gets the same `problem_type` / `submission_filename`
 *   pair as `problems` (0024), with the same CHECKs: a header draft names the
 *   header students submit, a standard draft names none.
 * - `problem_draft_files` holds a header draft's grader and starter file sets
 *   (the draft-side twin of `problem_files`), byte-exact like the published
 *   rows they are copied into.
 * - `authoring_published_problems` records the type, the submission filename
 *   and a digest of the published file set, so a republish can match the
 *   header problem it published before the way standard provenance matches
 *   title/author/limits, and refuse to overwrite edits made outside
 *   authoring. Existing provenance rows are standard publications.
 */
export const authoringHeaderDraftsSql = `
ALTER TABLE problem_drafts
  ADD COLUMN IF NOT EXISTS problem_type TEXT NOT NULL DEFAULT 'standard';
ALTER TABLE problem_drafts
  ADD COLUMN IF NOT EXISTS submission_filename TEXT;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'problem_drafts_problem_type_check'
                 AND conrelid = 'problem_drafts'::regclass) THEN
    ALTER TABLE problem_drafts
      ADD CONSTRAINT problem_drafts_problem_type_check CHECK (problem_type IN ('standard', 'header'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'problem_drafts_header_filename_check'
                 AND conrelid = 'problem_drafts'::regclass) THEN
    ALTER TABLE problem_drafts
      ADD CONSTRAINT problem_drafts_header_filename_check
      CHECK ((problem_type = 'header') = (submission_filename IS NOT NULL));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS problem_draft_files (
  draft_id UUID NOT NULL REFERENCES problem_drafts(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('grader', 'starter')),
  filename TEXT NOT NULL,
  content BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (draft_id, role, filename)
);

ALTER TABLE authoring_published_problems
  ADD COLUMN IF NOT EXISTS problem_type TEXT NOT NULL DEFAULT 'standard';
ALTER TABLE authoring_published_problems
  ADD COLUMN IF NOT EXISTS submission_filename TEXT;
ALTER TABLE authoring_published_problems
  ADD COLUMN IF NOT EXISTS files_sha256 TEXT;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'authoring_published_problems_type_check'
                 AND conrelid = 'authoring_published_problems'::regclass) THEN
    ALTER TABLE authoring_published_problems
      ADD CONSTRAINT authoring_published_problems_type_check
      CHECK (problem_type IN ('standard', 'header')
        AND (problem_type = 'header') = (submission_filename IS NOT NULL)
        AND (problem_type = 'header') = (files_sha256 IS NOT NULL));
  END IF;
END $$;
`;
