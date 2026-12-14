/**
 * Backend Constants
 */

export const USER_ROLES = {
    ADMIN: 'admin',
    STAFF: 'staff',
    USER: 'user',
} as const;

export const CONTEST_STATUS = {
    SCHEDULED: 'scheduled',
    RUNNING: 'running',
    FINISHING: 'finishing',
    FINISHED: 'finished',
} as const;

export const SUBMISSION_STATUS = {
    PENDING: 'Pending',
    COMPILING: 'Compiling',
    COMPILATION_ERROR: 'Compilation Error',
    RUNNING: 'Running',
    ACCEPTED: 'Accepted',
    WRONG_ANSWER: 'Wrong Answer',
    TIME_LIMIT_EXCEEDED: 'Time Limit Exceeded',
    MEMORY_LIMIT_EXCEEDED: 'Memory Limit Exceeded',
    RUNTIME_ERROR: 'Runtime Error',
    SYSTEM_ERROR: 'System Error',
    SKIPPED: 'Skipped',
} as const;

export const UPLOAD_STATUS = {
    ADDED: 'added',
    SKIPPED: 'skipped',
} as const;

export const USER_VALIDATION = {
    MIN_USERNAME_LENGTH: 3,
    MIN_PASSWORD_LENGTH: 8,
    BATCH_MAX_COUNT: 100,
    RANDOM_PASSWORD_LENGTH: 16,
} as const;

export const PROBLEM_VALIDATION = {
    MIN_TITLE_LENGTH: 1,
    MIN_AUTHOR_LENGTH: 1,
    MAX_CATEGORY_LENGTH: 50,
    MIN_TIME_LIMIT_MS: 100,
    MIN_MEMORY_LIMIT_MB: 1,
} as const;

/** The closed set of problem categories. Problems may also be uncategorized (null). */
export const PROBLEM_CATEGORIES = [
    'Dynamic Programming',
    'Greedy',
    'Graph',
    'Tree',
    'Data Structures',
    'String',
    'Math',
    'Geometry',
    'Divide and Conquer',
    'Binary Search',
    'Constructive',
    'Bitmasks',
    'Sorting',
    '2D-Grid',
    'Implementation',
    'Other',
] as const;
export type ProblemCategory = (typeof PROBLEM_CATEGORIES)[number];

/** Problem difficulty lives on a Codeforces-like numeric scale. */
export const PROBLEM_DIFFICULTY_MIN = 800;
export const PROBLEM_DIFFICULTY_MAX = 3500;
export const PROBLEM_DIFFICULTY_STEP = 100;

/**
 * Heat-map band boundaries for difficulty display, expressed as data: the
 * first entry whose `max` covers the value wins. A null difficulty (Unrated)
 * maps to null — there is no band for it.
 */
export const PROBLEM_DIFFICULTY_BANDS: readonly { max: number; band: number }[] = [
  { max: 1100, band: 1 }, // 800–1100 green
  { max: 1600, band: 2 }, // 1200–1600 yellow
  { max: 2100, band: 3 }, // 1700–2100 orange
  { max: 2700, band: 4 }, // 2200–2700 red
  { max: 3500, band: 5 }, // 2800–3500 purple
];

/** Map a difficulty to its 1–5 display band; null (Unrated) → null. */
export function difficultyBand(difficulty: number | null): number | null {
  if (difficulty === null) return null;
  return PROBLEM_DIFFICULTY_BANDS.find(boundary => difficulty <= boundary.max)?.band ?? null;
}

export const SECURITY_CONFIG = {
    SALT_ROUNDS: 10,
    SESSION_MAX_AGE_MS: 24 * 60 * 60 * 1000, // 24 hours
    // A session's stored expiry is refreshed at most this often (utils/sessionTouchThrottle).
    SESSION_TOUCH_INTERVAL_MS: 5 * 60 * 1000,
} as const;

export const SUBMISSION_QUERY_CONFIG = {
    // Cap for the submissions list endpoints (main + contest views).
    LIST_LIMIT: 200,
    // A problem is counted as solved when the best score reaches the full
    // per-problem maximum of 100 points.
    FULL_PROBLEM_SCORE: 100,
    // Upper bound on rows included in one analytics CSV export.
    EXPORT_MAX_ROWS: 10000,
} as const;

/**
 * Admin user list pagination (ADMIN-008). The endpoint previously returned
 * the whole users table; the defaults keep the first page a single round
 * trip while bounding the response size.
 */
export const ADMIN_USER_LIST_CONFIG = {
    DEFAULT_LIMIT: 100,
    MAX_LIMIT: 500,
} as const;

/**
 * User-facing problem list (GET /problems-with-stats). The endpoint pages
 * through the visible standalone pool with keyset pagination; the defaults
 * keep one "Show More" batch a single round trip while bounding the
 * response size.
 */
export const PROBLEM_LIST_CONFIG = {
    DEFAULT_LIMIT: 20,
    MAX_LIMIT: 100,
} as const;

/**
 * Admin problem management list (GET /admin/problems). Same keyset
 * pagination contract as the public list, but over the full pool
 * (visible + hidden, contest-attached included). The default is one
 * screenful of table rows per "Show More" round trip.
 */
export const ADMIN_PROBLEM_LIST_CONFIG = {
    DEFAULT_LIMIT: 25,
    MAX_LIMIT: 100,
} as const;

/** Management tabs of the admin problem list (beside "all"). */
export const ADMIN_PROBLEM_VIEWS = ['attention', 'hidden', 'in_contest', 'header'] as const;
export type AdminProblemView = (typeof ADMIN_PROBLEM_VIEWS)[number];
/** Sortable columns of the admin problem list; id is the default (keyset paging). */
export const ADMIN_PROBLEM_SORTS = ['id', 'title', 'difficulty', 'tests'] as const;
export type AdminProblemSort = (typeof ADMIN_PROBLEM_SORTS)[number];

/**
 * Admin testcase viewer (GET /admin/problems/:id/testcases). The metadata
 * list stays cheap for any problem size (sizes computed in SQL, content
 * never fetched); a single case fetched with ?caseNumber= is truncated in
 * the API when either side exceeds MAX_CASE_BYTES, because shipping a full
 * 64MB testcase (the per-file upload cap) into a browser tab freezes it.
 * Truncated responses carry `truncated: true` plus the true sizes so the
 * UI can tell the admin exactly what was cut.
 */
