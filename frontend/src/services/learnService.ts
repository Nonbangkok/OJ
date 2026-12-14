import api from './api';
import { warmable, warmGet } from './readCache';

import type {
  LearnLessonLinksResponse,
  LearnLessonResponse,
  LearnProblemLesson,
  LearnProblemLessonsResponse,
  LearnTrackResponse,
  LearnTracksResponse,
  LessonProgressResponse,
} from '../types';

const LESSON_ASSET_PLACEHOLDER = '{{ASSET_BASE}}';

/** URL prefix of a lesson's images (the lesson HTML stores `{{ASSET_BASE}}/<name>`). */
export const lessonAssetBase = (lessonSlug: string): string =>
  `${api.defaults.baseURL ?? ''}/learn/lessons/${encodeURIComponent(lessonSlug)}/assets`;

/** Point the stored lesson HTML's image placeholders at this lesson's asset route. */
export const resolveLessonAssets = (html: string, lessonSlug: string): string =>
  html.split(LESSON_ASSET_PLACEHOLDER).join(lessonAssetBase(lessonSlug));

/** How long a learn page's last response stays available for an instant re-open (it is always refreshed). */
const KEEP_MS = 5 * 60_000;

const learnService = {
  /** Visible tracks with progress counts, plus the next lesson to continue (signed in). */
  getTracks: warmable(
    (_args: [], options): Promise<LearnTracksResponse> => warmGet<LearnTracksResponse>('/learn/tracks', options),
    () => '',
    { keepMs: KEEP_MS },
  ),

  getTrack: warmable(
    ([trackSlug]: [string], options): Promise<LearnTrackResponse> =>
      warmGet<LearnTrackResponse>(`/learn/tracks/${encodeURIComponent(trackSlug)}`, options),
    (trackSlug) => trackSlug,
    { keepMs: KEEP_MS },
  ),

  getLesson: warmable(
    ([lessonSlug]: [string], options): Promise<LearnLessonResponse> =>
      warmGet<LearnLessonResponse>(`/learn/lessons/${encodeURIComponent(lessonSlug)}`, options),
    (lessonSlug) => lessonSlug,
    { keepMs: KEEP_MS },
  ),

  /** A lesson's title, track and problem list without its body (the visualizer's links). */
  getLessonLinks: warmable(
    ([lessonSlug]: [string], options): Promise<LearnLessonLinksResponse> =>
      warmGet<LearnLessonLinksResponse>(`/learn/lessons/${encodeURIComponent(lessonSlug)}/links`, options),
    (lessonSlug) => lessonSlug,
    { keepMs: KEEP_MS },
  ),

  /** Lessons that use a problem, in curriculum order (empty when none, or when the viewer may not open it). */
  getProblemLessons: warmable(
    async ([problemId]: [string], options): Promise<LearnProblemLesson[]> =>
      (await warmGet<LearnProblemLessonsResponse>(`/learn/problems/${encodeURIComponent(problemId)}/lessons`, options)).lessons,
    (problemId) => problemId,
    { keepMs: KEEP_MS },
  ),

  setCompleted: async (lessonSlug: string, completed: boolean): Promise<LessonProgressResponse> => {
    const response = await api.put<LessonProgressResponse>(
      `/learn/lessons/${encodeURIComponent(lessonSlug)}/progress`,
      { completed },
    );
    // Progress shows on every learn page: drop what is held so none reopens stale.
    learnService.getTracks.clear();
    learnService.getTrack.clear();
    learnService.getLesson.clear();
    return response.data;
  },
};

export default learnService;
