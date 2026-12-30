import { NextFunction, Request, Response } from 'express';
import { env } from '../../config/env';
import { AppError } from '../../common/errors/AppError';
import { sendSuccess } from '../../common/utils/response';
import { CSRF_COOKIE_NAME } from '../../common/middleware/auth.middleware';
import {
  clearAuthCookies,
  confirmPasswordReset,
  devAutoLoginAdmin,
  getCsrfCookieOptions,
  getPublicProfile,
  getSessionCookieOptions,
  loginUser,
  logoutSession,
  registerStudent,
  requestPasswordReset,
  rotateCsrfToken,
} from './auth.service';

export async function registerController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const user = await registerStudent(req.body);
    sendSuccess(res, { user }, 'Student account registered successfully', 201);
  } catch (err) {
    next(err);
  }
}

export async function loginController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const previousSessionToken = req.cookies?.[env.SESSION_NAME];
    const result = await loginUser({
      email: req.body.email,
      password: req.body.password,
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
      previousSessionToken:
        typeof previousSessionToken === 'string' ? previousSessionToken : undefined,
    });

    res.cookie(env.SESSION_NAME, result.rawSessionToken, getSessionCookieOptions());
    res.cookie(CSRF_COOKIE_NAME, result.rawCsrfToken, getCsrfCookieOptions());

    sendSuccess(
      res,
      {
        user: result.user,
        csrfToken: result.rawCsrfToken,
        expiresAt: result.expiresAt.toISOString(),
      },
      'Login successful',
      200
    );
  } catch (err) {
    next(err);
  }
}

export async function logoutController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (req.sessionAuth) {
      await logoutSession(req.sessionAuth._id.toString());
    }
    clearAuthCookies(res);
    sendSuccess(res, null, 'Logout successful', 200);
  } catch (err) {
    next(err);
  }
}

export async function meController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const user = getPublicProfile(req.user!);
    sendSuccess(res, { user }, 'Authenticated user profile retrieved', 200);
  } catch (err) {
    next(err);
  }
}

export async function csrfController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const csrfToken = await rotateCsrfToken(req.sessionAuth!._id.toString());
    res.cookie(CSRF_COOKIE_NAME, csrfToken, getCsrfCookieOptions());
    sendSuccess(res, { csrfToken }, 'CSRF token issued', 200);
  } catch (err) {
    next(err);
  }
}

export async function forgotPasswordController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await requestPasswordReset(req.body.email);
    sendSuccess(
      res,
      null,
      'If an active account exists with that email, a password reset link has been sent.',
      200
    );
  } catch (err) {
    next(err);
  }
}

export async function resetPasswordController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await confirmPasswordReset(req.body.token, req.body.newPassword);
    clearAuthCookies(res);
    sendSuccess(res, null, 'Password has been reset successfully. Please log in again.', 200);
  } catch (err) {
    next(err);
  }
}

const LOCALHOST_IPS = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

export async function devLoginController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (env.NODE_ENV !== 'development' || !env.DEV_AUTH_BYPASS) {
      throw new AppError('Development auto-login is disabled', 403, 'DEV_AUTH_DISABLED');
    }

    const remoteIp = req.ip || req.socket?.remoteAddress || '';
    if (!LOCALHOST_IPS.has(remoteIp)) {
      throw new AppError('Development auto-login is restricted to localhost', 403, 'LOCALHOST_ONLY');
    }

    const previousSessionToken = req.cookies?.[env.SESSION_NAME];
    const result = await devAutoLoginAdmin({
      userAgent: req.headers['user-agent'],
      ipAddress: remoteIp,
      previousSessionToken:
        typeof previousSessionToken === 'string' ? previousSessionToken : undefined,
    });

    res.cookie(env.SESSION_NAME, result.rawSessionToken, getSessionCookieOptions());
    res.cookie(CSRF_COOKIE_NAME, result.rawCsrfToken, getCsrfCookieOptions());

    sendSuccess(
      res,
      {
        user: result.user,
        csrfToken: result.rawCsrfToken,
        expiresAt: result.expiresAt.toISOString(),
      },
      'Development auto-login successful',
      200
    );
  } catch (err) {
    next(err);
  }
}