export const TESTCASE_VIEWER_CONFIG = {
    // Per-side (input / output) truncation cap for single-case responses.
    MAX_CASE_BYTES: 1024 * 1024, // 1 MiB
} as const;

/**
 * Connection-pool tuning (DB-10). The default pg pool (max 10) has no
 * explicit budget against the judge pipeline + request load, and API queries
 * run with no statement timeout at all — a runaway query holds a pool slot
 * forever. MAX_CONNECTIONS covers the API (MAX_CONCURRENT_JUDGES judges only
 * touch the DB between testcase runs) plus migrations/admin jobs.
 * STATEMENT_TIMEOUT_MS is generous (heavy analytics UNIONs over both
 * submission pools take seconds, not minutes) — it is a backstop against
 * stuck queries, not a performance governor. Migrations run on a dedicated
 * pool without the timeout (see db.createMigrationsPool).
 */
export const DATABASE_POOL = {
    MAX_CONNECTIONS: 20,
    STATEMENT_TIMEOUT_MS: 60_000,
} as const;

/**
 * A2-03: Settings -> Replace database waits this long (per step) for an
 * in-progress contest-scheduler tick, the running judge tasks and an
 * in-progress authoring reconcile pass before it drops anything. Past the
 * bound the import fails with the live database untouched.
 */
export const DATABASE_IMPORT = {
    QUIESCE_TIMEOUT_MS: 120_000,
} as const;

/**
 * The local timezone day-bucketing is computed in (ANALYSIS-002/SCORE-006).
 * The contest scheduler runs on Asia/Bangkok; analytics and profile heatmaps
 * bucket on the same zone so a "day" means the same thing everywhere.
 */
export const ANALYTICS_TIMEZONE = 'Asia/Bangkok';

/** Rows per page of the global XP ranking (GET /scoreboard). */
export const RANKING_PAGE_SIZE = 50;

