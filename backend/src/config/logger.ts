import pino from 'pino';
import { env } from './env';

export const logger = pino({
  level: env.LOG_LEVEL,
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'res.headers["set-cookie"]',
      'password',
      'passwordHash',
      'token',
      'sessionSecret',
      'SMTP_PASS',
    ],
    censor: '[REDACTED]',
  },
  base: {
    service: 'smart-workshop-backend',
    env: env.NODE_ENV,
  },
});
