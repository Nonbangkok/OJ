import { useCallback, useEffect, useState } from 'react';
import { ActionMenu, Dialog, FileDrop, InlineNotice } from '../../../components/ui';
import authoringService from '../../../services/admin/authoringService';
import { getErrorMessage } from '../../../utils/error';
import type { DraftHeaderFile, DraftHeaderFileList } from './types';
import { formatDecimalSize } from './testcaseSize';
import styles from './HeaderFiles.module.css';

/** g++ compiles these as C++ (exact, case-sensitive suffix), the judge's own rule. */
const GRADER_SOURCE_SUFFIXES = ['.cpp', '.cc', '.cxx', '.cp', '.c++', '.C', '.CPP'];
export const isGraderSource = (filename: string) =>
  GRADER_SOURCE_SUFFIXES.some((suffix) => filename.length > suffix.length && filename.endsWith(suffix));
export const hasGraderSource = (files: readonly DraftHeaderFile[]) =>
  files.some((file) => file.role === 'grader' && isGraderSource(file.filename));

/**
 * The grader + starter file list of a header draft, reloaded whenever the
 * draft revision moves (every file change advances it).
 */
export function useDraftHeaderFiles(draftId: string, revision: number, enabled: boolean) {
  const [list, setList] = useState<DraftHeaderFileList | null>(null);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    authoringService.listDraftFiles(draftId)
      .then((next) => { if (!cancelled) { setList(next); setError(''); } })
      .catch((err) => { if (!cancelled) setError(getErrorMessage(err, 'Could not load the header files')); });
    return () => { cancelled = true; };
  }, [draftId, revision, enabled, version]);
  const reload = useCallback(() => setVersion((value) => value + 1), []);
  return { list: enabled ? list : null, error: enabled ? error : '', reload };
}

const ROLE_TEXT = {
  grader: {
    title: 'Grader files',
    explain: 'Secret: compiled with every submission, never shown to students. At least one C++ source (.cpp, .cc, …) with main(); it includes the submission file.',
    drop: 'Drop grader files here',
  },
  starter: {
    title: 'Starter files',
    explain: 'Public: what students download from the problem page. Usually a template of the submission file plus the headers it includes.',
    drop: 'Drop starter files here',
  },
} as const;

interface Props {
  draftId: string;
  problemId: string;
  revision: number;
  submissionFilename: string;
  list: DraftHeaderFileList | null;
  loadError: string;
  disabled: boolean;
  /** Phones: view and preview only. */
  readOnly?: boolean;
  /** Runs one file change; the workspace refreshes the draft (and so this list) afterwards. */
  mutate: (action: () => Promise<unknown>) => Promise<void>;
  onError: (error: unknown) => void;
}