export const JUDGE_CONFIG = {
    EXEC_MAX_BUFFER: 50 * 1024 * 1024, // 50MB cap on one testcase run's stdout
    TIMEOUT_BUFFER_MS: 500,
    // Grace period after the wall-clock limit before a judge execution is
    // SIGKILLed outright (RUNNER-004). GNU `timeout` runs with `-k` using this
    // grace, and the Node-side kill escalation backs it up: a program that
    // ignores SIGTERM can no longer hold a judge slot indefinitely.
    KILL_GRACE_MS: 2000,
    TLE_EXIT_CODE: 124,
    // Exit-code base a POSIX shell (and time_wrapper) uses to report a child
    // that DIED FROM A SIGNAL: 128 + signal number. The wrapper reports the
    // program's death this way, so e.g. 137 = SIGKILL, 139 = SIGSEGV,
    // 152 = SIGXCPU (RLIMIT_CPU backstop).
    SIGNAL_EXIT_BASE: 128,
    SIGKILL: 9,
    SIGXCPU: 24,
    // time_wrapper telemetry tokens (see scripts/time_wrapper.c). The wrapper
    // writes them to its own fd (WRAPPER_TELEMETRY_FD), which the program
    // never inherits, and the judge parses time/memory from that fd ONLY:
    // stderr is shared with the program, so a token there is forgeable
    // (A4-04). WRAPPER_TELEMETRY_STRIP still removes look-alike tokens from
    // any stderr shown to submitters (JUDGE-001).
    WRAPPER_TIME_REPORT: /TIME_USED:([0-9.+]+)/,
    WRAPPER_MEM_REPORT: /MEM_USED:(\d+)/,
    WRAPPER_TELEMETRY_STRIP: /\s*TIME_USED:[0-9.+]+\s*MEM_USED:\d+\s*|\s*(?:TIME_USED:[0-9.+]+|MEM_USED:\d+)\s*/g,
    // The judge's run spawn: `timeout` + the wrapper, no shell, stdio
    // [stdin, stdout, stderr, telemetry]. The wrapper is also the per-uid
    // sweep helper (`--kill-uid`).
    TIME_WRAPPER_PATH: './scripts/time_wrapper',
    WRAPPER_TELEMETRY_FD: 3,
    WRAPPER_TELEMETRY_MAX_BYTES: 4 * 1024,
    // Program stderr kept in memory per run (the rest is drained, never
    // buffered), and the Runtime Error text stored from it, truncation
    // marker included (A9-04).
    RUN_STDERR_MAX_BYTES: 64 * 1024,
    RUNTIME_ERROR_OUTPUT_MAX_BYTES: 4 * 1024,
    // After the run's `timeout` process exits, how long to wait for its
    // stdio pipes to close before abandoning them.
    RUN_STDIO_DRAIN_GRACE_MS: 1000,
    // CPU-time slack (seconds) added on top of the wall-clock limit before the
    // in-process RLIMIT_CPU hard-kills the program. The `timeout` command still
    // owns wall-clock TLE detection; this is a defence-in-depth backstop against
    // busy-loops that the wall-clock timeout might race with.
    CPU_LIMIT_SLACK_S: 1,
    // RLIMIT_CPU is set with soft = hard, so reaching it SIGKILLs the program
    // (no SIGXCPU). A SIGKILL whose wrapper-measured CPU time is within this
    // many ms of the cap is that backstop, a TLE, not an OOM kill (MLE).
    CPU_LIMIT_EVIDENCE_TOLERANCE_MS: 100,
    // Absolute path of test(1), run as the sandbox identity to check that a
    // compile produced a required file (Java: classes/Main.class).
    FILE_TEST_PATH: '/usr/bin/test',
    // Address-space (RLIMIT_AS) headroom (MB) added to the problem's memory limit
    // so the runtime/loader/UBSan overhead does not trip the limit before the
    // program's own allocations do. Tune conservatively.
    MEMORY_LIMIT_SLACK_MB: 32,
    // Hardened compile step (g++) guards: a malicious/pathological source must
    // not be able to hang the single-threaded judge worker forever.
    COMPILE_TIMEOUT_MS: 10000, // 10s wall-clock cap on g++
    COMPILE_MAX_BUFFER: 10 * 1024 * 1024, // 10MB cap on compiler stdout/stderr
    // Minimal PATH handed to executed user code so it cannot inherit the
    // backend's secrets (DATABASE_URL/PGPASSWORD/SECRET_KEY) via getenv().
    SANDBOX_PATH: '/usr/bin:/bin',
    // Maximum number of submissions compiled/run concurrently; excess are queued.
    MAX_CONCURRENT_JUDGES: 1,
    // Poll interval for the contest-end judge drain (JUDGE-005): how often
    // the migration re-checks the per-contest in-flight judge count.
    DRAIN_POLL_INTERVAL_MS: 100,
    // How long one contest-end migration attempt waits for in-flight contest
    // judges to finish (JUDGE-005). Bounded so the scheduler tick can never
    // hang on a stuck judge; not drained by then, the migration is deferred
    // to the next tick (contestScheduler caps the deferrals).
    CONTEST_MIGRATION_DRAIN_TIMEOUT_MS: 30_000,
    // The same wait on every later attempt (a retry of a deferred or failed
    // migration). Kept short so a contest still waiting on its judges adds
    // only a few seconds to each one-minute scheduler tick: a tick that
    // overruns makes the next cron fire skip, which delays other contests'
    // start and end. The deferral budget is counted in ticks
    // (contestScheduler), so this does not shorten how long a contest may
    // wait for its judges.
    CONTEST_MIGRATION_RETRY_DRAIN_TIMEOUT_MS: 5_000,
    // --- Sandbox identities (RUNNER-003 / RUNNER-006) ---
    // Compiles and testcase runs of one submission share an identity (uid and
    // matching gid) drawn from this rotating pool, so no two LIVE submissions
    // share an identity. Distinct uids make RLIMIT_NPROC independent per
    // submission (one submission forking toward its cap cannot starve a
    // concurrent one), and identity-owned files/directories are private to
    // their submission. The pool must stay comfortably larger than
    // MAX_CONCURRENT_JUDGES.
    SANDBOX_UID_BASE: 60000,
    SANDBOX_UID_POOL_SIZE: 16,
    // By-construction workspace ownership (hotfix 2026-09): the container
    // backend runs with cap_drop ALL + only SETUID/SETGID — root there CANNOT
    // chown/chmod/remove files owned by the sandbox uid (no CAP_CHOWN /
    // CAP_FOWNER / CAP_DAC_OVERRIDE), which silently broke every compile after
    // the Phase 0 lockdown (chown failures were swallowed, leaving the source
    // root-owned 0600 that the uid-dropped g++ could not read). The fix: the
    // sandbox identity owns its workspace BY CONSTRUCTION — every workspace
    // operation (create/write/chmod/remove) runs as a uid-dropped child.
    // Parent dir mode: sticky + group/world write, NO world read (others
    // cannot list workspaces; owners reach their own by name).
    SANDBOX_PARENT_DIR_MODE: 0o1733,
    // Wall-clock/output caps for the uid-dropped workspace helper spawns.
    WORKSPACE_OP_TIMEOUT_MS: 5000,
    WORKSPACE_OP_MAX_BUFFER: 64 * 1024,
    // Per-uid process sweep (`time_wrapper --kill-uid`, A4-02): SIGKILLs
    // every process of a sandbox identity. Runs before an identity is handed
    // out, after the compile, after every testcase and at the end of the
    // pipeline; a sweep that still fails after SANDBOX_SWEEP_ATTEMPTS runs
    // quarantines the uid.
    SANDBOX_SWEEP_TIMEOUT_MS: 5000,
    SANDBOX_SWEEP_ATTEMPTS: 3,
    // Each pool identity X has its own sweeper uid
    // SANDBOX_SWEEPER_UID_BASE + (X - SANDBOX_UID_BASE), i.e. 61000..61015,
    // that nothing else ever runs as (it must not overlap the pool, nobody
    // 65534 or any other uid in use). The helper takes real = saved uid =
    // the sweeper uid and effective uid = X, so its kill(-1) reaches exactly
    // X's processes, and they cannot signal it back.
    SANDBOX_SWEEPER_UID_BASE: 61000,
    // How many identities one acquisition tries (each swept) before the
    // submission becomes a System Error.
    SANDBOX_ACQUIRE_CANDIDATES: 3,
    // A quarantined identity is swept again by the first acquisition at
    // least this long after its last failed sweep; once a sweep passes and
    // its leftovers are removed it rejoins the pool. When no clean identity
    // is free, a quarantined one is tried at once instead.
    SANDBOX_QUARANTINE_RETRY_MS: 60_000,
    // World-writable places outside the workspace a sandbox uid can still
    // reach (the image makes /tmp, /var/tmp and /run/lock 1755; /dev/shm
    // and /dev/mqueue are runtime mounts). After each submission every
    // top-level entry the uid owns here, or in the submissions root, is
    // removed as the uid (A9-05).
    SANDBOX_SHARED_SCRATCH_DIRS: ['/tmp', '/var/tmp', '/run/lock', '/dev/shm', '/dev/mqueue'],
    SANDBOX_STRAY_REMOVE_BATCH: 256,
    // --- Compile-step resource caps (RUNNER-005), mirroring the authoring
    // compiler's prlimit recipe ---
    PRLIMIT_PATH: '/usr/bin/prlimit',
    COMPILE_AS_LIMIT_BYTES: 768 * 1024 * 1024,  // RLIMIT_AS: 768MB address space
    COMPILE_NPROC_LIMIT: 128,                   // RLIMIT_NPROC for the compile uid
    COMPILE_FSIZE_LIMIT_BYTES: 64 * 1024 * 1024, // RLIMIT_FSIZE: 64MB (output binary + temp)
} as const;

// --- Submission languages ---

/** The closed set of languages a submission may be written in. */
export const SUPPORTED_LANGUAGES = ['cpp', 'python', 'java'] as const;
export type SubmissionLanguage = (typeof SUPPORTED_LANGUAGES)[number];

/**
 * Java runtime constants (spec 2026-11-20-java-language-support-design.md).
 * The JVM reserves far more address space than it touches (heap reservation,
 * class space, code cache, the lib/modules mmap, CDS archive, thread stacks),
 * so it cannot run under the C++ `limit + 32 MB` RLIMIT_AS; it gets the heap
 * plus AS_GRACE_MB instead, and its resident memory is bounded by the run
 * flags (LANGUAGE_PREPARE.java) and judged by the usual peak-RSS check
 * against heap + RSS_OVERHEAD_MB.
 */
