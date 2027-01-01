import assert from 'node:assert/strict';
import fs from 'node:fs';
import { after, before, describe, it } from 'node:test';
import { Server } from 'node:http';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI =
  process.env.TEST_SECURITY_MONGODB_URI ?? 'mongodb://127.0.0.1:27017/smart_workshop_security_test';
process.env.LOG_LEVEL = 'silent';
process.env.RATE_LIMIT_MAX = '5000';
process.env.COOKIE_SECURE = 'false';
process.env.CERTIFICATE_DIR = './storage/test_sec_certificates';
process.env.UPLOAD_DIR = './storage/test_sec_uploads';

import { AuditLogModel as AuditLogModelType } from '../src/common/utils/audit';
import { WorkshopModel as WorkshopModelType } from '../src/modules/workshops/workshop.model';

let AuditLogModel: typeof AuditLogModelType;
let WorkshopModel: typeof WorkshopModelType;

interface AuthCtx {
  cookie: string;
  csrf: string;
  userId: string;
}

function extractCookies(res: Response): string {
  const headers = res.headers as unknown as { getSetCookie?: () => string[] };
  const list = typeof headers.getSetCookie === 'function' ? headers.getSetCookie() : [];
  return list
    .map((line) => line.split(';')[0])
    .filter(Boolean)
    .join('; ');
}

function authHeaders(ctx: AuthCtx, json = true): Record<string, string> {
  return {
    ...(json ? { 'Content-Type': 'application/json' } : {}),
    Cookie: ctx.cookie,
    'x-csrf-token': ctx.csrf,
  };
}

