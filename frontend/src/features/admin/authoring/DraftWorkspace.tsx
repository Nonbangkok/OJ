import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate, useOutletContext } from 'react-router-dom';
import { Button, ConfirmDialog, Dialog, InlineNotice } from '../../../components/ui';
import type { Job } from './types';
import authoringService from '../../../services/admin/authoringService';
import { getErrorMessage } from '../../../utils/error';
import WorkspaceHeader from './WorkspaceHeader';
import StepTabs, { type StepPath } from './StepTabs';
import { readinessFromWorkspace, readinessOf, type ReadinessState } from './readiness';
import workspaceStyles from './Workspace.module.css';
import codeStyles from './Code.module.css';
import LastCompile from './LastCompile';
import LargeScreenNotice, { useSmallScreen } from './LargeScreenNotice';
import useAuthoringDraft from './useAuthoringDraft';
import { Profile } from './types';
import { jobLabel, verifyFailureExplanation } from './status';
import JobHistory from './JobHistory';
import ReadinessList, { publishBlockReason, readinessRows, type ReadinessFix } from './ReadinessList';
import verifyStyles from './Verify.module.css';
import MetadataFields from './MetadataFields';
import StatementTab from './StatementTab';
import TestcaseFiles from './TestcaseFiles';
import CodeEditor from './CodeEditor';
import AiDocs from './AiDocs';
import HeaderFiles, { hasGraderSource, useDraftHeaderFiles } from './HeaderFiles';
import { GENERATOR_TEMPLATE } from './generatorTemplate';
import styles from './Authoring.module.css';

const worse = (a: ReadinessState, b: ReadinessState): ReadinessState => {
  const rank: Record<ReadinessState, number> = { done: 0, todo: 1, stale: 2, failed: 3 };
  return rank[a] >= rank[b] ? a : b;
};