export const JAVA_CONFIG = {
    /** Absolute JVM paths (time_wrapper execv()s without a PATH lookup). The
     *  Dockerfile asserts both resolve into the JDK 25 install. */
    JAVA_PATH: '/usr/bin/java',
    JAVAC_COMMAND: 'javac',
    /** Root-owned, read-only directory holding the compiled OjJavaLauncher
     *  (backend/scripts/java), first on the run classpath. */
    LAUNCHER_DIR: '/opt/oj/java-launcher',
    LAUNCHER_CLASS: 'OjJavaLauncher',
    SOURCE_NAME: 'Main.java',
    OUTPUT_DIR: 'classes',
    MAIN_CLASS_FILE: 'classes/Main.class',
    /** RLIMIT_AS headroom over the heap. Measured 2026-11-20 on the backend
     *  image (JDK 25.0.5, run flags below, MALLOC_ARENA_MAX=2): an idle
     *  hello-world peaks at heap + 691..703 MB of address space (VmPeak, heaps
     *  64/256/512 MB, measured with a 256 MB launcher main-thread stack; with
     *  the 64 MB stack it measured heap + ~500 MB, and the launcher now
     *  reserves 32 MB); the JVM fails to start
     *  at a grace of 512 MB and starts at 768 MB. 1024 leaves room for
     *  student threads (1 MB stack each) and mappings. */
    AS_GRACE_MB: 1024,
    /** Peak-RSS allowance over the heap for the MLE check (JVM code, class
     *  metadata, code cache, thread stacks). Measured 2026-11-20: an idle JVM
     *  peaks at ~45 MB RSS; holding as much live data as SerialGC allows
     *  (~70-80% of -Xmx, beyond that the heap itself is out of memory)
     *  peaked at heap + 32 MB (64 MB heap), below the heap at 256/512 MB. */
    RSS_OVERHEAD_MB: 64,
    /** Heap clamp: the floor lets the JVM start under a tiny limit; the
     *  ceiling keeps heap + overhead + the idle backend inside the backend
     *  container's 1 GiB (owner decision 2026-11-20). */
    MIN_HEAP_MB: 16,
    MAX_HEAP_MB: 512,
    /** Exit status of `-XX:+ExitOnOutOfMemoryError` (HotSpot): MLE evidence
     *  for Java only. A program can exit 3 itself and get MLE; forging a
     *  WORSE verdict gains nothing (SANDBOX.md, Java). */
    OOM_EXIT_CODE: 3,
    /** javac is itself a JVM: its own address-space and wall-clock caps.
     *  Measured 2026-11-20: javac with JAVAC_JVM_FLAGS and MALLOC_ARENA_MAX=2
     *  compiles under 768 MB (fails without the arena cap even at 2 GB);
     *  ~0.2 s wall and ~75 MB RSS for a small class on a warm cache. */
    COMPILE_AS_LIMIT_BYTES: 1024 * 1024 * 1024,
    COMPILE_TIMEOUT_MS: 20_000,
} as const;

/** Shown (as a Compilation Error) when a Java submission has no top-level
 *  class `Main`, declares a package, or names its public class otherwise. */
export const JAVA_MAIN_CLASS_HINT =
    'Java submissions must contain a top-level class named `Main` and no `package` declaration.';

/**
 * Per-language rules turning a problem's single time/memory limits into the
 * limits a submission is judged against. One problem serves every language:
 *  - time   = limit × timeMultiplier + timeOffsetMs
 *  - memory = clamp(limit × memoryMultiplier, memoryFloorMb, memoryCeilingMb)
 *             (for Java this is the heap, `-Xmx`)
 *  - the peak-RSS MLE threshold is memory + rssOverheadMb
 *  - RLIMIT_AS (the kernel backstop) is memory + asSlackMb
 * C++ (1x/1x) and Python (4x time, 2x memory) keep the values they always
 * had; Java gets 2x + 500 ms (JVM start-up and JIT warm-up) and a heap equal
 * to the limit with a fixed JVM overhead allowance.
 */
export interface LanguageLimitRule {
    timeMultiplier: number;
    timeOffsetMs: number;
    memoryMultiplier: number;
    rssOverheadMb: number;
    asSlackMb: number;
    memoryFloorMb?: number;
    memoryCeilingMb?: number;
    /** Exit status that is evidence of running out of memory (Java only). */
    oomExitCode?: number;
}

export const LANGUAGE_LIMITS: Record<SubmissionLanguage, LanguageLimitRule> = {
    cpp: { timeMultiplier: 1, timeOffsetMs: 0, memoryMultiplier: 1, rssOverheadMb: 0, asSlackMb: JUDGE_CONFIG.MEMORY_LIMIT_SLACK_MB },
    python: { timeMultiplier: 4, timeOffsetMs: 0, memoryMultiplier: 2, rssOverheadMb: 0, asSlackMb: JUDGE_CONFIG.MEMORY_LIMIT_SLACK_MB },
    java: {
        timeMultiplier: 2,
        timeOffsetMs: 500,
        memoryMultiplier: 1,
        rssOverheadMb: JAVA_CONFIG.RSS_OVERHEAD_MB,
        asSlackMb: JAVA_CONFIG.AS_GRACE_MB,
        memoryFloorMb: JAVA_CONFIG.MIN_HEAP_MB,
        memoryCeilingMb: JAVA_CONFIG.MAX_HEAP_MB,
        oomExitCode: JAVA_CONFIG.OOM_EXIT_CODE,
    },
};

/** The limits one submission is judged against (see LANGUAGE_LIMITS). */
export interface EffectiveLimits {
    /** Wall-clock limit per testcase. */
    timeMs: number;
    /** The program's memory limit (the heap for Java); shown to the user. */
    memoryMb: number;
    /** Peak RSS above this is Memory Limit Exceeded. */
    rssLimitMb: number;
    /** RLIMIT_AS handed to the sandbox wrapper. */
    asLimitMb: number;
}

export function effectiveLimits(language: SubmissionLanguage, timeLimitMs: number, memoryLimitMb: number): EffectiveLimits {
    const rule = LANGUAGE_LIMITS[language];
    let memoryMb = memoryLimitMb * rule.memoryMultiplier;
    if (rule.memoryFloorMb !== undefined) memoryMb = Math.max(memoryMb, rule.memoryFloorMb);
    if (rule.memoryCeilingMb !== undefined) memoryMb = Math.min(memoryMb, rule.memoryCeilingMb);
    return {
        timeMs: timeLimitMs * rule.timeMultiplier + rule.timeOffsetMs,
        memoryMb,
        rssLimitMb: memoryMb + rule.rssOverheadMb,
        asLimitMb: memoryMb + rule.asSlackMb,
    };
}

