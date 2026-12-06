/**
 * Frontend Constants — tunable UI timing (polling intervals, message
 * timeouts, editor defaults). Domain values that mirror the backend
 * (roles, submission statuses, app limits) live in utils/constants.ts.
 */

export const POLLING_INTERVALS = {
  CONTEST_GUARD: 15000,
  SCOREBOARD: 30000,
  SUBMISSIONS: 2500,
  BATCH_PROCESS: 2000,
} as const;

/**
 * Realtime (SSE) tuning. While the EventSource stream is healthy, interval
 * polling is only a slow safety net; if the stream dies for good
 * (readyState === CLOSED — e.g. auth failure or server error), the hooks
 * revert to their original fast intervals.
 */
export const REALTIME = {
  SUBMISSIONS_FALLBACK_POLL_MS: 30000,
  SCOREBOARD_FALLBACK_POLL_MS: 5 * 60 * 1000,
  /** Scoreboard poll while the realtime stream is down (matches the pre-SSE value). */
  SCOREBOARD_POLL_WHEN_STREAM_DOWN_MS: POLLING_INTERVALS.SCOREBOARD,
} as const;

/**
 * Settings -> Replace database progress polling (A2-07). A failed poll is
 * retried after INTERVAL_MS × (failures + 1); after MAX_CONSECUTIVE_FAILURES
 * in a row the dialog stops waiting and reports the lost contact.
 */
export const IMPORT_PROGRESS_POLLING = {
  INTERVAL_MS: 3000,
  MAX_CONSECUTIVE_FAILURES: 3,
} as const;

export const UI_TIMEOUTS = {
  SUCCESS_MESSAGE_SHORT: 3000,
  SUCCESS_MESSAGE_LONG: 5000,
  COPY_CLIPBOARD: 2000,
  MODAL_CHECK: 50,
} as const;

export const UI_CONFIG = {
  DEFAULT_EDITOR_FONT_SIZE: 16,
} as const;

/**
 * Problems page incremental loading. PAGE_SIZE is the server-side batch
 * ("Show More" fetches exactly this many problems); SEARCH_DEBOUNCE_MS
 * throttles the server-side search so typing does not spam requests.
 */
export const PROBLEMS_PAGE = {
  PAGE_SIZE: 20,
  SEARCH_DEBOUNCE_MS: 300,
} as const;

/**
 * Difficulty chip choices on the Problems page. A band's value is
 * "<min>-<max>" and maps onto the difficultyMin/difficultyMax URL params.
 */
export const DIFFICULTY_BANDS: readonly { value: string; label: string; min: number; max: number }[] = [
  // Ratings step by 100 and the API accepts only multiples of 100 as bounds,
  // so each band ends on the last rating it contains (…–1100, not …–1199).
  { value: '800-1100', label: '800–1100', min: 800, max: 1100 },
  { value: '1200-1500', label: '1200–1500', min: 1200, max: 1500 },
  { value: '1600-1900', label: '1600–1900', min: 1600, max: 1900 },
  { value: '2000-2300', label: '2000–2300', min: 2000, max: 2300 },
  { value: '2400-3500', label: '2400+', min: 2400, max: 3500 },
];

/**
 * Admin problem management incremental loading. PAGE_SIZE is the
 * server-side batch ("Show More" fetches exactly this many problems) and
 * matches ADMIN_PROBLEM_LIST_CONFIG.DEFAULT_LIMIT on the backend;
 * SEARCH_DEBOUNCE_MS throttles the server-side search.
 */
export const ADMIN_PROBLEMS_PAGE = {
  PAGE_SIZE: 25,
  SEARCH_DEBOUNCE_MS: 300,
} as const;

/** Admin batch user creation; mirrors USER_VALIDATION.BATCH_MAX_COUNT on the backend. */
export const ADMIN_USERS = {
  BATCH_MAX_COUNT: 100,
} as const;

/** Spotlight (⌘K) palette: index freshness, recent-list cap, people-search debounce. */
export const SPOTLIGHT = {
  INDEX_STALE_MS: 60_000,
  RECENT_MAX: 8,
  PEOPLE_DEBOUNCE_MS: 200,
} as const;

