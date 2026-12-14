import cors from 'cors';
import express, { Express, Request, Response } from 'express';
import session from 'express-session';
import pgSession from 'connect-pg-simple';
import { pool } from './db';
import { env, parseRuntimeEnv } from './config/env';
import { SECURITY_CONFIG } from './constants';
import { throttleSessionTouch } from './utils/sessionTouchThrottle';
import { attachRequestUser, revalidateSessionUser } from './middleware/requestContext';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { generalApiLimiter } from './middleware/rateLimit';
import { requirePublicAccess } from './middleware/siteAccess';
import { maintenanceGate } from './services/maintenanceMode';
import adminRoutes from './controllers/adminController';
import authRoutes from './controllers/authController';
import problemRoutes from './controllers/problemController';
import submissionRoutes from './controllers/submissionController';
import contestRoutes from './controllers/contestController';
import realtimeRoutes from './controllers/realtimeController';
import healthRoutes from './controllers/healthController';
import authoringDraftRoutes, {
  AUTHORING_DRAFTS_PATH,
  authoringDraftsBodyParser,
} from './controllers/authoringDraftController';
import authorProfileRoutes from './controllers/authorProfileController';
import userProfileRoutes from './controllers/userProfileController';
import homeRoutes from './controllers/homeController';
import analyticsRoutes from './controllers/analyticsController';
import { createAuthoringJobRouter } from './controllers/authoringJobController';
import authoringTestcaseRoutes from './controllers/authoringTestcaseController';
import authoringWorkspaceRoutes from './controllers/authoringWorkspaceController';
import authoringDraftFileRoutes from './controllers/authoringDraftFileController';
import lessonRoutes from './controllers/lessonController';
import adminLessonRoutes from './controllers/adminLessonController';

type RuntimeEnv = ReturnType<typeof parseRuntimeEnv>;

type CreateAppOptions = {
  runtimeEnv?: RuntimeEnv;
  sessionStore?: session.Store;
};

const PgStore = pgSession(session);

export const createApp = (options: CreateAppOptions = {}): Express => {
  const runtimeEnv = options.runtimeEnv ?? env;
  const app = express();

  app.set('trust proxy', runtimeEnv.TRUST_PROXY);

  if (runtimeEnv.CORS_ORIGINS.length > 0) {
    app.use(cors({
      origin: (origin, callback) => {
        callback(null, origin === undefined || runtimeEnv.CORS_ORIGINS.includes(origin));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    }));
  }

  // Health checks intentionally run before session middleware so liveness does
  // not depend on the database-backed session store.
  app.use('/', healthRoutes);

  // DB-05: while a database import runs, every other request must fail fast
  // with 503 instead of erroring against a half-dropped schema. Health checks
  // and the token-authenticated import-progress endpoint stay reachable.
  app.use(maintenanceGate);

  const sessionStore = throttleSessionTouch(options.sessionStore ?? new PgStore({
    pool,
    tableName: 'user_sessions',
  }), SECURITY_CONFIG.SESSION_TOUCH_INTERVAL_MS);
  const sessionMiddleware = session({
    store: sessionStore,
    secret: runtimeEnv.SECRET_KEY,
    resave: false,
    saveUninitialized: false,
    cookie: {
      domain: runtimeEnv.COOKIE_DOMAIN,
      secure: runtimeEnv.COOKIE_SECURE,
      sameSite: 'lax',
      httpOnly: true,
      maxAge: SECURITY_CONFIG.SESSION_MAX_AGE_MS,
    },
  });

  // Database import progress must remain readable while the import temporarily
  // drops the session table.
  app.use((req, res, next) => {
    if (req.path.startsWith('/admin/database/import-progress/')) {
      next();
      return;
    }
    sessionMiddleware(req, res, next);
  });

  // Revalidate the session's user snapshot against the users row on every
  // authenticated request (deleted user -> unauthenticated, role/username
  // changes take effect immediately), then map it to req.user.
  app.use(revalidateSessionUser);
  app.use(attachRequestUser);
  app.use(generalApiLimiter);

  // JSON bodies are parsed only once the session user is known and the
  // general limiter has run. The 7 MiB authoring parser sits behind
  // requireAuth + requireStaffOrAdmin, so anonymous and user-role callers on
  // /admin/authoring/drafts are refused before their body is read; every
  // other request gets the 100 KB default (a no-op once a body was parsed).
  app.use(AUTHORING_DRAFTS_PATH, ...authoringDraftsBodyParser);
  app.use(express.json());

  // Router mount order matters: within each router, static segments must be
  // registered before parameterised ones on the same path (e.g. problemRoutes
  // must define /problems-with-stats before /problems/:id). Adding a new router
  // here means its routes join a single global table — check for collisions.
  app.use('/', authRoutes);
  app.use('/', createAuthoringJobRouter(Boolean(runtimeEnv.AUTHORING_JOBS_DIR)));
  app.use('/', authoringTestcaseRoutes);
  app.use('/', authoringWorkspaceRoutes);
  app.use('/', authoringDraftFileRoutes);
  app.use('/', adminRoutes);
  app.use('/', problemRoutes);
  app.use('/', submissionRoutes);
  app.use('/', contestRoutes);
  app.use('/', realtimeRoutes);
  app.use('/', authoringDraftRoutes);
  app.use('/', authorProfileRoutes);
  // In private mode, profile stats and avatars follow the same site gate as
  // problem, contest, and scoreboard browsing. Keep the gate here so it runs
  // after the request user has been attached and before the profile handlers.
  app.use('/users/:username/profile', requirePublicAccess);
  app.use('/users/:username/avatar', requirePublicAccess);
  app.use('/', userProfileRoutes);
  app.use('/', homeRoutes);
  app.use('/', analyticsRoutes);
  app.use('/', lessonRoutes);
  app.use('/', adminLessonRoutes);

  app.get('/', (_req: Request, res: Response) => {
    res.send('Grader System API is running!');
  });

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
};