/** The runnable command the judge executes for a submission. */
export interface RunnableCommand {
    command: string;
    args: string[];
    /** Extra variables for the run's otherwise minimal env (PATH, TMPDIR). */
    env?: Record<string, string>;
}

/**
 * The C++ compile flags shared by every C++ compile the judge performs
 * (standard single-source submissions and header problems alike).
 * UndefinedBehaviorSanitizer traps signed integer overflow, and
 * -fno-sanitize-recover makes it fatal: the program prints the UBSan report
 * to stderr and exits 1, which the judge classifies as a Runtime Error
 * (without it UBSan only reports and the run continues).
 */
const CPP_COMPILE_FLAGS = [
    '-std=c++20',
    '-fsanitize=signed-integer-overflow',
    '-fno-sanitize-recover=signed-integer-overflow',
] as const;

/**
 * JVM flags shared by every Java run (spec decision 6). Serial GC, one
 * active processor and two JIT compiler threads keep the JVM at ~15 threads
 * (RLIMIT_NPROC = 64 per uid counts threads); JVM messages go to stderr,
 * never into the judged stdout; no perf data file (/tmp is
 * 1755) and no attach listener (never a socket); OOM exits with
 * JAVA_CONFIG.OOM_EXIT_CODE. The class/code/direct-memory caps bound the
 * non-heap resident memory. No -Xss: the launcher gives only the student's
 * main thread a big stack (OjJavaLauncher), so extra threads stay cheap in
 * address space.
 */
const JAVA_RUN_FLAGS = [
    // HotSpot's own output (warnings such as "CodeCache is full") and unified
    // logging default to STDOUT, where they would corrupt the program's
    // answer: send them to stderr.
    '-XX:+DisplayVMOutputToStderr',
    '-Xlog:disable',
    '-Xlog:all=warning:stderr',
    '-XX:+UseSerialGC',
    '-XX:ActiveProcessorCount=1',
    '-XX:CICompilerCount=2',
    '-XX:-UsePerfData',
    '-XX:+DisableAttachMechanism',
    '-XX:+ExitOnOutOfMemoryError',
    '-XX:MaxMetaspaceSize=64m',
    '-XX:CompressedClassSpaceSize=32m',
    '-XX:ReservedCodeCacheSize=48m',
    '-XX:MaxDirectMemorySize=16m',
] as const;

/** javac's own JVM: small heap, fast start-up (C1 only), no perf data, and
 *  bounded class space / code cache so it starts under COMPILE_AS_LIMIT_BYTES. */
const JAVAC_JVM_FLAGS = [
    '-J-Xmx256m',
    '-J-XX:+UseSerialGC',
    '-J-XX:ActiveProcessorCount=1',
    '-J-XX:TieredStopAtLevel=1',
    '-J-XX:-UsePerfData',
    '-J-XX:+DisableAttachMechanism',
    '-J-XX:MaxMetaspaceSize=128m',
    '-J-XX:CompressedClassSpaceSize=64m',
    '-J-XX:ReservedCodeCacheSize=32m',
] as const;

/** glibc would reserve a 64 MB malloc arena per thread, all of it address
 *  space under RLIMIT_AS (javac and the run both need the cap). */
const JVM_ENV = { MALLOC_ARENA_MAX: '2' } as const;

/** Caps that replace the shared g++ prlimit/wall-clock caps for one language. */
export interface CompileLimits {
    asBytes: number;
    timeoutMs: number;
}

/**
 * Per-language "prepare" recipe: how a submission's source is turned into a
 * runnable command. Every language defines
 *  - `sourceExtension`  — file suffix for the written source,
 *  - `sourceName` / `outputName` — fixed workspace names when the language
 *    needs them (Java: `Main.java` compiled into `classes/`); otherwise the
 *    pipeline uses `solution<ext>` / `solution.out`,
 *  - `checkCommand(src, out)` — the compile/verification phase invocation
 *    (g++ for C++, `python3 -m py_compile` for Python — a fast syntax check
 *    whose failure maps to Compilation Error, javac for Java), as an argv
 *    array: the compile is executed WITHOUT a shell (see submissionService's
 *    bounded compile),
 *  - `compileLimits` — the language's own compile caps (javac is a JVM),
 *  - `requiredArtifact` — a file the compile must have produced, else a
 *    Compilation Error with `message` (Java: `classes/Main.class`),
 *  - `runCommand(src | out, limits)` — what the judge executes, given the
 *    submission's effective limits (Java derives its heap flag from them),
 *  - `compiledArtifactPath(out)` — the produced artifact to chmod, or null
 *    for interpreted languages that produce none.
 */
export interface LanguagePrepareRecipe {
    sourceExtension: string;
    sourceName?: string;
    outputName?: string;
    checkCommand: (sourcePath: string, outputPath: string) => RunnableCommand;
    compileLimits?: CompileLimits;
    requiredArtifact?: { path: string; message: string };
    runCommand: (path: string, limits: EffectiveLimits) => RunnableCommand;
    compiledArtifactPath: (outputPath: string) => string | null;
}

