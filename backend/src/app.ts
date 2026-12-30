import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { Express } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import path from 'path';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env';
import { isSwaggerEnabled, swaggerSpec, swaggerUiOptions } from './config/swagger';
import { AppError } from './common/errors/AppError';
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
import { adminContactRouter, contactPublicRouter } from './modules/contact/contact.routes';

export function createApp(): Express {
  const app = express();

  // Disable X-Powered-By header and set security headers
  app.disable('x-powered-by');
  // Swagger UI requires inline scripts/styles on /api-docs; keep strict CSP everywhere else.
  app.use((req, res, next) => {
    if (req.path.startsWith('/api-docs')) {
      helmet({ contentSecurityPolicy: false })(req, res, next);
      return;
    }
    helmet()(req, res, next);
  });

  // Configure CORS for apps/web, apps/admin, and same-origin Swagger UI when enabled
  const allowedOrigins = new Set(env.CORS_ORIGINS);
  if (isSwaggerEnabled()) {
    allowedOrigins.add(`http://localhost:${env.PORT}`);
    allowedOrigins.add(`http://127.0.0.1:${env.PORT}`);
  }
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.has(origin)) {
          callback(null, true);
          return;
        }
        callback(new AppError('Origin not allowed by CORS', 403, 'CORS_ORIGIN_DENIED'));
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

  // Swagger UI & OpenAPI JSON (enabled by default in dev/test; controlled by SWAGGER_ENABLED in production)
  if (isSwaggerEnabled()) {
    app.get('/api-docs.json', (_req, res) => {
      res.setHeader('Content-Type', 'application/json');
      res.status(200).send(swaggerSpec);
    });
    app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec, swaggerUiOptions));
  }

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
  app.use(`${env.API_PREFIX}/contact`, contactPublicRouter);
  app.use(`${env.API_PREFIX}/admin/contact-messages`, adminContactRouter);

  // 404 & global error handlers
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
