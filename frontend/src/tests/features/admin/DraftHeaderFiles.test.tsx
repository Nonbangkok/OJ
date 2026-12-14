import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import api from '../../../services/api';
import authoringService from '../../../services/admin/authoringService';
import { useAuth } from '../../../context/AuthContext';
import { useMediaQuery } from '../../../hooks/useMediaQuery';
import useStatementPreview from '../../../features/admin/authoring/useStatementPreview';
import ProblemAuthoring from '../../../features/admin/authoring/ProblemAuthoring';
import MetadataFields, { submissionFilenameError } from '../../../features/admin/authoring/MetadataFields';
import { DraftHeaderFiles, DraftMetadata, DraftSolution } from '../../../features/admin/authoring/DraftWorkspace';
import type { DraftFields } from '../../../features/admin/authoring/types';

jest.mock('../../../services/api');
jest.mock('../../../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../../hooks/useMediaQuery', () => ({ useMediaQuery: jest.fn() }));
jest.mock('../../../features/admin/authoring/useStatementPreview', () => ({ __esModule: true, default: jest.fn() }));

const header = {
  id: 'd1', problemId: 'hp_stack', title: 'Stack', authorProfileId: null, authorAkaName: 'Ada', authorRealName: 'Ada L',
  language: 'Thai', countryCode: 'THA', categories: [], difficulty: null, timeLimitMs: 1000, memoryLimitMb: 256,
  statementHtml: '<p>x</p>', solutionCpp: '#include "stack.h"\n', generatorCpp: null, templateVersion: 'red-gate-v1',
  problemType: 'header', submissionFilename: 'student.h',
  revision: 4, verifiedRevision: null, hasLatestPdf: false, latestPdfRevision: null, status: 'draft', publishedAt: null,
  hasAuthorProfileImage: false, updatedAt: '2026-12-15T00:00:00Z', testcaseStats: { total: 0, withOutput: 0 },
};
const file = (role: 'grader' | 'starter', filename: string, studentIncludable = false) => ({
  role, filename, sizeBytes: 120, sha256: 'a'.repeat(64), updatedAt: '2026-12-15T00:00:00Z', studentIncludable,
});
const fullSet = [
  file('grader', 'main.cpp'), file('grader', 'secret.h'),
  file('starter', 'stack.h', true), file('starter', 'student.h'),
];
let draft: Record<string, unknown> = header;
let files: ReturnType<typeof file>[] = fullSet;
const serve = () => jest.mocked(api.get).mockImplementation(async (url: string, config?: { responseType?: string }) => {
  if (config?.responseType === 'arraybuffer') return { data: new TextEncoder().encode('int main() {}\n').buffer };
  if (url.endsWith('/files')) return { data: { problemType: draft.problemType, submissionFilename: draft.submissionFilename, revision: draft.revision, files } };
  return { data: url.endsWith('/jobs') ? [] : url.endsWith('/d1') ? draft : [] };
});
const show = (path: string) => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="/admin/authoring/:draftId" element={<ProblemAuthoring />}>
        <Route path="metadata" element={<DraftMetadata />} />
        <Route path="files" element={<DraftHeaderFiles />} />
        <Route path="solution" element={<DraftSolution />} />
      </Route>
    </Routes>
  </MemoryRouter>,
);

beforeEach(() => {
  jest.resetAllMocks();
  window.sessionStorage.clear();
  jest.mocked(useMediaQuery).mockReturnValue(false);
  jest.mocked(useAuth).mockReturnValue({ user: { id: 1, username: 'kru', role: 'staff' }, isLoading: false } as ReturnType<typeof useAuth>);
  jest.mocked(useStatementPreview).mockReturnValue({ html: '', state: 'waiting', error: '', shell: '' });
  draft = header;
  files = fullSet;
  serve();
});

