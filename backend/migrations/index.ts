import { coreSchemaSql } from './0001CoreSchema';
import { problemAuthoringFoundationSql } from './0002ProblemAuthoringFoundation';
import { headerProblemsSql } from './0024HeaderProblems';
import { submissionsUserProblemIndexStatements } from './0025SubmissionsUserProblemIndex';
import { contestProblemPositionSql } from './0026ContestProblemPosition';
import { userLastLoginSql } from './0027UserLastLogin';
import { authoringJobsDraftTypeIndexSql } from './0028AuthoringJobsDraftTypeIndex';
import { submissionsContestIdStatements } from './0029SubmissionsContestId';
import { lessonsSchemaSql } from './0030LessonsSchema';
import { authoringHeaderDraftsSql } from './0031AuthoringHeaderDrafts';
import { Migration } from './migrationRunner';
import { authoringJobDeliverySql } from './0003AuthoringJobDelivery';
import { authoringJobInputsSql } from './0004AuthoringJobInputs';
import { authoringJobFilesSql } from './0005AuthoringJobFiles';
import { authoringPublishedProblemProvenanceSql } from './0006AuthoringPublishedProblemProvenance';
import { problemCategorySql } from './0007ProblemCategory';
import { userProfileSql } from './0008UserProfile';
import { profileSyncSql } from './0009ProfileSync';
import { submissionIndexesSql } from './0010SubmissionIndexes';
import { authoringDraftCategorySql } from './0011AuthoringDraftCategory';
import { problemCategoriesSql } from './0012ProblemCategories';
import { problemCollectionsSql } from './0014ProblemCollections';
import { dropCollectionDescriptionSql } from './0015DropCollectionDescription';
import { userProblemRewardsSql } from './0016UserProblemRewards';
import { siteAccessModeSql } from './0017SiteAccessMode';
import { integrityFixesSql } from './0018IntegrityFixes';
import { passwordChangeEnabledSql } from './0019PasswordChangeEnabled';
import { contestVisibilitySql } from './0020ContestVisibility';
import { collectionDescriptionSql } from './0021CollectionDescription';
import { dropCollectionDescriptionAgainSql } from './0022DropCollectionDescriptionAgain';
import { userSubmissionLockSql } from './0023UserSubmissionLock';
import { problemDifficultySql } from './0013ProblemDifficulty';

export const coreMigrations: readonly Migration[] = Object.freeze([
  {
    version: '0001_core_schema',
    sql: coreSchemaSql,
  },
]);

export const migrations: readonly Migration[] = Object.freeze([
  ...coreMigrations,
  {
    version: '0002_problem_authoring_foundation',
    sql: problemAuthoringFoundationSql,
  },
  { version: '0003_authoring_job_delivery', sql: authoringJobDeliverySql },
  { version: '0004_authoring_job_inputs', sql: authoringJobInputsSql },
  { version: '0005_authoring_job_files', sql: authoringJobFilesSql },
  { version: '0006_authoring_published_problem_provenance', sql: authoringPublishedProblemProvenanceSql },
  { version: '0007_problem_category', sql: problemCategorySql },
  { version: '0008_user_profile', sql: userProfileSql },
  { version: '0009_profile_sync', sql: profileSyncSql },
  { version: '0010_submission_indexes', sql: submissionIndexesSql },
  { version: '0011_authoring_draft_category', sql: authoringDraftCategorySql },
  { version: '0012_problem_categories', sql: problemCategoriesSql },
  { version: '0013_problem_difficulty', sql: problemDifficultySql },
  { version: '0014_problem_collections', sql: problemCollectionsSql },
  { version: '0015_drop_collection_description', sql: dropCollectionDescriptionSql },
  { version: '0016_user_problem_rewards', sql: userProblemRewardsSql },
  { version: '0017_site_access_mode', sql: siteAccessModeSql },
  { version: '0018_integrity_fixes', sql: integrityFixesSql },
  { version: '0019_password_change_enabled', sql: passwordChangeEnabledSql },
  { version: '0020_contest_visibility', sql: contestVisibilitySql },
  { version: '0021_collection_description', sql: collectionDescriptionSql },
  { version: '0022_drop_collection_description_again', sql: dropCollectionDescriptionAgainSql },
  { version: '0023_user_submission_lock', sql: userSubmissionLockSql },
  { version: '0024_header_problems', sql: headerProblemsSql },
  { version: '0025_submissions_user_problem_index', concurrentStatements: submissionsUserProblemIndexStatements },
  { version: '0026_contest_problem_position', sql: contestProblemPositionSql },
  { version: '0027_user_last_login', sql: userLastLoginSql },
  { version: '0028_authoring_jobs_draft_type_index', sql: authoringJobsDraftTypeIndexSql },
  { version: '0029_submissions_contest_id', concurrentStatements: submissionsContestIdStatements },
  { version: '0030_lessons_schema', sql: lessonsSchemaSql },
  { version: '0031_authoring_header_drafts', sql: authoringHeaderDraftsSql },
]);