export const LANGUAGE_PREPARE: Record<SubmissionLanguage, LanguagePrepareRecipe> = {
    cpp: {
        sourceExtension: '.cpp',
        checkCommand: (sourcePath, outputPath) => ({
            command: 'g++',
            args: [...CPP_COMPILE_FLAGS, sourcePath, '-o', outputPath],
        }),
        runCommand: (binaryPath) => ({ command: binaryPath, args: [] }),
        compiledArtifactPath: (outputPath) => outputPath,
    },
    python: {
        sourceExtension: '.py',
        // No compile step — verify syntax only. Stdlib interpreter, stdlib only.
        checkCommand: (sourcePath) => ({ command: 'python3', args: ['-m', 'py_compile', sourcePath] }),
        // Absolute interpreter path: the sandbox wrapper execs this directly
        // via execv(), which does NO PATH lookup — a bare "python3" would
        // fail with ENOENT. The Dockerfile asserts python3 lives at
        // /usr/bin/python3 (inside SANDBOX_PATH).
        runCommand: (sourcePath) => ({ command: '/usr/bin/python3', args: [sourcePath] }),
        compiledArtifactPath: () => null,
    },
    java: {
        sourceExtension: '.java',
        // javac requires a public class to live in a file of its name, so
        // the source is always Main.java (spec decision 7).
        sourceName: JAVA_CONFIG.SOURCE_NAME,
        outputName: JAVA_CONFIG.OUTPUT_DIR,
        checkCommand: (sourcePath, outputPath) => ({
            command: JAVA_CONFIG.JAVAC_COMMAND,
            // -proc:none: never run annotation processors found on the
            // classpath (the workspace).
            args: [...JAVAC_JVM_FLAGS, '-proc:none', '-encoding', 'UTF-8', '-d', outputPath, sourcePath],
            env: { ...JVM_ENV },
        }),
        compileLimits: { asBytes: JAVA_CONFIG.COMPILE_AS_LIMIT_BYTES, timeoutMs: JAVA_CONFIG.COMPILE_TIMEOUT_MS },
        requiredArtifact: { path: JAVA_CONFIG.MAIN_CLASS_FILE, message: JAVA_MAIN_CLASS_HINT },
        runCommand: (classesDir, limits) => {
            const workspaceDir = classesDir.replace(/\/[^/]+\/?$/, '');
            return {
                command: JAVA_CONFIG.JAVA_PATH,
                args: [
                    ...JAVA_RUN_FLAGS,
                    `-Xmx${limits.memoryMb}m`,
                    `-Xms${Math.min(limits.memoryMb, 32)}m`,
                    // Java ignores TMPDIR; keep its temp files and crash log
                    // in the workspace, the only place the program may write.
                    `-Djava.io.tmpdir=${workspaceDir}`,
                    `-XX:ErrorFile=${workspaceDir}/hs_err.log`,
                    '-cp', `${JAVA_CONFIG.LAUNCHER_DIR}:${classesDir}`,
                    JAVA_CONFIG.LAUNCHER_CLASS,
                ],
                env: { ...JVM_ENV },
            };
        },
        compiledArtifactPath: (outputPath) => outputPath,
    },
};

/**
 * Diagnostics flags of the header compile. `-fno-diagnostics-show-caret`
 * stops g++ echoing the offending SOURCE LINE, which would quote the grader's
 * secret code back to the submitter on any compile error; `-fmax-errors`
 * bounds how much a single failing submission can make the compiler print.
 */
const HEADER_DIAGNOSTIC_FLAGS = ['-fno-diagnostics-show-caret', '-fmax-errors=10'] as const;

/**
 * Prepare recipe for a HEADER problem: the student submits a single header
 * (e.g. `student.h`) and the judge compiles the problem's secret grader
 * sources — which `#include` it — into one binary, in TWO steps:
 *
 *  1. `compileCommand`: compile proper (`-S`, no assembler) of the grader
 *     sources with every file present, writing `<stem>.s` per source;
 *  2. the pipeline then deletes every grader file and the submission;
 *  3. `linkCommand`: assemble and link the `.s` files (same flags, so the
 *     sanitizer runtime still links, plus `-s` to strip the symbol table);
 *  4. the pipeline deletes the `.s` files before any testcase runs.
 *
 * The assembler therefore never runs while a grader source is readable, so a
 * submission that smuggles `.incbin "main.cpp"` into the assembly gets a
 * Compilation Error ("file not found") instead of the grader's bytes in its
 * binary. Same flags as a standard C++ submission (header problems are C++
 * only). Only the grader source names are passed on the command line; headers
 * (the submission included) enter through #include.
 */
export const HEADER_CPP_PREPARE = {
    compileCommand: (cppSources: readonly string[]): RunnableCommand => ({
        command: 'g++',
        args: [...CPP_COMPILE_FLAGS, ...HEADER_DIAGNOSTIC_FLAGS, '-S', ...cppSources],
    }),
    /** The file `g++ -S` writes for a source: its stem plus `.s`, in the working directory. */
    assemblyName: (cppSource: string): string => `${cppSource.slice(0, cppSource.lastIndexOf('.'))}.s`,
    linkCommand: (assemblyFiles: readonly string[], outputPath: string): RunnableCommand => ({
        command: 'g++',
        args: [...CPP_COMPILE_FLAGS, '-s', ...assemblyFiles, '-o', outputPath],
    }),
    runCommand: (binaryPath: string): RunnableCommand => ({ command: binaryPath, args: [] }),
} as const;

export const SUBMISSION_VALIDATION = {
    // Maximum source code size accepted for a submission (characters).
    MAX_CODE_LENGTH: 65536, // 64 KiB
} as const;

const SUBMISSION_FORM_FIELD_NAMES = ['problemId', 'language', 'code', 'contestId'] as const;

/**
 * Multipart POST /submit (any logged-in account): busboy holds every text
 * field in RAM before zod runs, so the form is capped to submitSchema's own
 * fields, no files, and a per-field byte cap. A UTF-16 code unit (what the
 * schema's max counts) is at most 3 UTF-8 bytes, so 3 x MAX_CODE_LENGTH bytes
 * hold any code the schema accepts.
 */
export const SUBMISSION_FORM_LIMITS = {
    FIELD_NAMES: SUBMISSION_FORM_FIELD_NAMES,
    MAX_FIELDS: SUBMISSION_FORM_FIELD_NAMES.length,
    MAX_FIELD_BYTES: 3 * SUBMISSION_VALIDATION.MAX_CODE_LENGTH,
} as const;

export const AUTHORING_VALIDATION = {
    MAX_PROBLEM_ID_LENGTH: 50,
    MAX_TITLE_LENGTH: 255,
    MAX_AKA_NAME_LENGTH: 100,
    MAX_REAL_NAME_LENGTH: 255,
    MAX_LANGUAGE_LENGTH: 50,
    COUNTRY_CODE_LENGTH: 3,
    MAX_TEMPLATE_VERSION_LENGTH: 50,
    MAX_SOURCE_BYTES: 2 * 1024 * 1024,
    MAX_JSON_BODY_BYTES: 7 * 1024 * 1024,
    MAX_INT: 2_147_483_647,
} as const;

const AUTHOR_PROFILE_MAX_UPLOAD_MIB = 10;

export const AUTHOR_PROFILE_IMAGE = {
    SIZE_PX: 512,
    MAX_INPUT_PIXELS: 25_000_000,
    FIELD_NAME: 'profileImage',
    MAX_UPLOAD_MIB: AUTHOR_PROFILE_MAX_UPLOAD_MIB,
    MAX_UPLOAD_BYTES: AUTHOR_PROFILE_MAX_UPLOAD_MIB * 1024 * 1024,
    ALLOWED_MIME_TYPES: ['image/jpeg', 'image/png', 'image/webp'],
} as const;

const USER_AVATAR_MAX_UPLOAD_MIB = 10;

