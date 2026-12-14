import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { Link, Navigate, useLocation, useParams } from 'react-router-dom';
import { CaretLeft, CaretRight, CheckCircle } from '@phosphor-icons/react';
import {
  Button, DifficultyBadge, EmptyState, InlineError, PageHeader, ProgressBar, StatusBadge, StatusMark, TestcaseStrip,
  useToast, type VerdictTone,
} from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { LEARN } from '../../config/constants';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import learnService from '../../services/learnService';
import { useRecordRecent } from '../../features/spotlight/useRecordRecent';
import { markSearchIndexStale } from '../../features/spotlight/useSearchIndex';
import LessonContent from '../../features/learn/LessonContent';
import { LEARN_PATH, lessonPath, problemPath, trackPath } from '../../features/learn/paths';
import { useLearnData } from '../../features/learn/useLearnData';
import type { LearnLessonProblem, LearnLessonResponse, LessonTocEntry } from '../../types';
import styles from '../../features/learn/Learn.module.css';

const loadLesson = (slug: string): Promise<LearnLessonResponse> => learnService.getLesson(slug);
const peekLesson = (slug: string): LearnLessonResponse | undefined => learnService.getLesson.peek(slug);

const ROLE_LABELS: Record<LearnLessonProblem['role'], string> = { example: 'Example', practice: 'Practice', challenge: 'Challenge' };
const STATUS_LABELS: Record<NonNullable<LearnLessonProblem['status']>, string> = { solved: 'Solved', attempted: 'Attempted', not_tried: 'Not tried' };
const UPDATED = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

const markTone = (problem: LearnLessonProblem): VerdictTone =>
  problem.status === 'solved' ? 'pass' : problem.status === 'attempted' ? 'fail' : 'none';

/** The section a `#id` hash names, or null. Ids may be Thai, so the hash is percent-encoded. */
const sectionFromHash = (hash: string): string | null => {
  if (hash.length < 2) return null;
  try {
    return decodeURIComponent(hash.slice(1));
  } catch {
    return null;
  }
};

/**
 * The problems a lesson's counts include, by the track page's rule: staff count
 * every problem, everyone else only the ones they can open.
 */
const countedProblems = (problems: LearnLessonProblem[], isStaff: boolean): LearnLessonProblem[] => (
  isStaff ? problems : problems.filter((p) => p.available)
);

/** "No problems", "1 problem", "3 problems": the track page's wording. */
const problemCountLabel = (count: number): string => (
  count === 0 ? 'No problems' : `${count} ${count === 1 ? 'problem' : 'problems'}`
);

/**
 * True when the learner has solved every example and practice problem they can
 * open here (challenges are optional). Only a nudge: completion stays a choice.
 */
const solvedEveryProblem = (problems: LearnLessonProblem[]): boolean => {
  const required = problems.filter((p) => p.available && p.role !== 'challenge');
  return required.length > 0 && required.every((p) => p.status === 'solved');
};

/**
 * "On this page": a list in the sticky rail on wide screens; above the text on
 * narrow ones (<= 1100px) it is a collapsed disclosure, so a long TOC does not
 * push the lesson down. Choosing a section writes its id to the URL hash, and a
 * link that carries one opens at that section once the lesson has rendered.
 */
function LessonToc({ toc }: { toc: LessonTocEntry[] }) {
  const [active, setActive] = useState<string | null>(null);
  const compact = useMediaQuery(LEARN.COMPACT_QUERY);
  const disclosure = useRef<HTMLDetailsElement>(null);
  const { hash } = useLocation();

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return undefined;
    const headings = toc.map((entry) => document.getElementById(entry.id)).filter((h): h is HTMLElement => h !== null);
    if (headings.length === 0) return undefined;
    const observer = new IntersectionObserver((entries) => {
      const topmost = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      if (topmost) setActive(topmost.target.id);
    }, { rootMargin: '0px 0px -70% 0px' });
    headings.forEach((heading) => observer.observe(heading));
    return () => observer.disconnect();
  }, [toc]);

  // The lesson body renders in the same commit as this list, so the heading exists by now.
  useEffect(() => {
    const id = sectionFromHash(hash);
    if (id && toc.some((entry) => entry.id === id)) document.getElementById(id)?.scrollIntoView?.({ block: 'start' });
  }, [toc, hash]);

  const current = toc.some((entry) => entry.id === active) ? active : toc[0]?.id;
  const jump = (event: MouseEvent<HTMLAnchorElement>, id: string) => {
    const target = document.getElementById(id);
    if (!target) return;
    event.preventDefault();
    target.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    // Shareable without a navigation: the router's own history state is kept as it is.
    window.history.replaceState(window.history.state, '', `#${encodeURIComponent(id)}`);
    if (disclosure.current) disclosure.current.open = false;
    setActive(id);
  };

  const list = (
    <ul className={styles.toc}>
      {toc.map((entry) => (
        <li key={entry.id}>
          <a
            href={`#${encodeURIComponent(entry.id)}`}
            onClick={(event) => jump(event, entry.id)}
            aria-current={entry.id === current ? 'location' : undefined}
            className={[styles.tocLink, entry.level === 3 ? styles.tocNested : '', entry.id === current ? styles.tocActive : ''].filter(Boolean).join(' ')}
          >
            {entry.text}
          </a>
        </li>
      ))}
    </ul>
  );

  if (compact) {
    return (
      <details ref={disclosure} className={styles.tocDisclosure}>
        <summary className={styles.tocSummary}>{`On this page · ${toc.length}`}</summary>
        <nav aria-label="On this page">{list}</nav>
      </details>
    );
  }
  return (
    <nav aria-label="On this page">
      <h2 className={styles.sectionLabel}>On this page</h2>
      {list}
    </nav>
  );
}

