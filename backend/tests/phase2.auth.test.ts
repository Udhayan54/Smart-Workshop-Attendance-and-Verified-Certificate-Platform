import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { Server } from 'node:http';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';

// Configure isolated test environment BEFORE importing app modules
process.env.NODE_ENV = 'test';
process.env.MONGODB_URI =
  process.env.TEST_MONGODB_URI ?? 'mongodb://127.0.0.1:27017/smart_workshop_test';
process.env.LOG_LEVEL = 'silent';
process.env.RATE_LIMIT_MAX = '1000';
process.env.COOKIE_SECURE = 'false';

import { createApp } from '../src/app';
import { generateSecureToken, hashToken } from '../src/common/utils/crypto';
import { PasswordResetModel } from '../src/modules/auth/passwordReset.model';
import { SessionAuthModel } from '../src/modules/auth/sessionAuth.model';
import { UserModel } from '../src/modules/users/user.model';

interface CookieJar {
  raw: Record<string, string>;
  header(): string;
  setCookieHeaders: string[];
}

function parseCookies(setCookies: string[]): CookieJar {
  const raw: Record<string, string> = {};
  for (const line of setCookies) {
    const first = line.split(';')[0];
    const eqIndex = first.indexOf('=');
    if (eqIndex > 0) {
      const name = first.slice(0, eqIndex).trim();
      const val = first.slice(eqIndex + 1).trim();
      raw[name] = val;
    }
  }
  return {
    raw,
    setCookieHeaders: setCookies,
    header() {
      return Object.entries(raw)
        .map(([k, v]) => `${k}=${v}`)
        .join('; ');
    },
  };
}

function getSetCookies(res: Response): string[] {
  const headers = res.headers as unknown as { getSetCookie?: () => string[] };
  if (typeof headers.getSetCookie === 'function') {
    return headers.getSetCookie();
  }
  const single = res.headers.get('set-cookie');
  return single ? [single] : [];
}