export const USER_AVATAR = {
    SIZE_PX: 256,
    MAX_INPUT_PIXELS: 25_000_000,
    FIELD_NAME: 'avatar',
    MAX_UPLOAD_MIB: USER_AVATAR_MAX_UPLOAD_MIB,
    MAX_UPLOAD_BYTES: USER_AVATAR_MAX_UPLOAD_MIB * 1024 * 1024,
    ALLOWED_MIME_TYPES: ['image/jpeg', 'image/png', 'image/webp'],
} as const;

export const PROFILE_ACTIVITY_WINDOW_DAYS = 365;

// --- Achievements -----------------------------------------------------------

/**
 * Serializable statistics an achievement check runs over. Derived in the
 * profile query from submission history — no stored state.
 */
export interface AchievementStats {
    /** Distinct problems with a full-score (Accepted) submission. */
    problemsSolved: number;
    /** Longest run of consecutive AC days (Asia/Bangkok day boundary). */
    longestStreak: number;
    /** Consecutive AC days ending today or yesterday. */
    currentStreak: number;
    /** Distinct languages with at least one AC, keyed by language → AC count. */
    languagesSolvedIn: Record<string, number>;
    /** Count of contest_participants rows for the user. */
    contestsJoined: number;
}

/** A fixed achievement: pure check over serializable stats. */
export interface Achievement {
    id: string;
    name: string;
    description: string;
    check: (stats: AchievementStats) => boolean;
}

/**
 * The achievement catalog — the complete, code-defined set. Unlocked purely
 * by derivable statistics; no admin management, no stored unlock state.
 */
export const ACHIEVEMENTS: readonly Achievement[] = [
    {
        id: 'first_solve',
        name: 'First Solve',
        description: 'Solve your first problem',
        check: (s) => s.problemsSolved >= 1,
    },
    {
        id: 'ten_solves',
        name: 'Getting Started',
        description: 'Solve 10 problems',
        check: (s) => s.problemsSolved >= 10,
    },
    {
        id: 'fifty_solves',
        name: 'Problem Grinder',
        description: 'Solve 50 problems',
        check: (s) => s.problemsSolved >= 50,
    },
    {
        id: 'hundred_solves',
        name: 'Century',
        description: 'Solve 100 problems',
        check: (s) => s.problemsSolved >= 100,
    },
    {
        id: 'streak_7',
        name: 'On Fire',
        description: 'Reach a 7-day AC streak',
        check: (s) => s.longestStreak >= 7,
    },
    {
        id: 'streak_30',
        name: 'Unstoppable',
        description: 'Reach a 30-day AC streak',
        check: (s) => s.longestStreak >= 30,
    },
    {
        id: 'polyglot',
        name: 'Polyglot',
        description: 'Solve a problem in 2 or more languages',
        check: (s) => Object.values(s.languagesSolvedIn).filter((count) => count >= 1).length >= 2,
    },
    {
        id: 'contester',
        name: 'Contester',
        description: 'Participate in your first contest',
        check: (s) => s.contestsJoined >= 1,
    },
];

/** Lookup of the catalog by id. */
export const ACHIEVEMENT_BY_ID: Readonly<Record<string, Achievement>> =
    Object.fromEntries(ACHIEVEMENTS.map((achievement) => [achievement.id, achievement]));

const STATEMENT_ASSET_MAX_FILE_MIB = 10;
const STATEMENT_ASSET_MAX_TOTAL_MIB = 100;

export const STATEMENT_ASSET = {
    MAX_FILENAME_LENGTH: 255,
    MAX_INPUT_PIXELS: 25_000_000,
    MAX_FILE_MIB: STATEMENT_ASSET_MAX_FILE_MIB,
    MAX_FILE_BYTES: STATEMENT_ASSET_MAX_FILE_MIB * 1024 * 1024,
    MAX_TOTAL_MIB: STATEMENT_ASSET_MAX_TOTAL_MIB,
    MAX_TOTAL_BYTES: STATEMENT_ASSET_MAX_TOTAL_MIB * 1024 * 1024,
    FIELD_NAME: 'asset',
    ALLOWED_MIME_TYPES: ['image/jpeg', 'image/png', 'image/webp'],
} as const;

/** SSE realtime stream tuning (see services/realtimeHub.ts + realtimeController). */
export const REALTIME_CONFIG = {
    // Heartbeat comment cadence — well inside the 300s nginx read timeout so
    // idle streams stay open without tripping intermediaries.
    HEARTBEAT_INTERVAL_MS: 30_000,
} as const;

export const RATE_LIMIT_CONFIG = {
    // General API limiter. Budget set for real app behavior: every page load
    // costs ~2 requests (/me + /settings/registration) before any data fetch,
    // and an authoring session polls drafts/jobs continuously — observed
    // normal usage is ~350 requests per 15min, so 1000 leaves headroom for
    // bursts while still bounding scripted abuse.
    GENERAL_WINDOW_MS: 15 * 60 * 1000, // 15 minutes
    GENERAL_MAX: 1000,
    // Auth endpoints (login/register) — protect against brute force.
    AUTH_WINDOW_MS: 15 * 60 * 1000, // 15 minutes
    AUTH_MAX: 10,
    // Per-account login throttle (AUTH-001): a failed-password counter per
    // username that locks the account out. IP rotation defeats pure IP
    // keying, so the per-account counter is the load-bearing defense; the
    // window/memory caps keep the in-memory map bounded.
    LOGIN_FAILURE_WINDOW_MS: 15 * 60 * 1000, // failures expire after 15 minutes
    LOGIN_FAILURE_MAX: 10, // ...within the window
    LOGIN_LOCKOUT_MS: 15 * 60 * 1000, // lockout duration once MAX is hit
    LOGIN_TRACKER_MAX_ACCOUNTS: 10_000, // eviction cap for the tracker map
    // Submission endpoint — protect against submission spam DoS.
    SUBMIT_WINDOW_MS: 60 * 1000, // 1 minute
    SUBMIT_MAX: 30,
} as const;

// Generous-but-finite caps for otherwise unbounded user-supplied strings.
export const STRING_LIMITS = {
    // Must match users.username VARCHAR(50) (migrations/0001CoreSchema.ts) —
    // a larger cap passes Zod but 500s on the INSERT.
    USERNAME: 50,
    PASSWORD: 256,
    PREFIX: 64,
    // Must match problems.title / contests.title VARCHAR(255) and
    // problems.author VARCHAR(100) (migrations/0001CoreSchema.ts).
    TITLE: 255,
    AUTHOR: 100,
    // Must match collections.name VARCHAR(100) (migrations/0014ProblemCollections.ts).
    COLLECTION_NAME: 100,
} as const;

