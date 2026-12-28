import { NextFunction, Request, Response } from 'express';
import { env } from '../../config/env';
import { logger } from '../../config/logger';
import { AppError } from '../errors/AppError';
import { sendError } from '../utils/response';

export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404, 'NOT_FOUND'));
}

export function errorHandler(
  err: Error,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    logger.warn(
      {
        code: err.code,
        statusCode: err.statusCode,
        method: req.method,
        path: req.originalUrl,
      },
      err.message
    );

    sendError(res, err.statusCode, err.code, err.message, err.details);
    return;
  }

  logger.error(
    {
      err,
      method: req.method,
      path: req.originalUrl,
    },
    'Unhandled server error'
  );

  const safeMessage =
    env.NODE_ENV === 'production' ? 'An unexpected error occurred.' : err.message;

  sendError(res, 500, 'INTERNAL_SERVER_ERROR', safeMessage);
}