/** Algorithm visualizer: trace size cap, autoplay base interval (ms at 1x), speed choices, variable-panel array preview length. */
export const VISUALIZER = {
  MAX_STEPS: 5000,
  BASE_STEP_MS: 800,
  SPEEDS: [0.5, 1, 2, 4],
  /** Cells an array, queue, stack, deque or pairs variable draws before "+k more". */
  VAR_ARRAY_PREVIEW: 24,
  /** Rows and columns a matrix variable draws before "+k more". */
  VAR_MATRIX_PREVIEW: 12,
  /** Matches the viewer's phone layout (Viewer.module.css): the canvas height follows its content there. */
  PHONE_QUERY: '(max-width: 767px)',
  /**
   * Canvas scale (`--viz-scale`, features/visualizer/motion): clamp(1, min(width / SCALE_BASE_WIDTH,
   * height / SCALE_BASE_HEIGHT), SCALE_MAX) in the medium and wide layouts, clamp(1, width /
   * PHONE_SCALE_BASE_WIDTH, PHONE_SCALE_MAX) on phones.
   */
  SCALE_BASE_WIDTH: 520,
  SCALE_BASE_HEIGHT: 360,
  SCALE_MAX: 2.25,
  PHONE_SCALE_BASE_WIDTH: 360,
  PHONE_SCALE_MAX: 1.25,
  /**
   * Canvas text roles (features/visualizer/motion, `data-viz-text`; the CSS in MotionLayer.module.css mirrors these):
   * a value (text inside a shape) grows with its drawing up to TEXT_MAX_PX; a label (attached to the drawing: an index,
   * a pointer, an axis, a readout) grows with it up to TEXT_LABEL_MAX_PX; a note (a caption or a legend) is always
   * TEXT_NOTE_PX. A drawing shrinks no further than TEXT_MIN_PX for its smallest scaled text, then the canvas scrolls.
   */
  TEXT_MIN_PX: 11,
  TEXT_MAX_PX: 26,
  TEXT_LABEL_MAX_PX: 16,
  TEXT_NOTE_PX: 13,
  /** Step motion lasts min(MOTION_MAX_MS, MOTION_STEP_FRACTION x BASE_STEP_MS / speed). */
  MOTION_MAX_MS: 320,
  MOTION_STEP_FRACTION: 0.45,
  MOTION_EASING: 'cubic-bezier(0.2, 0, 0, 1)',
  /** Entering items fade and grow in from this scale; a changed value pulses once to MOTION_PULSE_SCALE. */
  MOTION_ENTER_SCALE: 0.85,
  MOTION_PULSE_SCALE: 1.15,
  /** The narration box is as tall as the longest of this many narrations of the trace (by length), on every step. */
  NARRATION_SIZERS: 4,
  /**
   * Wide layout splitter (CodeSplitter): the code column may be dragged between CODE_MIN_PX and what leaves the stage
   * STAGE_MIN_PX (Viewer.module.css's minmax(26rem, 1fr)); arrows move it CODE_STEP_PX. The chosen width is kept in
   * localStorage under CODE_WIDTH_KEY; double-click forgets it, and the column fits the code again.
   */
  CODE_MIN_PX: 288,
  STAGE_MIN_PX: 416,
  SPLITTER_PX: 16,
  CODE_STEP_PX: 32,
  CODE_WIDTH_KEY: 'oj.visualizer.codeWidth',
  /**
   * Step sound (stepSound.ts): every step change plays a synthesized tick of TICK_MS, TICK_HZ forward and TICK_BACK_HZ
   * back, at TICK_GAIN; a slider drag ticks at most once every TICK_MIN_GAP_MS. Turning it off is kept under SOUND_KEY.
   */
  SOUND_KEY: 'oj.visualizer.sound',
  TICK_HZ: 2000,
  TICK_BACK_HZ: 1500,
  TICK_GAIN: 0.12,
  TICK_MS: 45,
  TICK_MIN_GAP_MS: 40,
} as const;

/**
 * Learn pages. COMPACT_QUERY must match the `max-width: 1100px` block in
 * features/learn/Learn.module.css: below it the lesson's rail moves above the
 * text and "On this page" becomes a collapsed disclosure.
 */
export const LEARN = {
  COMPACT_QUERY: '(max-width: 1100px)',
} as const;
