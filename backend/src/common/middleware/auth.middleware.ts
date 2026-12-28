import { NextFunction, Request, Response } from 'express';
import { env } from '../../config/env';
import { AppError } from '../errors/AppError';
import { hashToken, safeEqual } from '../utils/crypto';
import { SessionAuthModel } from '../../modules/auth/sessionAuth.model';
import { UserModel, UserRole } from '../../modules/users/user.model';

export const CSRF_COOKIE_NAME = 'sw.csrf';
export const CSRF_HEADER_NAME = 'x-csrf-token';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const rawSessionId = req.cookies?.[env.SESSION_NAME];
    if (typeof rawSessionId !== 'string' || rawSessionId.length === 0) {
      throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
    }

    const tokenHash = hashToken(rawSessionId);
    const session = await SessionAuthModel.findOne({
      tokenHash,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    }).select('+csrfTokenHash');

    if (!session) {
      throw new AppError('Invalid or expired session', 401, 'SESSION_INVALID');
    }

    const user = await UserModel.findById(session.userId);
    if (!user || user.status !== 'active') {
      throw new AppError('Account is inactive or unavailable', 401, 'ACCOUNT_INACTIVE');
    }

    session.lastActiveAt = new Date();
    await session.save();

    req.user = user;
    req.sessionAuth = session;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireCsrf(req: Request, _res: Response, next: NextFunction): void {
  if (SAFE_METHODS.has(req.method.toUpperCase())) {
    next();
    return;
  }

  const cookieToken = req.cookies?.[CSRF_COOKIE_NAME];
  const headerToken = req.headers[CSRF_HEADER_NAME];

  if (
    typeof cookieToken !== 'string' ||
    typeof headerToken !== 'string' ||
    cookieToken.length === 0 ||
    headerToken.length === 0
  ) {
    next(new AppError('Missing CSRF token', 403, 'CSRF_MISSING'));
    return;
  }

  if (!safeEqual(cookieToken, headerToken)) {
    next(new AppError('Invalid CSRF token', 403, 'CSRF_INVALID'));
    return;
  }

  // When bound to an authenticated server-side session, verify against stored hash.
  if (req.sessionAuth) {
    const presentedHash = hashToken(headerToken);
    if (!safeEqual(presentedHash, req.sessionAuth.csrfTokenHash)) {
      next(new AppError('CSRF token does not match active session', 403, 'CSRF_INVALID'));
      return;
    }
  }

  next();
}

export function requireRoles(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(
        new AppError(
          'You do not have permission to perform this action',
          403,
          'FORBIDDEN'
        )
      );
      return;
    }

    next();
  };
}

export function requireSelfOrRoles(paramName: string, ...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
      return;
    }

    const targetId = req.params[paramName];
    const isSelf = targetId === req.user._id.toString();

    if (isSelf || allowedRoles.includes(req.user.role)) {
      next();
      return;
    }

    next(
      new AppError(
        'You do not have permission to access this resource',
        403,
        'FORBIDDEN'
      )
    );
  };
}