describe('Phase 2 – Authentication & Authorization', () => {
  let server: Server;
  let baseUrl: string;
  let studentId = '';
  let otherStudentId = '';
  let adminCookie = '';
  let studentCookies: CookieJar;
  let studentCsrf = '';

  before(async () => {
    await mongoose.connect(process.env.MONGODB_URI!);
    await Promise.all([
      UserModel.deleteMany({}),
      SessionAuthModel.deleteMany({}),
      PasswordResetModel.deleteMany({}),
    ]);

    const app = createApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (addr && typeof addr === 'object') {
          baseUrl = `http://127.0.0.1:${addr.port}/api/v1`;
        }
        resolve();
      });
    });
  });

  after(async () => {
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  it('registers a student and forces role to Student even if frontend sends Administrator', async () => {
    const res = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Alice Student',
        email: 'Alice@Example.com',
        password: 'Password123',
        role: 'Administrator',
        phone: '9876543210',
        institution: 'Smart Tech Institute',
        department: 'Computer Science',
      }),
    });

    assert.equal(res.status, 201);
    const body = (await res.json()) as {
      success: boolean;
      data: { user: Record<string, unknown> };
    };
    assert.equal(body.success, true);
    assert.equal(body.data.user.email, 'alice@example.com');
    assert.equal(body.data.user.role, 'Student');
    assert.equal(body.data.user.passwordHash, undefined);
    studentId = String(body.data.user.id);

    // Verify password is stored hashed in MongoDB, never plain text
    const dbUser = await UserModel.findById(studentId).select('+passwordHash');
    assert.ok(dbUser);
    assert.notEqual(dbUser.passwordHash, 'Password123');
    assert.ok(await bcrypt.compare('Password123', dbUser.passwordHash));
  });

  it('rejects duplicate email registration with 409', async () => {
    const res = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Alice Duplicate',
        email: 'alice@example.com',
        password: 'Password123',
      }),
    });
    assert.equal(res.status, 409);
    const body = (await res.json()) as { success: boolean; error: { code: string } };
    assert.equal(body.success, false);
    assert.equal(body.error.code, 'EMAIL_EXISTS');
  });

  it('rejects invalid registration data with 400', async () => {
    const res = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'A',
        email: 'not-an-email',
        password: 'short',
      }),
    });
    assert.equal(res.status, 400);
    const body = (await res.json()) as { success: boolean; error: { code: string } };
    assert.equal(body.success, false);
    assert.equal(body.error.code, 'VALIDATION_ERROR');
  });

  it('rejects login with incorrect password with 401', async () => {
    const res = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'alice@example.com',
        password: 'WrongPassword1',
      }),
    });
    assert.equal(res.status, 401);
  });

  it('logs in successfully, sets HTTP-only session cookie, and stores session in MongoDB', async () => {
    const res = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'alice@example.com',
        password: 'Password123',
      }),
    });
    assert.equal(res.status, 200);
    const setCookies = getSetCookies(res);
    const sidHeader = setCookies.find((c) => c.startsWith('sw.sid='));
    assert.ok(sidHeader, 'Session cookie sw.sid must be set');
    assert.match(sidHeader, /HttpOnly/i);
    assert.match(sidHeader, /SameSite=Lax/i);

    studentCookies = parseCookies(setCookies);
    const body = (await res.json()) as {
      success: boolean;
      data: { user: { role: string }; csrfToken: string };
    };
    assert.equal(body.data.user.role, 'Student');
    assert.ok(body.data.csrfToken.length >= 32);
    studentCsrf = body.data.csrfToken;

    const dbSessions = await SessionAuthModel.countDocuments({
      userId: studentId,
      revokedAt: null,
    });
    assert.equal(dbSessions, 1);
  });

  it('protects against session fixation by revoking old session on re-login', async () => {
    const oldToken = studentCookies.raw['sw.sid'];
    const oldTokenHash = hashToken(oldToken);

    const res = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: studentCookies.header(),
      },
      body: JSON.stringify({
        email: 'alice@example.com',
        password: 'Password123',
      }),
    });
    assert.equal(res.status, 200);
    const newCookies = parseCookies(getSetCookies(res));
    assert.notEqual(newCookies.raw['sw.sid'], oldToken);

    const oldSession = await SessionAuthModel.findOne({ tokenHash: oldTokenHash });
    assert.ok(oldSession?.revokedAt, 'Previous session must be revoked on re-login');

    const body = (await res.json()) as { data: { csrfToken: string } };
    studentCookies = newCookies;
    studentCsrf = body.data.csrfToken;
  });

  it('rejects unauthenticated access to protected route /auth/me', async () => {
    const res = await fetch(`${baseUrl}/auth/me`);
    assert.equal(res.status, 401);
  });

  it('allows authenticated access to /auth/me', async () => {
    const res = await fetch(`${baseUrl}/auth/me`, {
      headers: { Cookie: studentCookies.header() },
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as { data: { user: { id: string } } };
    assert.equal(body.data.user.id, studentId);
  });

  it('enforces student self-only access and admin role authorization', async () => {
    // Register a second student
    const reg2 = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Bob Student',
        email: 'bob@example.com',
        password: 'Password123',
      }),
    });
    const reg2Body = (await reg2.json()) as { data: { user: { id: string } } };
    otherStudentId = reg2Body.data.user.id;

    // Student CAN view own record
    const selfRes = await fetch(`${baseUrl}/users/${studentId}`, {
      headers: { Cookie: studentCookies.header() },
    });
    assert.equal(selfRes.status, 200);

    // Student CANNOT view another student's record
    const otherRes = await fetch(`${baseUrl}/users/${otherStudentId}`, {
      headers: { Cookie: studentCookies.header() },
    });
    assert.equal(otherRes.status, 403);

    // Student CANNOT list all users (Admin only)
    const listRes = await fetch(`${baseUrl}/users`, {
      headers: { Cookie: studentCookies.header() },
    });
    assert.equal(listRes.status, 403);

    // Create an Administrator directly in DB and log in
    await UserModel.create({
      name: 'Admin User',
      email: 'admin@example.com',
      passwordHash: await bcrypt.hash('AdminPass123', 10),
      role: 'Administrator',
      status: 'active',
    });

    const adminLogin = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'admin@example.com',
        password: 'AdminPass123',
      }),
    });
    assert.equal(adminLogin.status, 200);
    adminCookie = parseCookies(getSetCookies(adminLogin)).header();

    // Admin CAN list all users
    const adminListRes = await fetch(`${baseUrl}/users`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(adminListRes.status, 200);
    const adminListBody = (await adminListRes.json()) as { data: { users: unknown[] } };
    assert.equal(adminListBody.data.users.length, 3);
  });

  it('enforces CSRF protection on state-changing authenticated requests', async () => {
    // Missing CSRF header -> 403
    const missingRes = await fetch(`${baseUrl}/users/me`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: studentCookies.header(),
      },
      body: JSON.stringify({ phone: '1112223333' }),
    });
    assert.equal(missingRes.status, 403);

    // Wrong CSRF header -> 403
    const badRes = await fetch(`${baseUrl}/users/me`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: studentCookies.header(),
        'x-csrf-token': 'invalid-csrf-token',
      },
      body: JSON.stringify({ phone: '1112223333' }),
    });
    assert.equal(badRes.status, 403);

    // Valid CSRF header -> 200
    const okRes = await fetch(`${baseUrl}/users/me`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: studentCookies.header(),
        'x-csrf-token': studentCsrf,
      },
      body: JSON.stringify({ phone: '1112223333' }),
    });
    assert.equal(okRes.status, 200);
  });

  it('logs out and invalidates the server-side session', async () => {
    const logoutRes = await fetch(`${baseUrl}/auth/logout`, {
      method: 'POST',
      headers: {
        Cookie: studentCookies.header(),
        'x-csrf-token': studentCsrf,
      },
    });
    assert.equal(logoutRes.status, 200);

    // Using the old cookie must now return 401
    const meRes = await fetch(`${baseUrl}/auth/me`, {
      headers: { Cookie: studentCookies.header() },
    });
    assert.equal(meRes.status, 401);
  });

  it('handles password reset expiry, valid reset, session revocation, and token reuse rejection', async () => {
    // Forgot-password always returns generic 200
    const forgotRes = await fetch(`${baseUrl}/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'alice@example.com' }),
    });
    assert.equal(forgotRes.status, 200);

    // Expired reset token must be rejected
    const expiredToken = generateSecureToken(32);
    await PasswordResetModel.create({
      userId: studentId,
      tokenHash: hashToken(expiredToken),
      expiresAt: new Date(Date.now() - 60_000),
      usedAt: null,
    });
    const expiredRes = await fetch(`${baseUrl}/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: expiredToken,
        newPassword: 'NewPassword456',
      }),
    });
    assert.equal(expiredRes.status, 400);

    // Create active session before resetting password
    const preResetLogin = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'alice@example.com', password: 'Password123' }),
    });
    const preResetCookies = parseCookies(getSetCookies(preResetLogin));

    // Valid reset token succeeds
    const validToken = generateSecureToken(32);
    await PasswordResetModel.create({
      userId: studentId,
      tokenHash: hashToken(validToken),
      expiresAt: new Date(Date.now() + 10 * 60_000),
      usedAt: null,
    });

    const resetRes = await fetch(`${baseUrl}/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: validToken,
        newPassword: 'NewPassword456',
      }),
    });
    assert.equal(resetRes.status, 200);

    // Old session must be revoked after password reset
    const oldSessionCheck = await fetch(`${baseUrl}/auth/me`, {
      headers: { Cookie: preResetCookies.header() },
    });
    assert.equal(oldSessionCheck.status, 401);

    // Reusing the same reset token must be rejected
    const reuseRes = await fetch(`${baseUrl}/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: validToken,
        newPassword: 'AnotherPassword789',
      }),
    });
    assert.equal(reuseRes.status, 400);

    // Logging in with the new password succeeds
    const newLoginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'alice@example.com',
        password: 'NewPassword456',
      }),
    });
    assert.equal(newLoginRes.status, 200);
  });
});
