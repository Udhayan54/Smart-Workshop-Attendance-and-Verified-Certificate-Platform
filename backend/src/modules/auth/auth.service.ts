import bcrypt from 'bcryptjs';
import { CookieOptions, Response } from 'express';
import { env } from '../../config/env';
import { logger } from '../../config/logger';
import { AppError } from '../../common/errors/AppError';
import { generateSecureToken, hashToken } from '../../common/utils/crypto';
import { sendMail } from '../../common/utils/mailer';
import { CSRF_COOKIE_NAME } from '../../common/middleware/auth.middleware';
import { IUser, PublicUser, toPublicUser, UserModel } from '../users/user.model';
import { PasswordResetModel } from './passwordReset.model';
import { SessionAuthModel } from './sessionAuth.model';

const BCRYPT_SALT_ROUNDS = 12;
const RESET_TOKEN_TTL_MINUTES = 30;

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
  phone?: string;
  institution?: string;
  department?: string;
}

export interface LoginInput {
  email: string;
  password: string;
  userAgent?: string;
  ipAddress?: string;
  previousSessionToken?: string;
}

export function getSessionCookieOptions(): CookieOptions {
  const maxAgeMs = env.SESSION_TTL_HOURS * 60 * 60 * 1000;
  return {
    httpOnly: true,
    secure: env.COOKIE_SECURE || env.NODE_ENV === 'production',
    sameSite: env.COOKIE_SAME_SITE,
    domain: env.COOKIE_DOMAIN || undefined,
    path: '/',
    maxAge: maxAgeMs,
  };
}

export function getCsrfCookieOptions(): CookieOptions {
  const maxAgeMs = env.SESSION_TTL_HOURS * 60 * 60 * 1000;
  return {
    httpOnly: false,
    secure: env.COOKIE_SECURE || env.NODE_ENV === 'production',
    sameSite: env.COOKIE_SAME_SITE,
    domain: env.COOKIE_DOMAIN || undefined,
    path: '/',
    maxAge: maxAgeMs,
  };
}

export function clearAuthCookies(res: Response): void {
  const baseOptions: CookieOptions = {
    domain: env.COOKIE_DOMAIN || undefined,
    path: '/',
    secure: env.COOKIE_SECURE || env.NODE_ENV === 'production',
    sameSite: env.COOKIE_SAME_SITE,
  };
  res.clearCookie(env.SESSION_NAME, { ...baseOptions, httpOnly: true });
  res.clearCookie(CSRF_COOKIE_NAME, { ...baseOptions, httpOnly: false });
}