describe('Security Regression, 5-Role Matrix, Workflows & 75% Certificate Eligibility', () => {
  let server: Server;
  let baseUrl: string;

  let admin: AuthCtx;
  let coordA: AuthCtx;
  let coordB: AuthCtx;
  let trainerA: AuthCtx;
  let trainerB: AuthCtx;
  let studentBelow: AuthCtx;
  let studentExact: AuthCtx;
  let studentAbove: AuthCtx;
  let studentExcused: AuthCtx;
  let studentCancel: AuthCtx;

  let categoryId = '';
  let workshopId = '';
  const sessionIds: string[] = [];
  const SECRET_LINK = 'https://private-meet.example.com/ultra-secret-999';

  let regBelowId = '';
  let regExactId = '';
  let regAboveId = '';
  let regExcusedId = '';
  let regCancelId = '';

  async function loginAs(email: string, password: string): Promise<AuthCtx> {
    const res = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    assert.equal(res.status, 200, `Login failed for ${email}`);
    const body = (await res.json()) as {
      data: { user: { id: string }; csrfToken: string };
    };
    return {
      cookie: extractCookies(res),
      csrf: body.data.csrfToken,
      userId: body.data.user.id,
    };
  }

  async function registerStudent(name: string, email: string): Promise<AuthCtx> {
    const reg = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password: 'Password123' }),
    });
    assert.equal(reg.status, 201);
    return loginAs(email, 'Password123');
  }

  before(async () => {
    ({ AuditLogModel } = await import('../src/common/utils/audit'));
    ({ WorkshopModel } = await import('../src/modules/workshops/workshop.model'));
    const { UserModel } = await import('../src/modules/users/user.model');

    await mongoose.connect(process.env.MONGODB_URI!);
    await mongoose.connection.dropDatabase();

    await UserModel.create({
      name: 'Sec Admin',
      email: 'admin@sec.test',
      passwordHash: await bcrypt.hash('AdminPass123', 10),
      role: 'Administrator',
      status: 'active',
    });

    const { createApp } = await import('../src/app');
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

    admin = await loginAs('admin@sec.test', 'AdminPass123');

    for (const s of [
      { name: 'Coord A', email: 'coorda@sec.test', role: 'Coordinator' },
      { name: 'Coord B', email: 'coordb@sec.test', role: 'Coordinator' },
      { name: 'Trainer A', email: 'trainera@sec.test', role: 'Trainer' },
      { name: 'Trainer B', email: 'trainerb@sec.test', role: 'Trainer' },
    ]) {
      const r = await fetch(`${baseUrl}/users/staff`, {
        method: 'POST',
        headers: authHeaders(admin),
        body: JSON.stringify({ ...s, password: 'StaffPass123' }),
      });
      assert.equal(r.status, 201);
    }

    coordA = await loginAs('coorda@sec.test', 'StaffPass123');
    coordB = await loginAs('coordb@sec.test', 'StaffPass123');
    trainerA = await loginAs('trainera@sec.test', 'StaffPass123');
    trainerB = await loginAs('trainerb@sec.test', 'StaffPass123');

    studentBelow = await registerStudent('Below Student', 'below@sec.test');
    studentExact = await registerStudent('Exact Student', 'exact@sec.test');
    studentAbove = await registerStudent('Above Student', 'above@sec.test');
    studentExcused = await registerStudent('Excused Student', 'excused@sec.test');
    studentCancel = await registerStudent('Cancel Student', 'cancel@sec.test');

    // Setup category + active/inactive categories
    const catRes = await fetch(`${baseUrl}/categories`, {
      method: 'POST',
      headers: authHeaders(admin),
      body: JSON.stringify({ name: 'Security Engineering', slug: 'sec-eng' }),
    });
    assert.equal(catRes.status, 201);
    categoryId = ((await catRes.json()) as { data: { category: { id: string } } }).data.category.id;

    // Create Workshop with 4 sessions, capacity 10, eligibility 75%
    const wsRes = await fetch(`${baseUrl}/workshops`, {
      method: 'POST',
      headers: authHeaders(admin),
      body: JSON.stringify({
        categoryId,
        title: 'Security & Certs Workshop',
        slug: 'security-certs-workshop',
        description: 'Four-session workshop for security and 75% certificate testing.',
        mode: 'online',
        onlineMeetingLink: SECRET_LINK,
        capacity: 10,
        eligibilityPercentage: 75,
        coordinatorIds: [coordA.userId],
        trainerIds: [trainerA.userId],
      }),
    });
    assert.equal(wsRes.status, 201);
    workshopId = ((await wsRes.json()) as { data: { workshop: { id: string } } }).data.workshop.id;

    const now = Date.now();
    for (let i = 0; i < 4; i++) {
      const sRes = await fetch(`${baseUrl}/sessions`, {
        method: 'POST',
        headers: authHeaders(coordA),
        body: JSON.stringify({
          workshopId,
          title: `Session ${i + 1}`,
          // Session 2 (index 1) overrides trainer to Trainer B; others inherit Trainer A (null)
          trainerId: i === 1 ? trainerB.userId : null,
          startTime: new Date(now + i * 3600_000).toISOString(),
          endTime: new Date(now + (i + 1) * 3600_000).toISOString(),
          checkInOpenAt: new Date(now - 3600_000).toISOString(),
          checkInCloseAt: new Date(now + 10 * 3600_000).toISOString(),
        }),
      });
      assert.equal(sRes.status, 201);
      sessionIds.push(
        ((await sRes.json()) as { data: { session: { id: string } } }).data.session.id
      );
    }

    const pubRes = await fetch(`${baseUrl}/workshops/${workshopId}/publish`, {
      method: 'POST',
      headers: authHeaders(admin),
    });
    assert.equal(pubRes.status, 200);
  });

  after(async () => {
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
    fs.rmSync('./storage/test_sec_certificates', { recursive: true, force: true });
    fs.rmSync('./storage/test_sec_uploads', { recursive: true, force: true });
  });

  it('Phase 1: blocks cancelled registrations from accessing private meeting link in /my and /ticket', async () => {
    const regRes = await fetch(`${baseUrl}/registrations`, {
      method: 'POST',
      headers: authHeaders(studentCancel),
      body: JSON.stringify({ workshopId }),
    });
    assert.equal(regRes.status, 201);
    regCancelId = ((await regRes.json()) as { data: { registration: { id: string } } }).data
      .registration.id;

    // While Confirmed, student CAN see the meeting link in both /my and /ticket
    const myBefore = await fetch(`${baseUrl}/registrations/my`, {
      headers: { Cookie: studentCancel.cookie },
    });
    assert.equal(myBefore.status, 200);
    const myBeforeBody = (await myBefore.json()) as {
      data: { registrations: Array<{ workshopId: { onlineMeetingLink?: string } }> };
    };
    assert.equal(myBeforeBody.data.registrations[0].workshopId.onlineMeetingLink, SECRET_LINK);

    const ticketBefore = await fetch(`${baseUrl}/registrations/${regCancelId}/ticket`, {
      headers: { Cookie: studentCancel.cookie },
    });
    assert.equal(ticketBefore.status, 200);
    const ticketBeforeBody = (await ticketBefore.json()) as {
      data: { ticket: { workshop: { onlineMeetingLink?: string } } };
    };
    assert.equal(ticketBeforeBody.data.ticket.workshop.onlineMeetingLink, SECRET_LINK);

    // Cancel registration
    const cancelRes = await fetch(`${baseUrl}/registrations/${regCancelId}/cancel`, {
      method: 'POST',
      headers: authHeaders(studentCancel),
      body: JSON.stringify({ reason: 'Cannot attend' }),
    });
    assert.equal(cancelRes.status, 200);

    // After Cancellation, meeting link MUST NOT be exposed in /my OR /ticket
    const myAfter = await fetch(`${baseUrl}/registrations/my`, {
      headers: { Cookie: studentCancel.cookie },
    });
    assert.equal(myAfter.status, 200);
    const myAfterBody = (await myAfter.json()) as {
      data: { registrations: Array<{ workshopId: { onlineMeetingLink?: string } }> };
    };
    assert.equal(myAfterBody.data.registrations[0].workshopId.onlineMeetingLink, undefined);

    const ticketAfter = await fetch(`${baseUrl}/registrations/${regCancelId}/ticket`, {
      headers: { Cookie: studentCancel.cookie },
    });
    assert.equal(ticketAfter.status, 200);
    const ticketAfterBody = (await ticketAfter.json()) as {
      data: { ticket: { workshop: { onlineMeetingLink?: string } } };
    };
    assert.equal(ticketAfterBody.data.ticket.workshop.onlineMeetingLink, '');
  });

  it('Phase 1: enforces strict append-only audit logs against all update/delete methods', async () => {
    const entry = await AuditLogModel.create({
      actorId: new mongoose.Types.ObjectId(admin.userId),
      actorRole: 'Administrator',
      action: 'SECURITY_REGRESSION_TEST',
      entityType: 'Workshop',
      entityId: workshopId,
      reason: 'Verify immutability',
    });

    // Document save modification
    entry.action = 'TAMPERED';
    await assert.rejects(() => entry.save(), /immutable/i);

    // Update queries
    await assert.rejects(
      () => AuditLogModel.updateOne({ _id: entry._id }, { action: 'TAMPERED' }).exec(),
      /immutable/i
    );
    await assert.rejects(
      () => AuditLogModel.updateMany({ _id: entry._id }, { action: 'TAMPERED' }).exec(),
      /immutable/i
    );
    await assert.rejects(
      () => AuditLogModel.findOneAndUpdate({ _id: entry._id }, { action: 'TAMPERED' }).exec(),
      /immutable/i
    );
    await assert.rejects(
      () =>
        AuditLogModel.replaceOne(
          { _id: entry._id },
          { action: 'TAMPERED', entityType: 'Workshop', entityId: workshopId }
        ).exec(),
      /immutable/i
    );
    await assert.rejects(
      () =>
        AuditLogModel.findOneAndReplace(
          { _id: entry._id },
          { action: 'TAMPERED', entityType: 'Workshop', entityId: workshopId }
        ).exec(),
      /immutable/i
    );

    // Delete queries & document delete
    await assert.rejects(() => AuditLogModel.deleteOne({ _id: entry._id }).exec(), /immutable/i);
    await assert.rejects(() => AuditLogModel.deleteMany({ _id: entry._id }).exec(), /immutable/i);
    await assert.rejects(
      () => AuditLogModel.findOneAndDelete({ _id: entry._id }).exec(),
      /immutable/i
    );
    await assert.rejects(() => entry.deleteOne(), /immutable/i);

    // Confirm record still intact
    const found = await AuditLogModel.findById(entry._id);
    assert.ok(found);
    assert.equal(found.action, 'SECURITY_REGRESSION_TEST');
  });

  it('Phase 1: isolates unassigned Coordinator across all protected endpoints & blocks staff reassignment via PATCH /workshops/:id', async () => {
    // Unassigned Coordinator B is denied across workshop, session, registration, attendance, certificate, report endpoints
    const checks: Array<[string, string, unknown?]> = [
      ['GET', `/workshops/${workshopId}`],
      ['PATCH', `/workshops/${workshopId}`, { title: 'Hijacked Title' }],
      ['GET', `/sessions?workshopId=${workshopId}`],
      ['POST', `/sessions`, { workshopId, title: 'Rogue Session', startTime: new Date().toISOString(), endTime: new Date(Date.now() + 3600_000).toISOString() }],
      ['PATCH', `/sessions/${sessionIds[0]}`, { title: 'Tampered' }],
      ['GET', `/registrations?workshopId=${workshopId}`],
      ['GET', `/registrations/export?workshopId=${workshopId}`],
      ['GET', `/attendance/sessions/${sessionIds[0]}/roster`],
      ['GET', `/attendance/workshops/${workshopId}/eligibility`],
      ['POST', `/attendance/sessions/${sessionIds[0]}/finalize`],
      ['GET', `/certificates?workshopId=${workshopId}`],
      ['GET', `/certificates/workshops/${workshopId}/eligible`],
      ['POST', `/certificates/submit-batch`, { workshopId }],
      ['GET', `/reports/registrations?workshopId=${workshopId}`],
      ['GET', `/reports/attendance?workshopId=${workshopId}`],
      ['GET', `/reports/certificates?workshopId=${workshopId}`],
    ];

    for (const [method, path, body] of checks) {
      const res = await fetch(`${baseUrl}${path}`, {
        method,
        headers: authHeaders(coordB, Boolean(body)),
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      assert.equal(res.status, 403, `Expected 403 for unassigned Coord B on ${method} ${path}, got ${res.status}`);
    }

    // Invalid workshopId returns 400 (never silently falls through)
    for (const path of [
      '/registrations/export?workshopId=not-an-id',
      '/certificates?workshopId=not-an-id',
      '/reports/registrations?workshopId=not-an-id',
      '/reports/attendance?workshopId=not-an-id',
      '/reports/certificates?workshopId=not-an-id',
    ]) {
      const res = await fetch(`${baseUrl}${path}`, {
        headers: { Cookie: admin.cookie },
      });
      assert.equal(res.status, 400, `Expected 400 for invalid workshopId on ${path}, got ${res.status}`);
    }

    // Assigned Coordinator A CANNOT reassign coordinatorIds or trainerIds via PATCH /workshops/:id
    const patchStaffAttempt = await fetch(`${baseUrl}/workshops/${workshopId}`, {
      method: 'PATCH',
      headers: authHeaders(coordA),
      body: JSON.stringify({
        coordinatorIds: [coordB.userId],
        trainerIds: [trainerB.userId],
      }),
    });
    assert.equal(patchStaffAttempt.status, 200);
    const dbWorkshop = await WorkshopModel.findById(workshopId);
    assert.deepEqual(dbWorkshop?.coordinatorIds.map(String), [coordA.userId]);
    assert.deepEqual(dbWorkshop?.trainerIds.map(String), [trainerA.userId]);
  });

  it('Phase 1 & 2: blocks Visitor/non-admin from inactive categories, enforces CORS error code, and verifies 5-role matrix', async () => {
    // Visitor cannot view inactive categories
    const catInactiveVisitor = await fetch(`${baseUrl}/categories?includeInactive=true`);
    assert.equal(catInactiveVisitor.status, 403);

    // Student cannot view inactive categories
    const catInactiveStudent = await fetch(`${baseUrl}/categories?includeInactive=true`, {
      headers: { Cookie: studentAbove.cookie },
    });
    assert.equal(catInactiveStudent.status, 403);

    // Admin CAN view inactive categories
    const catInactiveAdmin = await fetch(`${baseUrl}/categories?includeInactive=true`, {
      headers: { Cookie: admin.cookie },
    });
    assert.equal(catInactiveAdmin.status, 200);

    // Disallowed CORS origin returns 403 CORS_ORIGIN_DENIED
    const corsRes = await fetch(`${baseUrl}/health`, {
      headers: { Origin: 'https://evil.example.com' },
    });
    assert.equal(corsRes.status, 403);

    // Visitor: permitted on public routes, blocked (401) on protected routes
    assert.equal((await fetch(`${baseUrl}/workshops/public`)).status, 200);
    assert.equal((await fetch(`${baseUrl}/certificates/verify/CERT-DOES-NOT-EXIST`)).status, 200);
    assert.equal((await fetch(`${baseUrl}/users/me`)).status, 401);
    assert.equal((await fetch(`${baseUrl}/workshops`)).status, 401);
    assert.equal((await fetch(`${baseUrl}/reports/dashboard`)).status, 401);
    assert.equal((await fetch(`${baseUrl}/support/audit-logs`)).status, 401);

    // Student: permitted own routes, blocked (403) on staff/admin routes
    assert.equal((await fetch(`${baseUrl}/users/me`, { headers: { Cookie: studentAbove.cookie } })).status, 200);
    assert.equal((await fetch(`${baseUrl}/workshops`, { headers: { Cookie: studentAbove.cookie } })).status, 403);
    assert.equal((await fetch(`${baseUrl}/reports/dashboard`, { headers: { Cookie: studentAbove.cookie } })).status, 403);
    assert.equal((await fetch(`${baseUrl}/support/audit-logs`, { headers: { Cookie: studentAbove.cookie } })).status, 403);

    // Trainer: permitted assigned workshop/sessions, blocked (403) on admin/coordinator routes
    assert.equal((await fetch(`${baseUrl}/workshops`, { headers: { Cookie: trainerA.cookie } })).status, 200);
    assert.equal((await fetch(`${baseUrl}/reports/dashboard`, { headers: { Cookie: trainerA.cookie } })).status, 403);
    assert.equal((await fetch(`${baseUrl}/support/audit-logs`, { headers: { Cookie: trainerA.cookie } })).status, 403);

    // Coordinator: permitted dashboard/audit? No audit logs (403), YES dashboard (200)
    assert.equal((await fetch(`${baseUrl}/reports/dashboard`, { headers: { Cookie: coordA.cookie } })).status, 200);
    assert.equal((await fetch(`${baseUrl}/support/audit-logs`, { headers: { Cookie: coordA.cookie } })).status, 403);
  });

  it('Phase 3: enforces session-level Trainer override and rejects invalid trainerId', async () => {
    // Register the 4 students for attendance & certificate testing
    for (const [ctx, consent, setter] of [
      [studentBelow, false, (id: string) => { regBelowId = id; }],
      [studentExact, false, (id: string) => { regExactId = id; }],
      [studentAbove, true, (id: string) => { regAboveId = id; }],
      [studentExcused, false, (id: string) => { regExcusedId = id; }],
    ] as const) {
      const r = await fetch(`${baseUrl}/registrations`, {
        method: 'POST',
        headers: authHeaders(ctx),
        body: JSON.stringify({ workshopId, certificateConsent: consent }),
      });
      assert.equal(r.status, 201);
      setter(((await r.json()) as { data: { registration: { id: string } } }).data.registration.id);
    }

    // Invalid trainerId (using student user ID) rejected with 400
    const badTrainerSession = await fetch(`${baseUrl}/sessions`, {
      method: 'POST',
      headers: authHeaders(coordA),
      body: JSON.stringify({
        workshopId,
        title: 'Bad Trainer Session',
        trainerId: studentAbove.userId,
        startTime: new Date().toISOString(),
        endTime: new Date(Date.now() + 3600_000).toISOString(),
      }),
    });
    assert.equal(badTrainerSession.status, 400);

    // GET /sessions scopes Trainer A to sessions 0, 2, 3 (trainerId=null, inherited from workshop)
    const tASessionsRes = await fetch(`${baseUrl}/sessions`, {
      headers: { Cookie: trainerA.cookie },
    });
    assert.equal(tASessionsRes.status, 200);
    const tASessions = ((await tASessionsRes.json()) as { data: { sessions: Array<{ id: string }> } })
      .data.sessions.map((s) => s.id);
    assert.ok(tASessions.includes(sessionIds[0]));
    assert.ok(!tASessions.includes(sessionIds[1]), 'Trainer A must NOT see overridden Session 2');

    // GET /sessions scopes Trainer B to session 1 (override)
    const tBSessionsRes = await fetch(`${baseUrl}/sessions`, {
      headers: { Cookie: trainerB.cookie },
    });
    assert.equal(tBSessionsRes.status, 200);
    const tBSessions = ((await tBSessionsRes.json()) as { data: { sessions: Array<{ id: string }> } })
      .data.sessions.map((s) => s.id);
    assert.deepEqual(tBSessions, [sessionIds[1]]);

    // Trainer A CAN mark Session 1 (inherited), CANNOT mark Session 2 (overridden to Trainer B)
    const tAMarkS1 = await fetch(`${baseUrl}/attendance/manual`, {
      method: 'POST',
      headers: authHeaders(trainerA),
      body: JSON.stringify({ sessionId: sessionIds[0], registrationId: regAboveId, status: 'Present' }),
    });
    assert.equal(tAMarkS1.status, 201);

    const tAMarkS2 = await fetch(`${baseUrl}/attendance/manual`, {
      method: 'POST',
      headers: authHeaders(trainerA),
      body: JSON.stringify({ sessionId: sessionIds[1], registrationId: regAboveId, status: 'Present' }),
    });
    assert.equal(tAMarkS2.status, 403);

    // Trainer B CAN mark Session 2 (override)
    const tBMarkS2 = await fetch(`${baseUrl}/attendance/manual`, {
      method: 'POST',
      headers: authHeaders(trainerB),
      body: JSON.stringify({ sessionId: sessionIds[1], registrationId: regAboveId, status: 'Present' }),
    });
    assert.equal(tBMarkS2.status, 201);

    // Duplicate manual marking rejected with 409
    const dupMark = await fetch(`${baseUrl}/attendance/manual`, {
      method: 'POST',
      headers: authHeaders(trainerB),
      body: JSON.stringify({ sessionId: sessionIds[1], registrationId: regAboveId, status: 'Present' }),
    });
    assert.equal(dupMark.status, 409);
  });

  it('Phase 4: verifies 75% attendance boundary (50%, 75%, 100%, Excused), Admin approval, masking & revocation', async () => {
    const mark = async (sessionIdx: number, registrationId: string, status: string) => {
      const r = await fetch(`${baseUrl}/attendance/manual`, {
        method: 'POST',
        headers: authHeaders(coordA),
        body: JSON.stringify({ sessionId: sessionIds[sessionIdx], registrationId, status }),
      });
      assert.equal(r.status, 201);
    };

    // Student Above already has S1 & S2 Present -> add S3 & S4 Present (100%)
    await mark(2, regAboveId, 'Present');
    await mark(3, regAboveId, 'Present');

    // Student Exact: 3/4 Present (75%)
    await mark(0, regExactId, 'Present');
    await mark(1, regExactId, 'Present');
    await mark(2, regExactId, 'Present');

    // Student Below: 2/4 Present (50%)
    await mark(0, regBelowId, 'Present');
    await mark(1, regBelowId, 'Present');

    // Student Excused: 2/4 Present + 2/4 Excused (50% Present -> NOT eligible)
    await mark(0, regExcusedId, 'Present');
    await mark(1, regExcusedId, 'Present');
    await mark(2, regExcusedId, 'Excused');
    await mark(3, regExcusedId, 'Excused');

    // Finalize all 4 sessions
    for (const sid of sessionIds) {
      const f = await fetch(`${baseUrl}/attendance/sessions/${sid}/finalize`, {
        method: 'POST',
        headers: authHeaders(coordA),
      });
      assert.equal(f.status, 200);
    }

    // Complete workshop
    assert.equal(
      (await fetch(`${baseUrl}/workshops/${workshopId}/complete`, { method: 'POST', headers: authHeaders(admin) })).status,
      200
    );

    // Coordinator can submit eligible batch (PendingApproval) -> should be 2 (Exact & Above)
    const batchSubmit = await fetch(`${baseUrl}/certificates/submit-batch`, {
      method: 'POST',
      headers: authHeaders(coordA),
      body: JSON.stringify({ workshopId }),
    });
    assert.equal(batchSubmit.status, 201);
    assert.equal(
      ((await batchSubmit.json()) as { data: { submittedCount: number } }).data.submittedCount,
      2
    );

    // Coordinator CANNOT issue certificates (Admin only)
    const coordIssue = await fetch(`${baseUrl}/certificates/issue`, {
      method: 'POST',
      headers: authHeaders(coordA),
      body: JSON.stringify({ registrationId: regExactId }),
    });
    assert.equal(coordIssue.status, 403);

    // Admin CANNOT issue to 50% Below or 50% + Excused
    assert.equal(
      (await fetch(`${baseUrl}/certificates/issue`, {
        method: 'POST',
        headers: authHeaders(admin),
        body: JSON.stringify({ registrationId: regBelowId }),
      })).status,
      400
    );
    assert.equal(
      (await fetch(`${baseUrl}/certificates/issue`, {
        method: 'POST',
        headers: authHeaders(admin),
        body: JSON.stringify({ registrationId: regExcusedId }),
      })).status,
      400
    );

    // Admin batch issues the 2 eligible certificates (Exact 75% and Above 100%)
    const batchIssue = await fetch(`${baseUrl}/certificates/issue-batch`, {
      method: 'POST',
      headers: authHeaders(admin),
      body: JSON.stringify({ workshopId }),
    });
    assert.equal(batchIssue.status, 200);
    const issuedBody = (await batchIssue.json()) as {
      data: { issuedCount: number; skippedCount: number; certificates: Array<{ id: string; certificateId: string; registrationId: string }> };
    };
    assert.equal(issuedBody.data.issuedCount, 2);
    assert.equal(issuedBody.data.skippedCount, 2);

    // Verify public masking: Exact (consent=false) is masked, Above (consent=true) is full name
    const exactCert = issuedBody.data.certificates.find((c) => c.registrationId === regExactId)!;
    const aboveCert = issuedBody.data.certificates.find((c) => c.registrationId === regAboveId)!;

    const verifyExact = (await (await fetch(`${baseUrl}/certificates/verify/${exactCert.certificateId}`)).json()) as {
      data: { status: string; certificate: { participantName: string } };
    };
    assert.equal(verifyExact.data.status, 'Valid');
    assert.notEqual(verifyExact.data.certificate.participantName, 'Exact Student');
    assert.match(verifyExact.data.certificate.participantName, /\*/);

    const verifyAbove = (await (await fetch(`${baseUrl}/certificates/verify/${aboveCert.certificateId}`)).json()) as {
      data: { status: string; certificate: { participantName: string } };
    };
    assert.equal(verifyAbove.data.status, 'Valid');
    assert.equal(verifyAbove.data.certificate.participantName, 'Above Student');

    // Revoke Exact certificate and verify status becomes Revoked
    const revokeRes = await fetch(`${baseUrl}/certificates/${exactCert.id}/revoke`, {
      method: 'POST',
      headers: authHeaders(admin),
      body: JSON.stringify({ reason: 'Audit revocation test' }),
    });
    assert.equal(revokeRes.status, 200);

    const verifyRevoked = (await (await fetch(`${baseUrl}/certificates/verify/${exactCert.certificateId}`)).json()) as {
      data: { status: string };
    };
    assert.equal(verifyRevoked.data.status, 'Revoked');

    // Rejecting an already Issued certificate via /:id/reject must fail with 400
    const rejectIssued = await fetch(`${baseUrl}/certificates/${aboveCert.id}/reject`, {
      method: 'POST',
      headers: authHeaders(admin),
      body: JSON.stringify({ reason: 'Cannot reject issued' }),
    });
    assert.equal(rejectIssued.status, 400);
  });

  it('Pending -> Rejected workflow prevents issuance and marks certificate Rejected', async () => {
    const s1 = await registerStudent('Reject Student', 'reject.stu@sec.test');

    const wRes = await fetch(`${baseUrl}/workshops`, {
      method: 'POST',
      headers: authHeaders(admin),
      body: JSON.stringify({
        categoryId,
        title: 'Reject Flow Workshop',
        slug: 'reject-flow-workshop',
        description: 'Workshop to verify Pending to Rejected certificate workflow.',
        mode: 'online',
        onlineMeetingLink: 'https://meet.example.com/reject',
        capacity: 10,
        eligibilityPercentage: 75,
        coordinatorIds: [coordA.userId],
      }),
    });
    assert.equal(wRes.status, 201);
    const wid = ((await wRes.json()) as { data: { workshop: { id: string } } }).data.workshop.id;

    const sessRes = await fetch(`${baseUrl}/sessions`, {
      method: 'POST',
      headers: authHeaders(admin),
      body: JSON.stringify({
        workshopId: wid,
        title: 'Only Session',
        startTime: new Date(Date.now() - 7200_000).toISOString(),
        endTime: new Date(Date.now() - 3600_000).toISOString(),
      }),
    });
    assert.equal(sessRes.status, 201);
    const sid = ((await sessRes.json()) as { data: { session: { id: string } } }).data.session.id;

    await fetch(`${baseUrl}/workshops/${wid}/publish`, { method: 'POST', headers: authHeaders(admin) });
    const regRes = await fetch(`${baseUrl}/registrations`, {
      method: 'POST',
      headers: authHeaders(s1),
      body: JSON.stringify({ workshopId: wid, certificateConsent: true }),
    });
    const regId = ((await regRes.json()) as { data: { registration: { id: string } } }).data.registration.id;

    await fetch(`${baseUrl}/attendance/manual`, {
      method: 'POST',
      headers: authHeaders(coordA),
      body: JSON.stringify({ sessionId: sid, registrationId: regId, status: 'Present' }),
    });
    await fetch(`${baseUrl}/attendance/sessions/${sid}/finalize`, { method: 'POST', headers: authHeaders(coordA) });
    await fetch(`${baseUrl}/workshops/${wid}/complete`, { method: 'POST', headers: authHeaders(admin) });

    // Submit batch -> creates PendingApproval
    const subRes = await fetch(`${baseUrl}/certificates/submit-batch`, {
      method: 'POST',
      headers: authHeaders(coordA),
      body: JSON.stringify({ workshopId: wid }),
    });
    assert.equal(subRes.status, 201);
    const pendingCertId = ((await subRes.json()) as { data: { certificates: Array<{ id: string }> } }).data.certificates[0].id;

    // Admin rejects PendingApproval -> Rejected
    const rejRes = await fetch(`${baseUrl}/certificates/${pendingCertId}/reject`, {
      method: 'POST',
      headers: authHeaders(admin),
      body: JSON.stringify({ reason: 'Incomplete project submission' }),
    });
    assert.equal(rejRes.status, 200);
    const rejData = (await rejRes.json()) as { data: { certificate: { status: string; revokeReason: string } } };
    assert.equal(rejData.data.certificate.status, 'Rejected');
    assert.equal(rejData.data.certificate.revokeReason, 'Incomplete project submission');

    // Rejected certificate cannot be issued afterward
    const issueRejected = await fetch(`${baseUrl}/certificates/issue`, {
      method: 'POST',
      headers: authHeaders(admin),
      body: JSON.stringify({ registrationId: regId }),
    });
    assert.equal(issueRejected.status, 400);
  });
});
