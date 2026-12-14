import { Fragment } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen } from '@phosphor-icons/react';
import learnService from '../../services/learnService';
import type { LearnProblemLesson } from '../../types';
import { lessonPath } from './paths';
import { useLearnData } from './useLearnData';
import styles from './ProblemLessonLinks.module.css';

const loadProblemLessons = (problemId: string): Promise<LearnProblemLesson[]> => learnService.getProblemLessons(problemId);
const peekProblemLessons = (problemId: string): LearnProblemLesson[] | undefined => learnService.getProblemLessons.peek(problemId);

/**
 * "Learn: <lesson>" in a problem page's meta line — the way back to the
 * lessons that use the problem. Renders nothing while loading, on error, or
 * when no lesson (that the viewer may see) uses it.
 */
export default function ProblemLessonLinks({ problemId }: { problemId: string }) {
  const { data } = useLearnData(problemId, loadProblemLessons, peekProblemLessons);
  if (!data || data.length === 0) return null;
  return (
    <span className={styles.lessons}>
      <BookOpen size={14} aria-hidden="true" className={styles.icon} />
      <span>Learn:</span>
      {data.map((lesson, index) => (
        <Fragment key={lesson.lessonSlug}>
          {index > 0 && <span aria-hidden="true">·</span>}
          <Link
            to={lessonPath(lesson.trackSlug, lesson.lessonSlug)}
            className={styles.link}
            title={`${lesson.trackTitle} › ${lesson.lessonTitle}`}
          >
            {lesson.lessonTitle}
          </Link>
        </Fragment>
      ))}
    </span>
  );
}