export default function DraftWorkspace({ id }: { id: string }) {
  const model = useAuthoringDraft(id);
  const { draft, form, onError } = model;
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [confirm, setConfirm] = useState<WorkspaceConfirm | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [leaveGuard, setLeaveGuard] = useState(false);
  useEffect(() => {
    if (!model.dirty) return;
    const unload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', unload);
    return () => window.removeEventListener('beforeunload', unload);
  }, [model.dirty]);
  // Ctrl/Cmd+S saves the draft from anywhere in the workspace.
  const saveLatest = useEffectEvent(() => model.save());
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        void saveLatest();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const isHeader = draft?.problemType === 'header';
  const headerFiles = useDraftHeaderFiles(id, draft?.revision ?? 0, isHeader);
  const steps = useMemo(() => {
    if (!draft) return null;
    const r = readinessOf(readinessFromWorkspace(draft, model.jobs));
    const files: ReadinessState = headerFiles.list && hasGraderSource(headerFiles.list.files) ? 'done' : 'todo';
    return {
      metadata: 'done', statement: worse(r.statement, r.pdf), files, solution: r.solution, generator: r.generator,
      testcases: r.testcases, verify: r.verified,
    } as Record<StepPath, ReadinessState>;
  }, [draft, model.jobs, headerFiles.list]);

  if (!draft || !form) return <section className={styles.authoring}><Link to="/admin/authoring">All drafts</Link>
    {model.error ? <p role="alert">{model.error}</p> : <p role="status">Loading draft…</p>}</section>;
  const editorDisabled = model.busy || !!model.activeJob || draft.status === 'published';

  // Context passed to each section route below.
  const workspace = { model, draft, form, editorDisabled, setConfirm, navigate, headerFiles };
  const base = `/admin/authoring/${encodeURIComponent(id)}`;
  const onVerifyTab = pathname.endsWith('/verify');

  const startRevision = async () => {
    model.setOperationBusy(true);
    try { await authoringService.startNewRevision(draft.id); await model.refresh(); }
    catch (err) { onError(err); }
    finally { model.setOperationBusy(false); }
  };
  const removeDraft = async () => {
    try { await authoringService.deleteDraft(draft.id); setDeleting(false); navigate('/admin/authoring'); }
    catch (err) { setDeleting(false); onError(new Error(getErrorMessage(err, 'Could not delete the authoring draft'))); }
  };

  return <div className={workspaceStyles.workspace}>
    <WorkspaceHeader
      draft={draft}
      saveState={model.saveState}
      conflict={model.conflict}
      activeJob={model.activeJob}
      canPublish={model.canPublish}
      actionsDisabled={model.actionsDisabled}
      onVerifyTab={onVerifyTab}
      onVerify={() => { void model.runJob('verify'); }}
      onPublish={() => setConfirm({ action: 'publish', revision: draft.revision })}
      onStartRevision={() => { void startRevision(); }}
      onDelete={() => setDeleting(true)}
    />
    {steps && <StepTabs base={base} states={steps} header={isHeader} />}
    <div className={workspaceStyles.workspace}>
      {model.error && <p role="alert">{model.error}</p>}
      {model.recovered && <p role="status">Recovered unsaved edits from this browser tab.</p>}
      {model.conflict && <div role="alert" className={styles.conflictBanner}><p>Server state changed. Your unsaved text is retained.</p>
        <Button variant="secondary" disabled={model.busy} onClick={() => setLeaveGuard(true)}>Discard local changes and sync</Button></div>}
      <LastJobFailure jobs={model.jobs} revision={draft.revision} historyHref={`${base}/jobs`} onVerifyTab={onVerifyTab} />
      <Outlet context={workspace} />
    </div>
    {confirm && <Dialog open title={confirm.action === 'publish' ? 'Publish this problem?' : 'Replace stored files?'}
      description={confirm.action === 'publish' ? 'The problem will be created as hidden. The draft becomes read-only.'
        : confirm.action === 'generate' ? 'Replace the entire testcase set with generated inputs? Existing outputs will be removed only if generation succeeds.'
          : 'Replace all expected outputs with the reference solution results? Existing outputs remain if any case fails.'}
      onClose={() => setConfirm(null)}
      footer={<>
        {confirm.action === 'publish'
          ? <Button disabled={model.actionsDisabled || confirm.revision !== draft.revision || !model.canPublish} onClick={() => {
              if (confirm.revision !== draft.revision) return;
              void model.publish();
              setConfirm(null);
            }}>Confirm publish</Button>
          : <Button disabled={model.actionsDisabled || confirm.revision !== draft.revision} onClick={() => {
              if (confirm.revision !== draft.revision || confirm.action === 'publish') return;
              void model.runJob(confirm.action, confirm.action === 'generate' ? { seed: confirm.seed } : {});
              setConfirm(null);
            }}>Confirm replacement</Button>}
        <Button variant="secondary" onClick={() => setConfirm(null)}>Cancel</Button>
      </>} /> }
    <ConfirmDialog
      open={deleting}
      tier="destructive"
      title={`Delete ${draft.problemId}?`}
      body="This permanently deletes this authoring draft and its draft-only artifacts. A problem it already published stays live."
      confirmLabel="Delete draft"
      onConfirm={() => { void removeDraft(); }}
      onCancel={() => setDeleting(false)}
    />
    <Dialog open={leaveGuard} title="Discard local changes?"
      description="Your unsaved edits will be lost and the latest server revision will load."
      onClose={() => setLeaveGuard(false)}
      footer={<>
        <Button variant="destructive" disabled={model.busy} onClick={() => { setLeaveGuard(false); void model.discardAndRefresh(); }}>Discard and sync</Button>
        <Button variant="secondary" onClick={() => setLeaveGuard(false)}>Keep my changes</Button>
      </>} />
  </div>;
}

/** A pending confirm dialog. Generate carries the seed entered in the
 *  Testcases panel, so the job runs with exactly what the author typed. */
export type WorkspaceConfirm =
  | { action: 'generate'; revision: number; seed: string }
  | { action: 'outputs' | 'publish'; revision: number };