// In-memory multipart caps for the staff problem routes that buffer an upload
// in RAM (the backend container is capped at 1 GiB); per file, checked by
// multer while the body streams in. Larger testcase ZIPs use the chunked,
// disk-backed upload instead.
const PROBLEM_FILES_ZIP_MAX_MIB = 25;
const PROBLEM_SINGLE_UPLOAD_MAX_MIB = 64;
// Both single-problem testcase ZIP routes (one request, and the chunked,
// disk-backed one) read every paired entry into RAM before the INSERTs, and
// pg copies each pair two to three more times while serialising it, so the
// in-memory caps sit far below the 1 GiB container and the 500 MB
// ARCHIVE_LIMITS cap that disk extraction uses. The per-file cap is the
// authoring testcase one (authoring/testcases.ts TESTCASE_LIMITS).
const TESTCASES_ZIP_MAX_UNCOMPRESSED_MIB = 256;
const TESTCASES_ZIP_MAX_FILE_MIB = 64;

export const PROBLEM_UPLOAD_LIMITS = {
    // PUT /admin/problems/:id/files/:role: a role holds at most
    // HEADER_PROBLEM_LIMITS.MAX_FILES_PER_ROLE x MAX_FILE_BYTES (20 MiB) + ZIP overhead.
    FILES_ZIP_FIELD_NAME: 'filesZip',
    FILES_ZIP_MAX_MIB: PROBLEM_FILES_ZIP_MAX_MIB,
    FILES_ZIP_MAX_BYTES: PROBLEM_FILES_ZIP_MAX_MIB * 1024 * 1024,
    // POST /admin/problems/:id/upload: above the frontend's 50 MiB
    // single-request threshold (frontend/src/config/upload.ts).
    PDF_FIELD_NAME: 'problemPdf',
    TESTCASES_ZIP_FIELD_NAME: 'testcasesZip',
    SINGLE_REQUEST_MAX_MIB: PROBLEM_SINGLE_UPLOAD_MAX_MIB,
    SINGLE_REQUEST_MAX_BYTES: PROBLEM_SINGLE_UPLOAD_MAX_MIB * 1024 * 1024,
    // Real inflated bytes of the paired testcase files, in all and per file.
    TESTCASES_ZIP_MAX_UNCOMPRESSED_MIB,
    TESTCASES_ZIP_MAX_UNCOMPRESSED_BYTES: TESTCASES_ZIP_MAX_UNCOMPRESSED_MIB * 1024 * 1024,
    TESTCASES_ZIP_MAX_FILE_MIB,
    TESTCASES_ZIP_MAX_FILE_BYTES: TESTCASES_ZIP_MAX_FILE_MIB * 1024 * 1024,
} as const;


export const FILE_CONFIG = {
    CLEANUP_DELAY_MS: 200,
    MAX_UPLOAD_SIZE_BYTES: 2 * 1024 * 1024 * 1024, // 2 GiB
} as const;

// --- Archive safety limits (zip-slip / zip-bomb protection) ---
// Caps on the *uncompressed* contents of an uploaded archive. These guard
// against decompression bombs (a tiny zip that expands to gigabytes / millions
// of files) before we extract anything to disk.
export const ARCHIVE_LIMITS = {
    MAX_UNCOMPRESSED_BYTES: 500 * 1024 * 1024, // 500 MB total
    MAX_ENTRIES: 5000, // file count
} as const;

// --- Header problems (student submits only a header, compiled with secret grader files) ---
export const PROBLEM_TYPES = ['standard', 'header'] as const;
export type ProblemType = (typeof PROBLEM_TYPES)[number];

export const PROBLEM_FILE_ROLES = ['grader', 'starter'] as const;
export type ProblemFileRole = (typeof PROBLEM_FILE_ROLES)[number];

export const DEFAULT_SUBMISSION_FILENAME = 'student.h';

/**
 * Grader file extensions, matched EXACTLY (case-sensitive). Sources are the
 * suffixes g++ itself compiles as C++ (gcc/cp/lang-specs.h: `.CPP` and `.C`
 * included); it hands any other casing, e.g. `main.Cpp` or `main.CXX`, to the
 * linker as a linker script. Headers only ever arrive through #include.
 */
export const GRADER_SOURCE_EXTENSIONS = ['.cpp', '.cc', '.cxx', '.cp', '.c++', '.C', '.CPP'] as const;
export const GRADER_HEADER_EXTENSIONS = ['.h', '.hpp'] as const;

export const HEADER_PROBLEM_LIMITS = {
    MAX_FILE_BYTES: 1024 * 1024, // 1 MiB per file
    MAX_FILES_PER_ROLE: 20,
} as const;

/**
 * Grader/starter uploads to an authoring header draft
 * (`/admin/authoring/drafts/:id/files/:role`), held in RAM like the admin
 * header-file route: loose files are capped per file and per request at the
 * role limits, a ZIP of a whole role at the same 25 MiB as
 * PROBLEM_UPLOAD_LIMITS.FILES_ZIP_MAX_BYTES.
 */
export const AUTHORING_DRAFT_FILES = {
    FILES_FIELD_NAME: 'files',
    ZIP_FIELD_NAME: PROBLEM_UPLOAD_LIMITS.FILES_ZIP_FIELD_NAME,
    MAX_FILE_BYTES: HEADER_PROBLEM_LIMITS.MAX_FILE_BYTES,
    MAX_FILES: HEADER_PROBLEM_LIMITS.MAX_FILES_PER_ROLE,
    ZIP_MAX_BYTES: PROBLEM_UPLOAD_LIMITS.FILES_ZIP_MAX_BYTES,
    ZIP_MAX_MIB: PROBLEM_UPLOAD_LIMITS.FILES_ZIP_MAX_MIB,
    // The only text field is expectedRevision.
    MAX_FIELDS: 1,
    MAX_FIELD_BYTES: 32,
} as const;

/** Caps for the Spotlight palette's one-shot index (`GET /search/index`). */
export const SEARCH_INDEX = {
    MAX_PROBLEMS: 5000,
    MAX_LESSONS: 1000,
    MAX_CONTESTS: 500,
    RECENT_SUBMISSIONS: 5,
} as const;
