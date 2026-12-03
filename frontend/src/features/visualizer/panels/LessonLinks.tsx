import { ArrowRight } from '@phosphor-icons/react';
import { Link, useNavigate } from 'react-router-dom';
import { ActionMenu, DifficultyBadge, type ActionMenuItem } from '../../../components/ui';
import { useAuth } from '../../../context/AuthContext';
import { problemPath } from '../../learn/lessonHtml';
import { useLessonLinks } from '../useLessonLinks';
import styles from './Panels.module.css';

const REASON = { hidden: 'Hidden', in_contest: 'In a contest' } as const;

/** "Lesson: <title>" and a "Practice (n)" menu, or nothing when the lesson cannot be loaded. */
export function LessonLinks({ lessonSlug }: { lessonSlug: string | null }) {
  const { lesson, problems } = useLessonLinks(lessonSlug);
  const { user } = useAuth();
  const navigate = useNavigate();
  const isStaff = user?.role === 'admin' || user?.role === 'staff';

  const available = problems.filter((p) => p.available && p.id);
  const items: ActionMenuItem[] = problems
    .filter((p) => p.id && p.title && (p.available || isStaff))
    .map((p) => {
      const reason = p.available ? null : REASON[p.unavailableReason ?? 'hidden'];
      return {
        key: p.id as string,
        label: p.title as string,
        content: (
          <span className={styles.practiceItem}>
            <span>{p.title}</span>
            {reason ? <span className={styles.practiceReason}>{reason}</span> : <DifficultyBadge difficulty={p.difficulty} />}
          </span>
        ),
        disabled: !p.available,
        title: reason ?? undefined,
        onClick: () => navigate(problemPath(p.id as string)),
      };
    });

  if (!lesson) return null;
  return (
    <div className={styles.lessonLinks}>
      <Link to={lesson.path} className={styles.lessonLink}>
        Lesson: {lesson.title}
        <ArrowRight size={14} aria-hidden="true" />
      </Link>
      {items.length > 0 && (
        <ActionMenu
          label={`Practice (${available.length})`}
          trigger="text"
          triggerContent={`Practice (${available.length})`}
          items={items}
        />
      )}
    </div>
  );
}