describe('header drafts in the workspace (#55)', () => {
  it('adds a Header files step and names the solution a reference header', async () => {
    show('/admin/authoring/d1/files');
    const steps = await screen.findByRole('navigation', { name: 'Draft steps' });
    await waitFor(() => expect(within(steps).getByRole('link', { name: 'Header files, done' })).toBeInTheDocument());
    expect(within(steps).getByRole('link', { name: /^Reference header,/ })).toBeInTheDocument();
    expect(within(steps).queryByRole('link', { name: /^Solution,/ })).toBeNull();
  });

  it('a standard draft has no Header files step', async () => {
    draft = { ...header, problemType: 'standard', submissionFilename: null };
    show('/admin/authoring/d1/metadata');
    const steps = await screen.findByRole('navigation', { name: 'Draft steps' });
    expect(within(steps).getByRole('link', { name: /^Solution,/ })).toBeInTheDocument();
    expect(within(steps).queryByRole('link', { name: /^Header files/ })).toBeNull();
    expect(api.get).not.toHaveBeenCalledWith(expect.stringMatching(/\/files$/));
  });

  it('lists grader and starter files with what each does in the build, and what students may include', async () => {
    show('/admin/authoring/d1/files');
    const grader = await screen.findByRole('table', { name: 'Grader files' });
    expect(within(grader).getByText('main.cpp').closest('tr')).toHaveTextContent('Compiled source');
    expect(within(grader).getByText('secret.h').closest('tr')).toHaveTextContent('Grader header (not includable by students)');
    const starter = screen.getByRole('table', { name: 'Starter files' });
    expect(within(starter).getByText('stack.h').closest('tr')).toHaveTextContent('Student-includable header');
    expect(within(starter).getByText('student.h').closest('tr')).toHaveTextContent('Submission template');
    expect(screen.getByText(/A submission may/)).toHaveTextContent('A submission may #include "stack.h" and standard headers, nothing else. A header only the grader has is not includable.');
    expect(screen.getByRole('link', { name: 'Download the starter ZIP' })).toHaveAttribute('href', '/admin/authoring/drafts/d1/starter');
    expect(screen.queryByText('No grader source yet.')).toBeNull();
  });

  it('warns while the grader has no source and the step is still to do', async () => {
    files = [file('grader', 'api.h')];
    show('/admin/authoring/d1/files');
    expect(await screen.findByText('No grader source yet.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Header files, to do' })).toBeInTheDocument();
    expect(screen.getByText(/No starter files: students start from an empty/)).toBeInTheDocument();
  });

  it('uploads loose files to a role and replaces a role from one ZIP, at the current revision', async () => {
    jest.mocked(api.post).mockResolvedValue({ data: { draftRevision: 5, files: fullSet } });
    jest.mocked(api.put).mockResolvedValue({ data: { draftRevision: 5, files: fullSet } });
    const { container } = show('/admin/authoring/d1/files');
    await screen.findByRole('table', { name: 'Grader files' });
    const [graderInput, starterInput] = Array.from(container.querySelectorAll('input[type="file"]')) as HTMLInputElement[];
    fireEvent.change(graderInput, { target: { files: [new File(['int main(){}'], 'main.cpp'), new File(['//'], 'api.h')] } });
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/admin/authoring/drafts/d1/files/grader', expect.any(FormData)));
    const sent = jest.mocked(api.post).mock.calls[0][1] as FormData;
    expect(sent.get('expectedRevision')).toBe('4');
    expect((sent.getAll('files') as File[]).map((f) => f.name)).toEqual(['main.cpp', 'api.h']);
    await waitFor(() => expect(screen.getByRole('table', { name: 'Starter files' })).toBeInTheDocument());
    await waitFor(() => expect(starterInput).not.toBeDisabled());
    fireEvent.change(starterInput, { target: { files: [new File(['PK'], 'starter.zip')] } });
    await waitFor(() => expect(api.put).toHaveBeenCalledWith('/admin/authoring/drafts/d1/files/starter', expect.any(FormData)));
    expect((jest.mocked(api.put).mock.calls[0][1] as FormData).get('filesZip')).toBeInstanceOf(File);
  });

  it('previews and deletes a file from its row menu', async () => {
    jest.mocked(api.delete).mockResolvedValue({ data: { draftRevision: 5, files: [] } });
    show('/admin/authoring/d1/files');
    const user = userEvent.setup({ delay: 10 });
    await user.click(await screen.findByRole('button', { name: 'Actions for grader file main.cpp' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Preview' }));
    expect(await screen.findByLabelText('Contents of main.cpp')).toHaveTextContent('int main() {}');
    await user.click(screen.getByRole('button', { name: /close/i }));
    await user.click(screen.getByRole('button', { name: 'Actions for starter file stack.h' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    await waitFor(() => expect(api.delete).toHaveBeenCalledWith('/admin/authoring/drafts/d1/files/starter/stack.h', { params: { expectedRevision: 4 } }));
  });

  it('the reference header is edited as the submission file', async () => {
    show('/admin/authoring/d1/solution');
    expect(await screen.findByRole('region', { name: 'Reference header' })).toBeInTheDocument();
    expect(screen.getByText('student.h', { selector: 'label' })).toBeInTheDocument();
    expect(screen.getByText(/It is never published\./)).toBeInTheDocument();
  });

  it('locks the problem type after the first publish', async () => {
    draft = { ...header, status: 'published', publishedAt: '2026-12-15T00:00:00Z' };
    show('/admin/authoring/d1/metadata');
    expect(await screen.findByRole('combobox', { name: /Problem type/ })).toBeDisabled();
    expect(screen.getAllByText('Locked after the first publish.').length).toBe(2);
  });
});

describe('problem type and submission file in the metadata form', () => {
  const fields: DraftFields = {
    problemId: 'x', title: 'X', authorProfileId: null, authorAkaName: 'A', authorRealName: 'B', language: 'Thai', countryCode: 'THA',
    categories: [], difficulty: null, timeLimitMs: 1000, memoryLimitMb: 256, statementHtml: '', solutionCpp: '', generatorCpp: null,
    templateVersion: 'red-gate-v1', problemType: 'standard', submissionFilename: null,
  };
  function Harness({ onEdit }: { onEdit: jest.Mock }) {
    const [value, setValue] = useState(fields);
    return <MetadataFields value={value} profiles={[]} onEdit={(key, next) => { onEdit(key, next); setValue((p) => ({ ...p, [key]: next })); }} />;
  }

  it('switching to header defaults the file name; only an acceptable name reaches the draft', async () => {
    const onEdit = jest.fn();
    render(<Harness onEdit={onEdit} />);
    expect(screen.queryByLabelText(/Submission file/)).toBeNull();
    fireEvent.change(screen.getByRole('combobox', { name: /Problem type/ }), { target: { value: 'header' } });
    expect(onEdit).toHaveBeenCalledWith('problemType', 'header');
    expect(onEdit).toHaveBeenCalledWith('submissionFilename', 'student.h');
    const input = screen.getByRole('textbox', { name: /Submission file/ });
    expect(input).toHaveValue('student.h');
    onEdit.mockClear();
    fireEvent.change(input, { target: { value: 'queue' } });
    expect(screen.getByText('Must end in .h or .hpp.')).toBeInTheDocument();
    expect(onEdit).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: 'queue.hpp' } });
    expect(onEdit).toHaveBeenCalledWith('submissionFilename', 'queue.hpp');
    fireEvent.change(screen.getByRole('combobox', { name: /Problem type/ }), { target: { value: 'standard' } });
    expect(onEdit).toHaveBeenCalledWith('submissionFilename', null);
  });

  it('mirrors the server rule for submission file names', () => {
    expect(submissionFilenameError('student.h')).toBeUndefined();
    expect(submissionFilenameError('queue.HPP')).toBeUndefined();
    expect(submissionFilenameError('student.cpp')).toBe('Must end in .h or .hpp.');
    expect(submissionFilenameError('../student.h')).toMatch(/no folders/);
    expect(submissionFilenameError('.student.h')).toMatch(/leading dot/);
  });

  it('never sends a null file name: the server derives it', async () => {
    jest.mocked(api.post).mockResolvedValue({ data: {} });
    jest.mocked(api.patch).mockResolvedValue({ data: {} });
    await authoringService.createDraft(fields);
    expect(jest.mocked(api.post).mock.calls[0][1]).not.toHaveProperty('submissionFilename');
    await authoringService.createDraft({ ...fields, problemType: 'header', submissionFilename: 'student.h' });
    expect(jest.mocked(api.post).mock.calls[1][1]).toEqual(expect.objectContaining({ problemType: 'header', submissionFilename: 'student.h' }));
    await authoringService.saveDraft('d1', { expectedRevision: 3, problemType: 'standard', submissionFilename: null });
    expect(jest.mocked(api.patch).mock.calls[0][1]).toEqual({ expectedRevision: 3, problemType: 'standard' });
  });
});
