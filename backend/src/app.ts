import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { Express } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import path from 'path';
import { env } from './config/env';
import { errorHandler, notFoundHandler } from './common/middleware/errorHandler';
import { requestLogger } from './common/middleware/requestLogger';
import { healthRouter } from './common/routes/health.routes';
import { authRouter } from './modules/auth/auth.routes';
import { usersRouter } from './modules/users/users.routes';
import { categoriesRouter } from './modules/categories/categories.routes';
import { workshopsRouter } from './modules/workshops/workshops.routes';
import { sessionsRouter } from './modules/sessions/sessions.routes';
import { registrationsRouter } from './modules/registrations/registrations.routes';
import { attendanceRouter } from './modules/attendance/attendance.routes';
import { certificatesRouter } from './modules/certificates/certificates.routes';
import { reportsRouter } from './modules/reports/reports.routes';
import { supportRouter } from './modules/support/support.routes';

export function createApp(): Express {
  const app = express();

  // Disable X-Powered-By header and set security headers
  app.disable('x-powered-by');
  app.use(helmet());

  // Configure CORS for apps/web and apps/admin
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || env.CORS_ORIGINS.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error('Origin not allowed by CORS'));
      },
      credentials: true,
    })
  );

  // Request logging (redacts sensitive headers/fields)
  app.use(requestLogger);

  // Safe body parsing limits & cookie parsing
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));
  app.use(cookieParser());

  // Baseline rate limiter for API routes
  const apiLimiter = rateLimit({
    windowMs: env.RATE_LIMIT_WINDOW_MS,
    max: env.RATE_LIMIT_MAX,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many requests. Please try again later.',
      },
    },
  });
  app.use(env.API_PREFIX, apiLimiter);

  // API v1 routes
  app.use(`${env.API_PREFIX}/health`, healthRouter);
  app.get(`${env.API_PREFIX}/docs.json`, (_req, res) => {
    res.sendFile(path.resolve(__dirname, '../../docs/openapi.json'));
  });
  app.use(`${env.API_PREFIX}/auth`, authRouter);
  app.use(`${env.API_PREFIX}/users`, usersRouter);
  app.use(`${env.API_PREFIX}/categories`, categoriesRouter);
  app.use(`${env.API_PREFIX}/workshops`, workshopsRouter);
  app.use(`${env.API_PREFIX}/sessions`, sessionsRouter);
  app.use(`${env.API_PREFIX}/registrations`, registrationsRouter);
  app.use(`${env.API_PREFIX}/attendance`, attendanceRouter);
  app.use(`${env.API_PREFIX}/certificates`, certificatesRouter);
  app.use(`${env.API_PREFIX}/reports`, reportsRouter);
  app.use(`${env.API_PREFIX}/support`, supportRouter);

  // 404 & global error handlers
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