function PracticeTable({ problems, isStaff }: { problems: LearnLessonProblem[]; isStaff: boolean }) {
  const counted = countedProblems(problems, isStaff);
  const solved = counted.filter((p) => p.status === 'solved').length;
  const signedIn = problems.some((p) => p.status !== null);
  return (
    <section aria-labelledby="lesson_practice" className={styles.module}>
      <div className={styles.practiceHead}>
        <h2 id="lesson_practice" className={styles.practiceTitle}>Practice problems</h2>
        {signedIn && counted.length > 0 && <span className={styles.practiceCount}>{`Solved ${solved} / ${counted.length}`}</span>}
      </div>
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col" className={styles.markCell}><span className={styles.srOnly}>Status</span></th>
              <th scope="col">ID</th>
              <th scope="col">Problem</th>
              <th scope="col" className={styles.hideOnPhone}>Type</th>
              <th scope="col" className={styles.hideOnPhone}>Difficulty</th>
              <th scope="col">Best</th>
            </tr>
          </thead>
          <tbody>
            {problems.map((problem) => {
              const visibleToViewer = problem.available || (isStaff && problem.id);
              if (!visibleToViewer || !problem.id) {
                return (
                  <tr key={`unavailable-${problem.position}`} className={styles.unavailableRow}>
                    <td className={styles.markCell}><StatusMark tone="none" /></td>
                    <td className={styles.idCell}>—</td>
                    <td colSpan={4}>Problem unavailable <span className={styles.muted}>· hidden or part of a running contest</span></td>
                  </tr>
                );
              }
              const strip = (problem.caseStatuses ?? []).map((status) => ({ status }));
              return (
                <tr key={problem.id} className={problem.available ? undefined : styles.unavailableRow}>
                  <td className={styles.markCell}>
                    <StatusMark tone={markTone(problem)} />
                    {problem.status && <span className={styles.srOnly}>{STATUS_LABELS[problem.status]}</span>}
                  </td>
                  <td className={styles.idCell}>{problem.id}</td>
                  <td>
                    <Link to={problemPath(problem.id)} className={styles.problemLink}>{problem.title}</Link>
                    {!problem.available && (
                      <> <StatusBadge tone="warning" soft>{problem.unavailableReason === 'in_contest' ? 'In a contest' : 'Hidden'}</StatusBadge></>
                    )}
                    {/* Phones drop the Type column; the role stays visible as a chip under the title. */}
                    <span className={styles.roleChip} aria-hidden="true">
                      <StatusBadge tone={problem.role === 'challenge' ? 'warning' : 'neutral'} soft>{ROLE_LABELS[problem.role]}</StatusBadge>
                    </span>
                  </td>
                  <td className={styles.hideOnPhone}>
                    <StatusBadge tone={problem.role === 'challenge' ? 'warning' : 'neutral'} soft>{ROLE_LABELS[problem.role]}</StatusBadge>
                  </td>
                  <td className={styles.hideOnPhone}><DifficultyBadge difficulty={problem.difficulty} /></td>
                  <td className={styles.bestCell}>
                    {strip.length > 0 ? (
                      <span className={styles.best}><TestcaseStrip results={strip} />{problem.bestScore ?? 0}</span>
                    ) : <span className={styles.muted}>—</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** /learn/:trackSlug/:lessonSlug — one lesson, its practice problems, and completion. */
export default function LessonPage() {
  const { trackSlug = '', lessonSlug = '' } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const { data, loading, notFound, failed, reload, update } = useLearnData(lessonSlug, loadLesson, peekLesson);
  const [saving, setSaving] = useState(false);
  const isStaff = user?.role === 'admin' || user?.role === 'staff';
  useRecordRecent(data ? { kind: 'lesson', id: data.lesson.slug, title: data.lesson.title } : null);

  if (notFound) {
    return (
      <div className={styles.page}>
        <EmptyState title="Lesson not found" description={<Link to={LEARN_PATH}>Back to all lessons</Link>} />
      </div>
    );
  }
  if (failed) return <div className={styles.page}><InlineError message="Couldn't load this lesson." onRetry={reload} /></div>;
  if (loading || !data) return <div className={styles.page}><p className={styles.muted} aria-live="polite">Loading lesson…</p></div>;
  // A lesson that moved to another track keeps working from old links.
  if (data.track.slug !== trackSlug) return <Navigate to={lessonPath(data.track.slug, data.lesson.slug)} replace />;

  const { lesson, module, track } = data;
  const signedIn = lesson.completed !== null;
  const nudgeToComplete = signedIn && !lesson.completed && solvedEveryProblem(data.problems);
  const problemCount = countedProblems(data.problems, isStaff).length;

  const setCompleted = async (completed: boolean) => {
    const patch = (value: boolean) => (current: LearnLessonResponse): LearnLessonResponse => ({
      ...current,
      lesson: { ...current.lesson, completed: value },
      module: { ...current.module, completedCount: Math.max(0, (current.module.completedCount ?? 0) + (value ? 1 : -1)) },
    });
    setSaving(true);
    update(patch(completed));
    try {
      await learnService.setCompleted(lesson.slug, completed);
      // The Spotlight index carries each lesson's completion.
      markSearchIndexStale();
    } catch {
      update(patch(!completed));
      toast.show("Couldn't save your progress. Try again.", { tone: 'danger' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={styles.page}>
      <PageHeader
        breadcrumb={[{ label: 'Learn', to: LEARN_PATH }, { label: track.title, to: trackPath(track.slug) }, { label: module.title }]}
        title={lesson.title}
        meta={[`${lesson.minutes} min read`, problemCountLabel(problemCount), `Updated ${UPDATED.format(new Date(lesson.updatedAt))}`].join(' · ')}
        actions={lesson.completed ? (
          <span className={styles.done}><CheckCircle size={16} weight="fill" aria-hidden="true" />Completed</span>
        ) : undefined}
      />

      <div className={styles.lessonLayout}>
        <article className={styles.lessonMain} aria-label={lesson.title}>
          {nudgeToComplete && (
            <div className={styles.nudge}>
              <CheckCircle size={18} weight="fill" aria-hidden="true" className={styles.nudgeIcon} />
              <p className={styles.nudgeText}>You solved every problem here — mark this lesson complete?</p>
              <Button size="compact" loading={saving} loadingLabel="Saving…" onClick={() => { void setCompleted(true); }}>
                Mark complete
              </Button>
            </div>
          )}
          <LessonContent lessonSlug={lesson.slug} html={lesson.html} problems={data.problems} />
          {data.problems.length > 0 && <PracticeTable problems={data.problems} isStaff={isStaff} />}

          <footer className={styles.footer}>
            {data.previous ? (
              <Link to={lessonPath(track.slug, data.previous.slug)} className={styles.navLink} aria-label={`Previous lesson: ${data.previous.title}`}>
                <CaretLeft size={14} aria-hidden="true" /><span>{data.previous.title}</span>
              </Link>
            ) : <span />}
            <span className={styles.footerSpacer} />
            {signedIn ? (
              <Button
                variant={lesson.completed ? 'secondary' : 'primary'}
                loading={saving}
                loadingLabel="Saving…"
                onClick={() => { void setCompleted(!lesson.completed); }}
              >
                {lesson.completed ? 'Mark as not completed' : 'Mark as completed'}
              </Button>
            ) : (
              <Link to={`/login?returnTo=${encodeURIComponent(lessonPath(track.slug, lesson.slug))}`} className={styles.navLink}>
                <span>Log in to save progress</span>
              </Link>
            )}
            <span className={styles.footerSpacer} />
            {data.next ? (
              <Link to={lessonPath(track.slug, data.next.slug)} className={styles.navLink} aria-label={`Next lesson: ${data.next.title}`}>
                <span>{data.next.title}</span><CaretRight size={14} aria-hidden="true" />
              </Link>
            ) : <span />}
          </footer>
        </article>

        <aside className={styles.rail}>
          {lesson.toc.length > 0 && <LessonToc toc={lesson.toc} />}
          <div className={styles.railModule}>
            <hr className={styles.divider} />
            <h2 className={styles.sectionLabel}>This module</h2>
            <p className={styles.railModuleTitle}><Link to={trackPath(track.slug)} className={styles.railLesson}>{module.title}</Link></p>
            {module.completedCount !== null && (
              <div className={styles.railModuleProgress}>
                <ProgressBar value={module.completedCount} max={module.lessonCount} label={`${module.title} progress`} />
                <p className={styles.muted}>{`${module.completedCount} / ${module.lessonCount} completed`}</p>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