/** Header problems: the grader and starter file sets, with a preview of the starter download. */
export default function HeaderFiles({ draftId, problemId, revision, submissionFilename, list, loadError, disabled, readOnly = false, mutate, onError }: Props) {
  const [preview, setPreview] = useState<{ file: DraftHeaderFile; text: string | null } | null>(null);
  const files = list?.files ?? [];
  const starter = files.filter((file) => file.role === 'starter');
  const includable = starter.filter((file) => file.studentIncludable);

  const drop = (role: DraftHeaderFile['role'], dropped: File[]) => {
    if (dropped.length === 0) return;
    const zip = dropped.length === 1 && /\.zip$/i.test(dropped[0].name);
    void mutate(() => (zip
      ? authoringService.replaceDraftFilesZip(draftId, role, dropped[0], revision)
      : authoringService.uploadDraftFiles(draftId, role, dropped, revision)));
  };
  const open = (file: DraftHeaderFile) => {
    setPreview({ file, text: null });
    authoringService.getDraftFileText(draftId, file.role, file.filename)
      .then((text) => setPreview((current) => (current?.file === file ? { file, text } : current)))
      .catch((err) => { setPreview(null); onError(err); });
  };

  return (
    <div className={styles.root}>
      <p className={styles.explain}>
        Students submit one header, <code>{submissionFilename}</code>. The judge compiles it together with the grader files
        (<code>g++ -S</code>, then every source is deleted before the assembler runs), and the reference header is
        built exactly the same way.
      </p>
      {loadError && <p role="alert">{loadError}</p>}
      {list && !hasGraderSource(files) && (
        <InlineNotice tone="warning" title="No grader source yet.">
          Add at least one C++ source file with <code>main()</code> before compiling, generating outputs or verifying.
        </InlineNotice>
      )}
      {disabled && !readOnly && <p className={styles.hint}>File changes are unavailable while this draft is read-only, has unsaved changes, or has an active job.</p>}
      {(['grader', 'starter'] as const).map((role) => (
        <section key={role} className={styles.role} aria-labelledby={`header-files-${role}`}>
          <h3 id={`header-files-${role}`}>{ROLE_TEXT[role].title}</h3>
          <p className={styles.hint}>{ROLE_TEXT[role].explain}</p>
          {!readOnly && <FileDrop
            compact
            label={ROLE_TEXT[role].drop}
            hint="Loose files add or overwrite by name (1 MiB each, 20 at most) · one flat .zip replaces the whole set (25 MiB)"
            multiple
            disabled={disabled}
            onFiles={(dropped) => drop(role, dropped)}
          />}
          <FileTable
            role={role}
            files={files.filter((file) => file.role === role)}
            loaded={list !== null}
            disabled={disabled}
            readOnly={readOnly}
            onPreview={open}
            downloadUrl={(file) => authoringService.draftFileUrl(draftId, file.role, file.filename)}
            onDelete={(file) => { void mutate(() => authoringService.deleteDraftFile(draftId, file.role, file.filename, revision)); }}
          />
        </section>
      ))}
      <section className={styles.role} aria-labelledby="header-files-preview">
        <h3 id="header-files-preview">What students get</h3>
        {starter.length === 0
          ? <p className={styles.hint}>No starter files: students start from an empty <code>{submissionFilename}</code>.</p>
          : <>
            <p className={styles.hint}>
              The problem page offers <code>{problemId}-starter.zip</code> with {starter.length === 1 ? 'this file' : `these ${starter.length} files`}:{' '}
              {starter.map((file, index) => <span key={file.filename}>{index > 0 && ', '}<code>{file.filename}</code></span>)}.{' '}
              <a href={authoringService.draftStarterUrl(draftId)} download>Download the starter ZIP</a>
            </p>
            <p className={styles.hint}>
              {includable.length === 0
                ? <>A submission may include no header of its own: only starter headers are includable, and there are none besides <code>{submissionFilename}</code>.</>
                : <>A submission may <code>#include</code> {includable.map((file, index) => <span key={file.filename}>{index > 0 && ', '}<code>&quot;{file.filename}&quot;</code></span>)} and standard headers, nothing else.</>}
              {' '}A header only the grader has is not includable.
            </p>
          </>}
      </section>
      {preview && (
        <Dialog open title={`${preview.file.role === 'grader' ? 'Grader' : 'Starter'} · ${preview.file.filename}`} onClose={() => setPreview(null)}>
          {preview.text === null
            ? <p role="status">Loading file…</p>
            : <pre className={styles.preview} aria-label={`Contents of ${preview.file.filename}`}>{preview.text}</pre>}
        </Dialog>
      )}
    </div>
  );
}

function FileTable({ role, files, loaded, disabled, readOnly, onPreview, onDelete, downloadUrl }: {
  role: DraftHeaderFile['role'];
  files: DraftHeaderFile[];
  loaded: boolean;
  disabled: boolean;
  readOnly: boolean;
  onPreview: (file: DraftHeaderFile) => void;
  onDelete: (file: DraftHeaderFile) => void;
  downloadUrl: (file: DraftHeaderFile) => string;
}) {
  if (!loaded) return <p role="status" className={styles.hint}>Loading files…</p>;
  if (files.length === 0) return <p className={styles.hint}>No {role} files yet.</p>;
  return (
    <div className={styles.tableWrap}>
      <table>
        <caption className={styles.srOnly}>{role === 'grader' ? 'Grader files' : 'Starter files'}</caption>
        <thead>
          <tr>
            <th scope="col">File</th>
            <th scope="col" className={styles.num}>Size</th>
            <th scope="col">Role in the build</th>
            <th scope="col"><span className={styles.srOnly}>Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {files.map((file) => (
            <tr key={file.filename}>
              <th scope="row" className={styles.mono}>{file.filename}</th>
              <td className={`${styles.num} ${styles.mono}`}>{formatDecimalSize(file.sizeBytes)}</td>
              <td className={styles.muted}>{describe(file)}</td>
              <td className={styles.actionCell}>
                <ActionMenu label={`Actions for ${role} file ${file.filename}`} items={[
                  { key: 'preview', label: 'Preview', onClick: () => onPreview(file) },
                  { key: 'download', label: 'Download', onClick: () => { window.location.assign(downloadUrl(file)); } },
                  ...(readOnly ? [] : [{ key: 'delete', label: 'Delete', variant: 'danger' as const, disabled, onClick: () => onDelete(file) }]),
                ]} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function describe(file: DraftHeaderFile): string {
  if (file.role === 'grader') return isGraderSource(file.filename) ? 'Compiled source' : 'Grader header (not includable by students)';
  if (file.studentIncludable) return 'Student-includable header';
  return /\.(h|hpp)$/i.test(file.filename) ? 'Submission template' : 'Download only';
}