export type WorkspaceContext = {
  model: ReturnType<typeof useAuthoringDraft>;
  draft: import('./types').Draft;
  form: import('./types').Draft;
  editorDisabled: boolean;
  setConfirm: (confirm: WorkspaceConfirm | null) => void;
  navigate: ReturnType<typeof useNavigate>;
  headerFiles: ReturnType<typeof useDraftHeaderFiles>;
};

export const DraftMetadata = MetadataSection;
export const DraftStatement = StatementSection;
export const DraftSolution = SolutionSection;
export const DraftHeaderFiles = HeaderFilesSection;
export const DraftTestcases = TestcasesSection;
export const DraftGenerator = GeneratorSection;
export const DraftVerify = VerifySection;
export const DraftJobs = JobsSection;
export const DraftAiDocs = AiDocsSection;

function MetadataSection() {
  const { model, draft, form, editorDisabled } = useOutletContext<WorkspaceContext>();
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const { onError, mutate } = model;
  // Profiles are refetched when the tab regains focus — the same trigger the
  // draft hook uses — so profile edits made elsewhere (the profiles page,
  // another tab) reach an already-open draft page and re-run the comparison.
  // A sequence guard keeps a slow earlier response from clobbering a newer one.
  const profileSeq = useRef(0);
  const loadProfiles = useCallback(() => {
    const seq = ++profileSeq.current;
    authoringService.listProfiles().then(list => { if (seq === profileSeq.current) setProfiles(list); }).catch(onError);
  }, [onError]);
  useEffect(() => { loadProfiles(); }, [loadProfiles]);
  useEffect(() => {
    const sync = () => { if (document.visibilityState === 'visible') loadProfiles(); };
    window.addEventListener('focus', sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      window.removeEventListener('focus', sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [loadProfiles]);
  // The author snapshot refreshes automatically when its linked profile changes,
  // so profile edits on the profiles page propagate without a manual button.
  // Keyed on the compared values (not the whole model, whose identity changes
  // every render) and deduped with a ref, so one real profile change produces
  // exactly one POST — never a loop that pins busy=true and disables the form.
  const linked = draft.authorProfileId ? profiles.find(p => p.id === draft.authorProfileId) : undefined;
  const syncKey = linked
    ? [draft.id, linked.akaName, linked.realName, linked.defaultLanguage, linked.countryCode,
      draft.authorAkaName, draft.authorRealName, draft.language, draft.countryCode].join(' ')
    : '';
  const syncAttemptedKey = useRef('');
  useEffect(() => {
    // Never sync a published draft; unsaved edits / conflicts / jobs leave the
    // sync for after autosave resolves rather than fighting it. A skip does
    // NOT mark the key as attempted, so it retries once the blocker clears.
    if (!linked || draft.status === 'published' || model.actionsDisabled) return;
    if (JSON.stringify([linked.akaName, linked.realName, linked.defaultLanguage, linked.countryCode])
      === JSON.stringify([draft.authorAkaName, draft.authorRealName, draft.language, draft.countryCode])) return;
    if (syncAttemptedKey.current === syncKey) return; // already tried this exact mismatch
    syncAttemptedKey.current = syncKey;
    // One attempt per mismatch: a failed POST surfaces via model.error and is
    // not auto-retried, so a persistently failing sync can never loop.
    void mutate(() => authoringService.refreshAuthorProfile(draft.id, draft.revision));
    // syncKey covers draft.id plus every compared value, so this re-runs when a
    // real profile edit (or a successful refresh) changes them — once each time;
    // actionsDisabled (a plain boolean) re-runs a sync skipped mid-autosave.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncKey, draft.status, model.actionsDisabled]);
  return <section className={styles.authoring}>
    <h2>Metadata</h2>
    <MetadataFields value={form} profiles={profiles} disabled={editorDisabled}
      problemIdLocked={draft.publishedAt !== null} problemTypeLocked={draft.publishedAt !== null} onEdit={model.edit} />
  </section>;
}

function StatementSection() {
  const { model, draft } = useOutletContext<WorkspaceContext>();
  return <section className={styles.authoring}>
    <StatementTab draft={draft} disabled={model.actionsDisabled}
      onBuild={() => void model.runJob('pdf')} mutate={model.mutate} onError={model.onError} />
  </section>;
}

function SolutionSection() {
  const { model, draft, form, editorDisabled } = useOutletContext<WorkspaceContext>();
  const small = useSmallScreen();
  const header = draft.problemType === 'header';
  const filename = draft.submissionFilename ?? 'student.h';
  return <section className={styles.authoring} aria-label={header ? 'Reference header' : 'Solution'}>
    {small && <LargeScreenNotice detail="Read the code and its last compile here; edit and compile on a larger screen." />}
    {header && <p className={codeStyles.note} style={{ marginTop: 0 }}>
      The reference <code>{filename}</code>: Compile, Generate outputs and Verify build it with the grader files exactly
      like the judge builds a submission, and it must pass the same source rules (includes only standard or starter
      headers, no macros over grader names, no <code>asm</code>). It is never published.
    </p>}
    <div className={codeStyles.layout}>
      <div>
        {model.activeJob && <div className={codeStyles.editorHead}><span>Read-only while the job runs</span></div>}
        <CodeEditor label={header ? filename : 'solution.cpp'} value={form.solutionCpp} disabled={editorDisabled || small}
          onChange={value => model.edit('solutionCpp', value)} />
        {!small && <div className={codeStyles.actions}>
          <Button variant="secondary" disabled={model.actionsDisabled || !form.solutionCpp.trim()} onClick={() => void model.runJob('compile', { target: 'solution' })}>Compile</Button>
        </div>}
      </div>
      <LastCompile jobs={model.jobs} jobType="compile_solution" revision={draft.revision} />
    </div>
  </section>;
}


function HeaderFilesSection() {
  const { model, draft, headerFiles } = useOutletContext<WorkspaceContext>();
  const small = useSmallScreen();
  if (draft.problemType !== 'header') {
    return <section className={styles.authoring} aria-label="Header files">
      <p>This is a standard problem. Switch the problem type to Header on the Metadata step to add grader and starter files.</p>
    </section>;
  }
  return <section className={styles.authoring} aria-label="Header files">
    <h2>Header files</h2>
    {small && <LargeScreenNotice detail="Read and preview the files here; upload or delete them on a larger screen." />}
    <HeaderFiles readOnly={small} draftId={draft.id} problemId={draft.problemId} revision={draft.revision}
      submissionFilename={draft.submissionFilename ?? 'student.h'} list={headerFiles.list} loadError={headerFiles.error}
      disabled={model.actionsDisabled} mutate={model.mutate} onError={model.onError} />
  </section>;
}

function TestcasesSection() {
  const { model, draft, form, setConfirm } = useOutletContext<WorkspaceContext>();
  const small = useSmallScreen();
  const [seed, setSeed] = useState('12345');
  const seedValid = /^(0|[1-9][0-9]{0,19})$/.test(seed) && !(seed.length === 20 && seed > '18446744073709551615');
  return <section className={styles.authoring} aria-label="Testcases">
    {!small && <div className={codeStyles.panel}>
      <div className={codeStyles.actions} style={{ marginTop: 0, alignItems: 'center' }}>
        <b style={{ fontWeight: 500, marginRight: 'auto' }}>Generate</b>
        <label className={codeStyles.seed}>Generator seed<input value={seed} disabled={model.actionsDisabled || !form.generatorCpp?.trim()} inputMode="numeric" onChange={e => setSeed(e.target.value)} /></label>
        <Button variant="secondary" disabled={model.actionsDisabled || !form.generatorCpp?.trim() || !seedValid}
          onClick={() => setConfirm({ action: 'generate', revision: draft.revision, seed })}>Generate inputs</Button>
        <Button variant="secondary" disabled={model.actionsDisabled || !form.solutionCpp.trim()} onClick={() => setConfirm({ action: 'outputs', revision: draft.revision })}>Generate outputs</Button>
      </div>
      <p className={codeStyles.note}>Legacy multi-file generators may ignore the seed and write to ./input/ instead of reading OJ_SEED or argv[1].</p>
    </div>}
    {small && <LargeScreenNotice detail="Inspect cases here; add or replace them on a larger screen." />}
    <TestcaseFiles draftId={draft.id} revision={draft.revision} artifactVersion={draft.updatedAt} disabled={model.actionsDisabled} readOnly={small} onMutated={model.refresh} onError={model.onError} onBusyChange={model.setOperationBusy} />
  </section>;
}


function GeneratorSection() {
  const { model, draft, form, editorDisabled, setConfirm } = useOutletContext<WorkspaceContext>();
  const small = useSmallScreen();
  const [seed, setSeed] = useState('12345');
  const seedValid = /^(0|[1-9][0-9]{0,19})$/.test(seed) && !(seed.length === 20 && seed > '18446744073709551615');
  const hasGenerator = !!form.generatorCpp?.trim();
  return <section className={styles.authoring} aria-label="Generator">
    {small && <LargeScreenNotice detail="Read the generator here; edit and run it on a larger screen." />}
    {!hasGenerator && !small && (
      <div className={codeStyles.panel}>
        <p className={codeStyles.note} style={{ marginTop: 0 }}>No generator — testcases can be uploaded instead.</p>
        <div className={codeStyles.actions}>
          <Button variant="secondary" disabled={editorDisabled} onClick={() => model.edit('generatorCpp', GENERATOR_TEMPLATE)}>Start from the template</Button>
        </div>
      </div>
    )}
    {(hasGenerator || small) && <div className={codeStyles.layout}>
      <div>
        {model.activeJob && <div className={codeStyles.editorHead}><span>Read-only while the job runs</span></div>}
        <CodeEditor label="generator.cpp" value={form.generatorCpp || ''} disabled={editorDisabled || small}
          onChange={value => model.edit('generatorCpp', value || null)} minLines={18} />
        {!small && <div className={codeStyles.actions}>
          <Button variant="secondary" disabled={model.actionsDisabled || !hasGenerator} onClick={() => void model.runJob('compile', { target: 'generator' })}>Compile</Button>
          <label className={codeStyles.seed}>Seed<input value={seed} inputMode="numeric" disabled={model.actionsDisabled} onChange={e => setSeed(e.target.value)} /></label>
          <Button variant="secondary" disabled={model.actionsDisabled || !seedValid}
            onClick={() => setConfirm({ action: 'generate', revision: draft.revision, seed })}>Generate inputs</Button>
        </div>}
        <details className={styles.generatorTemplate}>
          <summary>The runner contract</summary>
          <ul>
            <li>Write 1–10 <code>.txt</code> files into <code>input/</code> — the runner collects them as the draft's testcases.</li>
            <li>The seed arrives as <code>argv[1]</code>; using it makes generation reproducible.</li>
            <li>Opening a file whose folder doesn't exist fails <em>silently</em> — check the stream before writing.</li>
            <li>Exit 0; keep total runtime within the generator timeout.</li>
          </ul>
          <pre>{GENERATOR_TEMPLATE}</pre>
        </details>
      </div>
      <LastCompile jobs={model.jobs} jobType="compile_generator" revision={draft.revision} />
    </div>}
  </section>;
}


function VerifySection() {
  const { model, draft, setConfirm, navigate } = useOutletContext<WorkspaceContext>();
  const [testcaseBytes, setTestcaseBytes] = useState<number | null>(null);
  const { total, withOutput } = draft.testcaseStats;
  useEffect(() => {
    let cancelled = false;
    authoringService.listTestcases(draft.id)
      .then((list) => {
        if (!cancelled) setTestcaseBytes(list.testcases.reduce((sum, t) => sum + t.inputBytes + (t.outputBytes ?? 0), 0));
      })
      .catch(() => { if (!cancelled) setTestcaseBytes(null); });
    return () => { cancelled = true; };
  }, [draft.id, draft.revision, total, withOutput]);

  const rows = readinessRows(draft, model.jobs, readinessOf(readinessFromWorkspace(draft, model.jobs)), testcaseBytes);
  const published = draft.status === 'published';
  const reason = publishBlockReason({
    rows, canPublish: model.canPublish, published, activeJob: !!model.activeJob, conflict: model.conflict,
    busy: model.busy, dirty: model.dirty || model.saveState === 'saving', verified: draft.verifiedRevision === draft.revision,
  });
  const onFix = (fix: ReadinessFix) => {
    if (fix.kind === 'tab') navigate(fix.to, { relative: 'path' });
    else if (fix.kind === 'compile') void model.runJob('compile', { target: 'solution' });
    else void model.runJob(fix.kind);
  };

  return <section className={`${styles.authoring} ${verifyStyles.tab}`} aria-label="Verify & publish">
    <h2>Verify &amp; publish</h2>
    <VerifyFailure jobs={model.jobs} />
    <ReadinessList draft={draft} rows={rows} disabled={model.actionsDisabled} onFix={onFix} />
    <div className={verifyStyles.footer}>
      {reason && <p className={verifyStyles.reason} id="publish-reason">{reason}</p>}
      <Button variant="secondary" disabled={model.actionsDisabled || !draft.solutionCpp.trim()} onClick={() => void model.runJob('verify')}>Verify</Button>
      <Button variant="primary" disabled={!model.canPublish} aria-describedby={reason ? 'publish-reason' : undefined}
        onClick={() => setConfirm({ action: 'publish', revision: draft.revision })}>Publish</Button>
    </div>
  </section>;
}

/** The newest job, when it failed at this revision: the old rail's last-result line, now above the tab. */
function LastJobFailure({ jobs, revision, historyHref, onVerifyTab }: {
  jobs: Job[]; revision: number; historyHref: string; onVerifyTab: boolean;
}) {
  const last = [...jobs].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0];
  if (!last || last.draftRevision !== revision || (last.status !== 'failed' && last.status !== 'timed_out')) return null;
  // The Verify tab explains a failed Verify All in full.
  if (onVerifyTab && last.jobType === 'verify_all') return null;
  const timedOut = last.status === 'timed_out';
  return <div role="alert" className={verifyStyles.plainAlert}>
    <InlineNotice tone={timedOut ? 'warning' : 'danger'} title={`${jobLabel(last.jobType)} ${timedOut ? 'timed out' : 'failed'} at rev ${last.draftRevision}`}>
      {last.errorMessage ? `${last.errorMessage}. ` : ''}<Link to={historyHref}>See History</Link>
    </InlineNotice>
  </div>;
}

/** The newest Verify All when it failed: the failing case and what it means. */
function VerifyFailure({ jobs }: { jobs: import('./types').Job[] }) {
  const verify = jobs.filter((job) => job.jobType === 'verify_all')
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0];
  if (!verify || (verify.status !== 'failed' && verify.status !== 'timed_out')) return null;
  const { title, detail } = verifyFailureExplanation(verify);
  const failedCase = verify.resultSummary?.failedCase;
  return <div role="alert" className={verifyStyles.plainAlert}>
    <InlineNotice tone={verify.status === 'timed_out' ? 'warning' : 'danger'} title={`${title}.`}>
      {detail}
      {failedCase && <> Failing testcase: <code>{`#${failedCase.caseNumber}`}</code>
        {failedCase.durationMs !== undefined ? ` (${failedCase.durationMs} ms)` : ''}.</>}
      {' '}The problem cannot be published until verification passes.
    </InlineNotice>
  </div>;
}

function JobsSection() {
  const { model } = useOutletContext<WorkspaceContext>();
  return <section className={styles.authoring}>
    <JobHistory jobs={model.jobs} onError={model.onError} />
  </section>;
}

/** The AI Docs reference page, embedded as the last workspace nav entry. */
function AiDocsSection() {
  return <AiDocs embedded />;
}
