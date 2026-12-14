import { useEffect, useState } from 'react';
import { lessonPath } from '../learn/paths';
import learnService from '../../services/learnService';
import type { LearnLessonProblem } from '../../types/learn';

export interface LessonLinks {
  lesson: { title: string; path: string } | null;
  problems: LearnLessonProblem[];
}

const NONE: LessonLinks = { lesson: null, problems: [] };

/** The linked lesson's title, URL and problems. Any failure (hidden track, guest, network) yields no links. */
export function useLessonLinks(lessonSlug: string | null): LessonLinks {
  const [loaded, setLoaded] = useState<{ slug: string; links: LessonLinks } | null>(null);

  useEffect(() => {
    if (!lessonSlug) return undefined;
    let cancelled = false;
    learnService.getLessonLinks(lessonSlug).then(
      (data) => {
        if (cancelled) return;
        setLoaded({
          slug: lessonSlug,
          links: {
            lesson: { title: data.lesson.title, path: lessonPath(data.track.slug, data.lesson.slug) },
            problems: data.problems ?? [],
          },
        });
      },
      () => {
        if (!cancelled) setLoaded({ slug: lessonSlug, links: NONE });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [lessonSlug]);

  return loaded && loaded.slug === lessonSlug ? loaded.links : NONE;
}
