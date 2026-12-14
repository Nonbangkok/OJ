import express, { Request, Response, Router } from 'express';
import type { ProblemFileRole } from '../constants';
import { requireAuth, requireStaffOrAdmin } from '../middleware/auth';
import { AppError, asyncHandler } from '../middleware/errorHandler';
import { parseDraftHeaderFilesUpload, parseDraftHeaderFilesZipUpload } from '../middleware/upload';
import { validateRequest } from '../middleware/validation';
import {
  draftFileDeleteQuerySchema,
  draftFileParamsSchema,
  draftFileRoleParamsSchema,
  draftFileUploadBodySchema,
  problemDraftIdParamSchema,
} from '../schemas/requestSchemas';
import { getProblemDraft } from '../services/authoringDraftQueryService';
import {
  DeleteDraftFileResult,
  DraftFileMetadata,
  deleteDraftFile,
  getDraftFile,
  getDraftFileSets,
  isStudentIncludable,
  listDraftFiles,
  saveDraftFiles,
} from '../services/authoringDraftFileService';
import { sendStarterZip } from '../services/problemFilesService';
import { readFlatZip, validateProblemFilename } from '../utils/headerProblemFiles';
import { getErrorMessage } from '../utils/errorMessage';

/**
 * Grader and starter files of an authoring header draft (issue #55). Staff
 * and admin only, like every authoring route; uploads are parsed (and held in
 * RAM under the header-file caps) only after authorization and the params
 * check. Every change advances the draft revision, so a verified revision
 * always describes the files it was verified with.
 */
const router: Router = express.Router();
const base = '/admin/authoring/drafts/:id';
const guard = [requireAuth, requireStaffOrAdmin];

const toFileResponse = (file: DraftFileMetadata, submissionFilename: string | null) => ({
  ...file,
  studentIncludable: isStudentIncludable(file.role, file.filename, submissionFilename),
});

const DRAFT_FILE_ERRORS = {
  not_found: [404, 'draft_not_found', 'Problem draft not found'],
  published: [409, 'draft_published', 'Published problem drafts are read-only'],
  revision_conflict: [409, 'revision_conflict', 'Problem draft revision conflict'],
  not_header: [409, 'not_header_draft', 'Only header problem drafts have grader and starter files'],
  file_not_found: [404, 'file_not_found', 'File not found'],
} as const;

function sendFileResult(res: Response, result: DeleteDraftFileResult, successStatus = 200): void {
  if (result.kind === 'saved') {
    res.status(successStatus).json({
      draftRevision: result.draft.revision,
      files: result.files.map(file => toFileResponse(file, result.draft.submission_filename)),
    });
    return;
  }
  if (result.kind === 'invalid_files') {
    res.status(400).json({ code: 'invalid_header_files', message: result.message });
    return;
  }
  const [status, code, message] = DRAFT_FILE_ERRORS[result.kind];
  res.status(status).json({ code, message, ...('draft' in result ? { currentRevision: result.draft.revision } : {}) });
}

router.get(`${base}/files`, ...guard,
  validateRequest({ params: problemDraftIdParamSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const draft = await getProblemDraft(String(req.params.id));
    if (!draft) throw new AppError('Problem draft not found', 404);
    const files = await listDraftFiles(draft.id);
    res.json({
      problemType: draft.problem_type,
      submissionFilename: draft.submission_filename,
      revision: draft.revision,
      files: files.map(file => toFileResponse(file, draft.submission_filename)),
    });
  }));

/** The starter ZIP exactly as students will download it once the problem is published. */
router.get(`${base}/starter`, ...guard,
  validateRequest({ params: problemDraftIdParamSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const draft = await getProblemDraft(String(req.params.id));
    if (!draft || draft.problem_type !== 'header') throw new AppError('Starter files not found.', 404);
    const { starter } = await getDraftFileSets(draft.id);
    if (starter.length === 0) throw new AppError('Starter files not found.', 404);
    await sendStarterZip(res, draft.problem_id, starter);
  }));

router.get(`${base}/files/:role/:filename`, ...guard,
  validateRequest({ params: draftFileParamsSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const content = await getDraftFile(String(req.params.id), req.params.role as ProblemFileRole, String(req.params.filename));
    if (!content) throw new AppError('File not found.', 404);
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(content);
  }));

/** Adds loose files to a role, replacing any file of the same name. */
router.post(`${base}/files/:role`, ...guard,
  validateRequest({ params: draftFileRoleParamsSchema }),
  parseDraftHeaderFilesUpload,
  validateRequest({ body: draftFileUploadBodySchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const uploaded = (req.files as Express.Multer.File[] | undefined) ?? [];
    if (uploaded.length === 0) throw new AppError('No files uploaded.', 400);
    const files = uploaded.map(file => ({ filename: file.originalname, content: file.buffer }));
    for (const file of files) {
      const nameError = validateProblemFilename(file.filename);
      if (nameError) throw new AppError(nameError, 400);
    }
    const result = await saveDraftFiles(String(req.params.id), req.body.expectedRevision,
      req.params.role as ProblemFileRole, files, 'merge');
    sendFileResult(res, result);
  }));

/** Replaces a whole role from one flat ZIP (the admin header-file route's format and cap). */
router.put(`${base}/files/:role`, ...guard,
  validateRequest({ params: draftFileRoleParamsSchema }),
  parseDraftHeaderFilesZipUpload,
  validateRequest({ body: draftFileUploadBodySchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.file) throw new AppError('No ZIP file uploaded.', 400);
    let files;
    try {
      files = await readFlatZip(req.file.buffer);
    } catch (error) {
      throw new AppError(getErrorMessage(error), 400);
    }
    const result = await saveDraftFiles(String(req.params.id), req.body.expectedRevision,
      req.params.role as ProblemFileRole, files, 'replace');
    sendFileResult(res, result);
  }));

router.delete(`${base}/files/:role/:filename`, ...guard,
  validateRequest({ params: draftFileParamsSchema, query: draftFileDeleteQuerySchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const { expectedRevision } = req.query as unknown as { expectedRevision: number };
    const result = await deleteDraftFile(String(req.params.id), Number(expectedRevision),
      req.params.role as ProblemFileRole, String(req.params.filename));
    sendFileResult(res, result);
  }));

export default router;
