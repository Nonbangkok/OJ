import type { ReactNode } from 'react';
import { Command } from 'cmdk';
import { BookOpen, Check, FlagCheckered, Graph, ListChecks, PaperPlaneTilt, User } from '@phosphor-icons/react';
import { StatusBadge, StatusMark, VerdictText } from '../../components/ui';
import { formatTimeAgo } from '../../utils/formatters';
import type {
  HomeContinue, SearchIndexContest, SearchIndexLesson, SearchIndexProblem, SearchIndexSubmission,
} from '../../types';
import type { SpotlightVisualizer } from './useVisualizers';
import styles from '../../components/shell/CommandPalette.module.css';

type Select = () => void;

const CONTEST_STATUS_LABEL: Record<string, string> = {
  scheduled: 'Upcoming',
  running: 'Running',
  finishing: 'Finished',
  finished: 'Finished',
};

/** The title with each matched range in a bold `<mark>`. */
export function Highlight({ text, ranges = [] }: { text: string; ranges?: [number, number][] }) {
  const parts: ReactNode[] = [];
  let at = 0;
  ranges.forEach(([start, end]) => {
    if (start > at) parts.push(text.slice(at, start));
    parts.push(<mark key={start}>{text.slice(start, end)}</mark>);
    at = end;
  });
  if (at < text.length) parts.push(text.slice(at));
  return <span className={styles.title}>{parts}</span>;
}

/** Everything right of the title. Wraps under the title when the row is too narrow for both. */
function Aside({ children }: { children: ReactNode }) {
  return <span className={styles.aside}>{children}</span>;
}

function ProblemStatus({ status }: { status: SearchIndexProblem['status'] }) {
  if (!status) return null;
  return (
    <span className={styles.meta}>
      <StatusMark tone={status === 'solved' ? 'pass' : 'fail'} size={12} />
      {status === 'solved' ? 'Solved' : 'Attempted'}
    </span>
  );
}

export function ProblemItem({ problem, ranges, value, onSelect }: {
  problem: SearchIndexProblem; ranges?: [number, number][]; value: string; onSelect: Select;
}) {
  return (
    <Command.Item value={value} onSelect={onSelect} className={styles.item}>
      <ListChecks size={16} aria-hidden="true" />
      <Highlight text={problem.title} ranges={ranges} />
      <Aside>
        <span className={styles.mono}>{problem.id}</span>
        <ProblemStatus status={problem.status} />
        {problem.hidden && <StatusBadge tone="warning" soft>Hidden</StatusBadge>}
      </Aside>
    </Command.Item>
  );
}

export function LessonItem({ lesson, ranges, value, onSelect }: {
  lesson: SearchIndexLesson; ranges?: [number, number][]; value: string; onSelect: Select;
}) {
  return (
    <Command.Item value={value} onSelect={onSelect} className={styles.item}>
      <BookOpen size={16} aria-hidden="true" />
      <Highlight text={lesson.title} ranges={ranges} />
      <Aside>
        <span className={styles.meta}>
          {lesson.completed && (
            <>
              <Check size={12} weight="bold" aria-hidden="true" className={styles.done} />
              <span className={styles.srOnly}>Completed</span>
            </>
          )}
          Lesson · {lesson.trackTitle}
        </span>
      </Aside>
    </Command.Item>
  );
}

export function ContestItem({ contest, ranges, value, onSelect }: {
  contest: SearchIndexContest; ranges?: [number, number][]; value: string; onSelect: Select;
}) {
  return (
    <Command.Item value={value} onSelect={onSelect} className={styles.item}>
      <FlagCheckered size={16} aria-hidden="true" />
      <Highlight text={contest.title} ranges={ranges} />
      <Aside><span className={styles.meta}>{CONTEST_STATUS_LABEL[contest.status] ?? 'Contest'}</span></Aside>
    </Command.Item>
  );
}

export function VisualizerItem({ visualizer, ranges, value, onSelect }: {
  visualizer: SpotlightVisualizer; ranges?: [number, number][]; value: string; onSelect: Select;
}) {
  return (
    <Command.Item value={value} onSelect={onSelect} className={styles.item}>
      <Graph size={16} aria-hidden="true" />
      <Highlight text={visualizer.name} ranges={ranges} />
      <Aside><span className={styles.meta}>Visualization · {visualizer.nameTh}</span></Aside>
    </Command.Item>
  );
}

/** `labelled` adds a "Person" kind label, for groups that mix kinds (Recently opened). */
export function PersonItem({ username, value, labelled = false, onSelect }: {
  username: string; value: string; labelled?: boolean; onSelect: Select;
}) {
  return (
    <Command.Item value={value} onSelect={onSelect} className={styles.item}>
      <User size={16} aria-hidden="true" />
      <span className={styles.title}>{username}</span>
      {labelled && <Aside><span className={styles.meta}>Person</span></Aside>}
    </Command.Item>
  );
}

export function ContinueItem({ problem, onSelect }: { problem: HomeContinue; onSelect: Select }) {
  return (
    <Command.Item value={`continue-${problem.id}`} onSelect={onSelect} className={styles.item}>
      <ListChecks size={16} aria-hidden="true" />
      <span className={styles.title}>{problem.title}</span>
      <Aside>
        <span className={styles.mono}>{problem.id}</span>
        <span className={styles.meta}>
          Attempted · {problem.bestScore}/100 · {formatTimeAgo(problem.lastTriedAt)}
        </span>
      </Aside>
    </Command.Item>
  );
}

export function SubmissionItem({ submission, onSelect }: { submission: SearchIndexSubmission; onSelect: Select }) {
  return (
    <Command.Item value={`submission-${submission.id}`} onSelect={onSelect} className={styles.item}>
      <PaperPlaneTilt size={16} aria-hidden="true" />
      <span className={styles.mono}>#{submission.id}</span>
      <span className={`${styles.title} ${styles.mono}`}>{submission.problemId}</span>
      <Aside>
        <span className={styles.meta}>
          <VerdictText status={submission.status} />
          {submission.score !== null && <>{' · '}<span className={styles.mono}>{submission.score}</span></>}
        </span>
        <span className={styles.meta}>{formatTimeAgo(submission.submittedAt)}</span>
      </Aside>
    </Command.Item>
  );
}