export async function registerStudent(input: RegisterInput): Promise<PublicUser> {
  const normalizedEmail = input.email.trim().toLowerCase();

  const existing = await UserModel.findOne({ email: normalizedEmail }).lean();
  if (existing) {
    throw new AppError('An account with this email already exists', 409, 'EMAIL_EXISTS');
  }

  const passwordHash = await bcrypt.hash(input.password, BCRYPT_SALT_ROUNDS);

  // Public registration ALWAYS assigns the Student role regardless of request payload.
  const user = await UserModel.create({
    name: input.name,
    email: normalizedEmail,
    passwordHash,
    role: 'Student',
    phone: input.phone ?? '',
    institution: input.institution ?? '',
    department: input.department ?? '',
    status: 'active',
  });

  // Send welcome email after account creation; email failures never block registration.
  try {
    const loginUrl = `${env.WEB_APP_URL}/login`;
    await sendMail({
      to: user.email,
      subject: 'Welcome to Smart Workshop Platform — Account Created',
      text: `Hello ${user.name},\n\nYour student account has been created successfully.\nEmail: ${user.email}\n\nSign in to browse workshops and register: ${loginUrl}\n`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 12px;">
          <h2 style="color: #013230; margin-top: 0;">Welcome to Smart Workshop Platform</h2>
          <p style="color: #374151;">Hello <strong>${user.name}</strong>,</p>
          <p style="color: #374151;">Your student account has been registered successfully.</p>
          <p style="color: #374151;"><strong>Registered Email:</strong> ${user.email}</p>
          <p style="margin: 24px 0;">
            <a href="${loginUrl}" style="background: #FF6A1F; color: #ffffff; text-decoration: none; padding: 10px 20px; border-radius: 8px; font-weight: bold;">
              Sign In &amp; Browse Workshops
            </a>
          </p>
          <p style="color: #6b7280; font-size: 12px;">If you did not create this account, please ignore this email.</p>
        </div>
      `,
    });
  } catch (err) {
    logger.warn({ err, email: user.email }, 'Failed to send welcome email after registration');
  }

  return toPublicUser(user);
}

export async function loginUser(input: LoginInput): Promise<{
  user: PublicUser;
  rawSessionToken: string;
  rawCsrfToken: string;
  expiresAt: Date;
}> {
  const normalizedEmail = input.email.trim().toLowerCase();

  const user = await UserModel.findOne({ email: normalizedEmail }).select('+passwordHash');
  if (!user) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  if (user.status !== 'active') {
    throw new AppError('Account is inactive or suspended', 403, 'ACCOUNT_INACTIVE');
  }

  const passwordMatches = await bcrypt.compare(input.password, user.passwordHash);
  if (!passwordMatches) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  // Session fixation protection: revoke any pre-existing session cookie before issuing a new one.
  if (input.previousSessionToken) {
    const previousHash = hashToken(input.previousSessionToken);
    await SessionAuthModel.updateOne(
      { tokenHash: previousHash, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
  }

  const rawSessionToken = generateSecureToken(32);
  const rawCsrfToken = generateSecureToken(32);
  const expiresAt = new Date(Date.now() + env.SESSION_TTL_HOURS * 60 * 60 * 1000);

  await SessionAuthModel.create({
    userId: user._id,
    tokenHash: hashToken(rawSessionToken),
    csrfTokenHash: hashToken(rawCsrfToken),
    userAgent: (input.userAgent ?? '').slice(0, 512),
    ipAddress: (input.ipAddress ?? '').slice(0, 100),
    expiresAt,
    lastActiveAt: new Date(),
    revokedAt: null,
  });

  return {
    user: toPublicUser(user),
    rawSessionToken,
    rawCsrfToken,
    expiresAt,
  };
}

export async function logoutSession(sessionId: string): Promise<void> {
  await SessionAuthModel.updateOne(
    { _id: sessionId, revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );
}

export async function rotateCsrfToken(sessionId: string): Promise<string> {
  const rawCsrfToken = generateSecureToken(32);
  await SessionAuthModel.updateOne(
    { _id: sessionId, revokedAt: null },
    { $set: { csrfTokenHash: hashToken(rawCsrfToken), lastActiveAt: new Date() } }
  );
  return rawCsrfToken;
}

export async function requestPasswordReset(email: string): Promise<void> {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await UserModel.findOne({ email: normalizedEmail, status: 'active' });

  // Return silently if user does not exist to prevent account enumeration.
  if (!user) {
    return;
  }

  // Invalidate any previous unused reset tokens for this user.
  await PasswordResetModel.updateMany(
    { userId: user._id, usedAt: null },
    { $set: { usedAt: new Date() } }
  );

  const rawResetToken = generateSecureToken(32);
  const tokenHash = hashToken(rawResetToken);
  const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MINUTES * 60 * 1000);

  await PasswordResetModel.create({
    userId: user._id,
    tokenHash,
    expiresAt,
    usedAt: null,
  });

  const resetUrl = `${env.WEB_APP_URL}/reset-password?token=${rawResetToken}`;

  await sendMail({
    to: user.email,
    subject: 'Password Reset Request - Smart Workshop Platform',
    text: `You requested a password reset. Use the following link within ${RESET_TOKEN_TTL_MINUTES} minutes:\n\n${resetUrl}\n\nIf you did not request this, please ignore this email.`,
  });
}

export async function confirmPasswordReset(
  rawToken: string,
  newPassword: string
): Promise<void> {
  const tokenHash = hashToken(rawToken);
  const resetRecord = await PasswordResetModel.findOne({
    tokenHash,
    usedAt: null,
    expiresAt: { $gt: new Date() },
  });

  if (!resetRecord) {
    throw new AppError(
      'Password reset token is invalid or expired',
      400,
      'INVALID_RESET_TOKEN'
    );
  }

  const user = await UserModel.findById(resetRecord.userId);
  if (!user || user.status !== 'active') {
    throw new AppError('Account is inactive or unavailable', 400, 'ACCOUNT_INACTIVE');
  }

  user.passwordHash = await bcrypt.hash(newPassword, BCRYPT_SALT_ROUNDS);
  await user.save();

  // Invalidate used reset token.
  resetRecord.usedAt = new Date();
  await resetRecord.save();

  // Revoke all active sessions for this user after a password reset.
  await SessionAuthModel.updateMany(
    { userId: user._id, revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );
}

export function getPublicProfile(user: IUser): PublicUser {
  return toPublicUser(user);
}

export async function devAutoLoginAdmin(input: {
  userAgent?: string;
  ipAddress?: string;
  previousSessionToken?: string;
}): Promise<{
  user: PublicUser;
  rawSessionToken: string;
  rawCsrfToken: string;
  expiresAt: Date;
}> {
  if (env.NODE_ENV !== 'development' || !env.DEV_AUTH_BYPASS) {
    throw new AppError('Development auto-login is disabled', 403, 'DEV_AUTH_DISABLED');
  }

  if (!env.SEED_ADMIN_EMAIL) {
    throw new AppError('SEED_ADMIN_EMAIL is not configured', 400, 'SEED_ADMIN_EMAIL_MISSING');
  }

  const user = await UserModel.findOne({
    email: env.SEED_ADMIN_EMAIL,
    role: 'Administrator',
    status: 'active',
  });
  if (!user) {
    throw new AppError(
      'Active Administrator account for SEED_ADMIN_EMAIL not found',
      404,
      'ADMIN_NOT_FOUND'
    );
  }

  if (input.previousSessionToken) {
    const previousHash = hashToken(input.previousSessionToken);
    await SessionAuthModel.updateOne(
      { tokenHash: previousHash, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
  }

  const rawSessionToken = generateSecureToken(32);
  const rawCsrfToken = generateSecureToken(32);
  const expiresAt = new Date(Date.now() + env.SESSION_TTL_HOURS * 60 * 60 * 1000);

  await SessionAuthModel.create({
    userId: user._id,
    tokenHash: hashToken(rawSessionToken),
    csrfTokenHash: hashToken(rawCsrfToken),
    userAgent: (input.userAgent ?? '').slice(0, 512),
    ipAddress: (input.ipAddress ?? '').slice(0, 100),
    expiresAt,
    lastActiveAt: new Date(),
    revokedAt: null,
  });

  return {
    user: toPublicUser(user),
    rawSessionToken,
    rawCsrfToken,
    expiresAt,
  };
}
