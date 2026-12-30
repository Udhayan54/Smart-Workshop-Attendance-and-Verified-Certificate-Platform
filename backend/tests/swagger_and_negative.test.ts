import assert from 'node:assert/strict';
import fs from 'node:fs';
import { after, before, describe, it } from 'node:test';
import { Server } from 'node:http';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';

process.env.NODE_ENV = 'test';
process.env.SWAGGER_ENABLED = 'true';
process.env.MONGODB_URI =
  process.env.TEST_SWAGGER_MONGODB_URI ?? 'mongodb://127.0.0.1:27017/smart_workshop_swagger_test';
process.env.LOG_LEVEL = 'silent';
process.env.RATE_LIMIT_MAX = '5000';
process.env.COOKIE_SECURE = 'false';
process.env.CERTIFICATE_DIR = './storage/test_sw_certificates';
process.env.UPLOAD_DIR = './storage/test_sw_uploads';

import type { AuditLogModel as AuditLogModelType } from '../src/common/utils/audit';

let AuditLogModel: typeof AuditLogModelType;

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

describe('Swagger UI Integration, 17-Step Workflow & Negative Testing', () => {
  let server: Server;
  let originUrl: string;
  let baseUrl: string;

  let admin: AuthCtx;
  let coordA: AuthCtx;
  let coordB: AuthCtx;
  let trainerA: AuthCtx;
  let trainerB: AuthCtx;
  let sBelow: AuthCtx;
  let sExact: AuthCtx;
  let sAbove: AuthCtx;
  let sExtra: AuthCtx;

  async function loginAs(email: string, password: string): Promise<AuthCtx> {
    const res = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as { data: { user: { id: string }; csrfToken: string } };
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
    const { UserModel } = await import('../src/modules/users/user.model');
    const { createApp } = await import('../src/app');

    await mongoose.connect(process.env.MONGODB_URI!);
    await mongoose.connection.dropDatabase();

    await UserModel.create({
      name: 'Swagger Admin',
      email: 'admin@sw.test',
      passwordHash: await bcrypt.hash('AdminPass123', 10),
      role: 'Administrator',
      status: 'active',
    });

    const app = createApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (addr && typeof addr === 'object') {
          originUrl = `http://127.0.0.1:${addr.port}`;
          baseUrl = `${originUrl}/api/v1`;
        }
        resolve();
      });
    });

    admin = await loginAs('admin@sw.test', 'AdminPass123');
  });

  after(async () => {
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
    fs.rmSync('./storage/test_sw_certificates', { recursive: true, force: true });
    fs.rmSync('./storage/test_sw_uploads', { recursive: true, force: true });
  });

  it('serves Swagger UI at /api-docs and valid OpenAPI 3.0.3 spec at /api-docs.json with all 82 operations', async () => {
    const uiRes = await fetch(`${originUrl}/api-docs/`);
    assert.equal(uiRes.status, 200);
    const html = await uiRes.text();
    assert.match(html, /swagger-ui/i);

    const specRes = await fetch(`${originUrl}/api-docs.json`);
    assert.equal(specRes.status, 200);
    const spec = (await specRes.json()) as {
      openapi: string;
      servers: Array<{ url: string }>;
      components: { securitySchemes: Record<string, unknown> };
      paths: Record<string, Record<string, unknown>>;
    };
    assert.equal(spec.openapi, '3.0.3');
    assert.ok(spec.servers[0].url.endsWith('/api/v1'));
    assert.ok(spec.components.securitySchemes.cookieAuth);
    assert.ok(spec.components.securitySchemes.csrfToken);
    assert.equal(spec.components.securitySchemes.bearerAuth, undefined);

    let operationCount = 0;
    for (const methods of Object.values(spec.paths)) {
      operationCount += Object.keys(methods).length;
    }
    assert.equal(operationCount, 82, `Expected 82 documented operations, got ${operationCount}`);
  });

  it('allows trusted origins (3000, 3001, 5000) with credentials, blocks untrusted origins, and completes Swagger login + CSRF flow', async () => {
    // Trusted origins accepted with exact ACAO and ACAC: true (never wildcard)
    for (const trustedOrigin of [
      'http://localhost:3000',
      'http://localhost:3001',
      'http://localhost:5000',
    ]) {
      const res = await fetch(`${baseUrl}/health`, {
        headers: { Origin: trustedOrigin },
      });
      assert.equal(res.status, 200, `Expected 200 for trusted origin ${trustedOrigin}`);
      assert.equal(res.headers.get('access-control-allow-origin'), trustedOrigin);
      assert.equal(res.headers.get('access-control-allow-credentials'), 'true');
    }

    // Untrusted origin rejected with 403 CORS_ORIGIN_DENIED
    const untrustedRes = await fetch(`${baseUrl}/health`, {
      headers: { Origin: 'https://untrusted.example.com' },
    });
    assert.equal(untrustedRes.status, 403);
    const untrustedBody = (await untrustedRes.json()) as {
      success: boolean;
      error: { code: string };
    };
    assert.equal(untrustedBody.success, false);
    assert.equal(untrustedBody.error.code, 'CORS_ORIGIN_DENIED');

    // Swagger-origin login succeeds and issues session + CSRF cookies
    const loginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:5000',
      },
      body: JSON.stringify({ email: 'admin@sw.test', password: 'AdminPass123' }),
    });
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.headers.get('access-control-allow-origin'), 'http://localhost:5000');
    assert.equal(loginRes.headers.get('access-control-allow-credentials'), 'true');

    const cookies = extractCookies(loginRes);
    assert.match(cookies, /sw\.sid=/);
    assert.match(cookies, /sw\.csrf=/);
    const loginBody = (await loginRes.json()) as { data: { csrfToken: string } };
    const csrfToken = loginBody.data.csrfToken;
    assert.ok(csrfToken.length >= 32);

    // Authenticated state-changing request WITHOUT CSRF token is rejected (403)
    const noCsrfRes = await fetch(`${baseUrl}/users/me`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:5000',
        Cookie: cookies,
      },
      body: JSON.stringify({ institution: 'Test Org' }),
    });
    assert.equal(noCsrfRes.status, 403);

    // Authenticated state-changing request WITH valid CSRF token succeeds (200)
    const withCsrfRes = await fetch(`${baseUrl}/users/me`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:5000',
        Cookie: cookies,
        'x-csrf-token': csrfToken,
      },
      body: JSON.stringify({ institution: 'Test Org' }),
    });
    assert.equal(withCsrfRes.status, 200);

    // Update global admin context since re-login revoked previous session
    admin = { ...admin, cookie: cookies, csrf: csrfToken };
  });

  it('executes complete 17-step workflow and all required negative tests', async () => {
    // Negative: Invalid login credentials -> 401
    const badLogin = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@sw.test', password: 'WrongPassword' }),
    });
    assert.equal(badLogin.status, 401);

    // Negative: Missing required fields -> 400
    const missingFields = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'incomplete@sw.test' }),
    });
    assert.equal(missingFields.status, 400);

    // Negative: Unauthorized API access -> 401
    assert.equal((await fetch(`${baseUrl}/workshops`)).status, 401);

    // Step 1-2: Admin creates category & draft workshop (capacity=3 for capacity-exceeded test)
    const catRes = await fetch(`${baseUrl}/categories`, {
      method: 'POST',
      headers: authHeaders(admin),
      body: JSON.stringify({ name: 'Cloud Security', slug: 'cloud-security' }),
    });
    assert.equal(catRes.status, 201);
    const categoryId = ((await catRes.json()) as { data: { category: { id: string } } }).data.category.id;

    // Create staff
    for (const s of [
      { name: 'Coord A', email: 'coorda@sw.test', role: 'Coordinator' },
      { name: 'Coord B', email: 'coordb@sw.test', role: 'Coordinator' },
      { name: 'Trainer A', email: 'trainera@sw.test', role: 'Trainer' },
      { name: 'Trainer B', email: 'trainerb@sw.test', role: 'Trainer' },
    ]) {
      assert.equal(
        (await fetch(`${baseUrl}/users/staff`, {
          method: 'POST',
          headers: authHeaders(admin),
          body: JSON.stringify({ ...s, password: 'StaffPass123' }),
        })).status,
        201
      );
    }
    coordA = await loginAs('coorda@sw.test', 'StaffPass123');
    coordB = await loginAs('coordb@sw.test', 'StaffPass123');
    trainerA = await loginAs('trainera@sw.test', 'StaffPass123');
    trainerB = await loginAs('trainerb@sw.test', 'StaffPass123');

    const wsRes = await fetch(`${baseUrl}/workshops`, {
      method: 'POST',
      headers: authHeaders(admin),
      body: JSON.stringify({
        categoryId,
        title: 'Swagger Verified Workshop',
        slug: 'swagger-verified-workshop',
        description: 'Full 17-step verification workshop.',
        mode: 'online',
        onlineMeetingLink: 'https://private.example.com/sw-room',
        capacity: 3,
        eligibilityPercentage: 75,
      }),
    });
    assert.equal(wsRes.status, 201);
    const workshopId = ((await wsRes.json()) as { data: { workshop: { id: string } } }).data.workshop.id;

    // Step 3 & 6: Assign Trainer A and Coordinator A
    assert.equal(
      (await fetch(`${baseUrl}/workshops/${workshopId}/staff`, {
        method: 'PATCH',
        headers: authHeaders(admin),
        body: JSON.stringify({ trainerIds: [trainerA.userId], coordinatorIds: [coordA.userId] }),
      })).status,
      200
    );

    // Step 4 & 5: Create 4 sessions (session 2 overrides trainer to Trainer B)
    const now = Date.now();
    const sessionIds: string[] = [];
    for (let i = 0; i < 4; i++) {
      const sRes = await fetch(`${baseUrl}/sessions`, {
        method: 'POST',
        headers: authHeaders(coordA),
        body: JSON.stringify({
          workshopId,
          title: `Session ${i + 1}`,
          trainerId: i === 1 ? trainerB.userId : null,
          startTime: new Date(now + i * 3600_000).toISOString(),
          endTime: new Date(now + (i + 1) * 3600_000).toISOString(),
          checkInOpenAt: new Date(now - 3600_000).toISOString(),
          checkInCloseAt: new Date(now + 10 * 3600_000).toISOString(),
        }),
      });
      assert.equal(sRes.status, 201);
      sessionIds.push(((await sRes.json()) as { data: { session: { id: string } } }).data.session.id);
    }

    // Step 7: Publish workshop
    assert.equal(
      (await fetch(`${baseUrl}/workshops/${workshopId}/publish`, {
        method: 'POST',
        headers: authHeaders(admin),
      })).status,
      200
    );

    // Step 8: Student registration and login (4 students; capacity=3)
    sBelow = await registerStudent('Student Below', 'sbelow@sw.test');
    sExact = await registerStudent('Student Exact', 'sexact@sw.test');
    sAbove = await registerStudent('Student Above', 'sabove@sw.test');
    sExtra = await registerStudent('Student Extra', 'sextra@sw.test');

    // Negative: Invalid role permissions (Student cannot create workshop)
    assert.equal(
      (await fetch(`${baseUrl}/workshops`, {
        method: 'POST',
        headers: authHeaders(sBelow),
        body: JSON.stringify({}),
      })).status,
      403
    );

    // Step 9: Enrollment (3 students fill capacity)
    const enroll = async (ctx: AuthCtx, consent = false) => {
      const r = await fetch(`${baseUrl}/registrations`, {
        method: 'POST',
        headers: authHeaders(ctx),
        body: JSON.stringify({ workshopId, certificateConsent: consent }),
      });
      assert.equal(r.status, 201);
      return ((await r.json()) as { data: { registration: { id: string; registrationRef: string; ticketToken: string } } }).data.registration;
    };
    const regBelow = await enroll(sBelow, false);
    const regExact = await enroll(sExact, false);
    const regAbove = await enroll(sAbove, true);

    // Negative: Duplicate registration -> 409
    assert.equal(
      (await fetch(`${baseUrl}/registrations`, {
        method: 'POST',
        headers: authHeaders(sAbove),
        body: JSON.stringify({ workshopId }),
      })).status,
      409
    );

    // Negative: Workshop capacity exceeded -> 409
    assert.equal(
      (await fetch(`${baseUrl}/registrations`, {
        method: 'POST',
        headers: authHeaders(sExtra),
        body: JSON.stringify({ workshopId }),
      })).status,
      409
    );

    // Step 10: QR ticket generation
    const ticketRes = await fetch(`${baseUrl}/registrations/${regAbove.id}/ticket`, {
      headers: { Cookie: sAbove.cookie },
    });
    assert.equal(ticketRes.status, 200);
    const ticketData = ((await ticketRes.json()) as { data: { ticket: { qrDataUrl: string } } }).data.ticket;
    assert.match(ticketData.qrDataUrl, /^data:image\/png;base64,/);

    // Negative: Unassigned Coordinator B denied
    assert.equal(
      (await fetch(`${baseUrl}/attendance/sessions/${sessionIds[0]}/roster`, {
        headers: { Cookie: coordB.cookie },
      })).status,
      403
    );

    // Negative: Student cannot verify QR check-in -> 403 FORBIDDEN
    assert.equal(
      (await fetch(`${baseUrl}/attendance/check-in`, {
        method: 'POST',
        headers: authHeaders(sAbove),
        body: JSON.stringify({ sessionId: sessionIds[1], ticketToken: regAbove.ticketToken }),
      })).status,
      403
    );

    // Negative: Mismatched workshopId & sessionId -> 400 SESSION_WORKSHOP_MISMATCH
    const mismatchRes = await fetch(`${baseUrl}/attendance/check-in`, {
      method: 'POST',
      headers: authHeaders(admin),
      body: JSON.stringify({
        sessionId: sessionIds[0],
        workshopId: categoryId, // valid ObjectId, wrong workshop
        ticketToken: regAbove.ticketToken,
      }),
    });
    assert.equal(mismatchRes.status, 400);

    // Negative: Invalid registration reference -> 404 INVALID_TICKET
    assert.equal(
      (await fetch(`${baseUrl}/attendance/check-in`, {
        method: 'POST',
        headers: authHeaders(admin),
        body: JSON.stringify({ sessionId: sessionIds[0], ticketToken: 'REG-DOESNOTEXIST' }),
      })).status,
      404
    );

    // Admin CAN verify QR check-in using registrationRef (REG-...)
    const adminRefCheckIn = await fetch(`${baseUrl}/attendance/check-in`, {
      method: 'POST',
      headers: authHeaders(admin),
      body: JSON.stringify({
        sessionId: sessionIds[0],
        workshopId,
        ticketToken: regExact.registrationRef,
      }),
    });
    assert.equal(adminRefCheckIn.status, 201);

    // Roster returns accurate summary counts (including pendingCount)
    const rosterRes = await fetch(`${baseUrl}/attendance/sessions/${sessionIds[0]}/roster`, {
      headers: { Cookie: admin.cookie },
    });
    assert.equal(rosterRes.status, 200);
    const rosterSummary = ((await rosterRes.json()) as {
      data: { summary: { totalConfirmed: number; presentCount: number; pendingCount: number } };
    }).data.summary;
    assert.equal(rosterSummary.totalConfirmed, 3);
    assert.equal(rosterSummary.presentCount, 1);
    assert.equal(rosterSummary.pendingCount, 2);

    // Step 5 verification: Trainer A denied on overridden session 2; Trainer B allowed
    assert.equal(
      (await fetch(`${baseUrl}/attendance/check-in`, {
        method: 'POST',
        headers: authHeaders(trainerA),
        body: JSON.stringify({ sessionId: sessionIds[1], ticketToken: regAbove.ticketToken }),
      })).status,
      403
    );
    assert.equal(
      (await fetch(`${baseUrl}/attendance/check-in`, {
        method: 'POST',
        headers: authHeaders(trainerB),
        body: JSON.stringify({ sessionId: sessionIds[1], ticketToken: regAbove.ticketToken }),
      })).status,
      201
    );

    // Step 11: Coordinator marks attendance
    const mark = async (idx: number, registrationId: string, status: string) => {
      assert.equal(
        (await fetch(`${baseUrl}/attendance/manual`, {
          method: 'POST',
          headers: authHeaders(coordA),
          body: JSON.stringify({ sessionId: sessionIds[idx], registrationId, status }),
        })).status,
        201
      );
    };
    // Above: 4/4 (100%)
    await mark(0, regAbove.id, 'Present');
    await mark(2, regAbove.id, 'Present');
    await mark(3, regAbove.id, 'Present');
    // Exact: 3/4 (75%) — session 0 already checked in by Admin via registrationRef above
    await mark(1, regExact.id, 'Present');
    await mark(2, regExact.id, 'Present');
    // Below: 2/4 (50%)
    await mark(0, regBelow.id, 'Present');
    await mark(1, regBelow.id, 'Present');

    // Negative: Duplicate attendance -> 409 (manual)
    assert.equal(
      (await fetch(`${baseUrl}/attendance/manual`, {
        method: 'POST',
        headers: authHeaders(coordA),
        body: JSON.stringify({ sessionId: sessionIds[0], registrationId: regAbove.id, status: 'Present' }),
      })).status,
      409
    );

    // Step 12: Finalize all sessions
    for (const sid of sessionIds) {
      assert.equal(
        (await fetch(`${baseUrl}/attendance/sessions/${sid}/finalize`, {
          method: 'POST',
          headers: authHeaders(coordA),
        })).status,
        200
      );
    }

    // Complete workshop
    assert.equal(
      (await fetch(`${baseUrl}/workshops/${workshopId}/complete`, {
        method: 'POST',
        headers: authHeaders(admin),
      })).status,
      200
    );

    // Step 13: Certificate eligibility calculation
    const eligRes = await fetch(`${baseUrl}/certificates/workshops/${workshopId}/eligible`, {
      headers: { Cookie: coordA.cookie },
    });
    assert.equal(eligRes.status, 200);
    const eligible = ((await eligRes.json()) as { data: { eligible: Array<{ registrationId: string; attendancePercentage: number }> } }).data.eligible;
    assert.equal(eligible.length, 2);

    // Negative: Coordinator cannot issue certificate without Admin approval -> 403
    assert.equal(
      (await fetch(`${baseUrl}/certificates/issue`, {
        method: 'POST',
        headers: authHeaders(coordA),
        body: JSON.stringify({ registrationId: regExact.id }),
      })).status,
      403
    );

    // Negative: Below 75% (50%) cannot receive certificate -> 400
    assert.equal(
      (await fetch(`${baseUrl}/certificates/issue`, {
        method: 'POST',
        headers: authHeaders(admin),
        body: JSON.stringify({ registrationId: regBelow.id }),
      })).status,
      400
    );

    // Step 14-15: Coordinator submits batch; Admin approves & generates PDFs
    const submitRes = await fetch(`${baseUrl}/certificates/submit-batch`, {
      method: 'POST',
      headers: authHeaders(coordA),
      body: JSON.stringify({ workshopId }),
    });
    assert.equal(submitRes.status, 201);

    const issueRes = await fetch(`${baseUrl}/certificates/issue-batch`, {
      method: 'POST',
      headers: authHeaders(admin),
      body: JSON.stringify({ workshopId }),
    });
    assert.equal(issueRes.status, 200);
    const issued = ((await issueRes.json()) as { data: { certificates: Array<{ id: string; certificateId: string; registrationId: string }> } }).data.certificates;
    assert.equal(issued.length, 2);

    const aboveCert = issued.find((c) => c.registrationId === regAbove.id)!;
    const dlRes = await fetch(`${baseUrl}/certificates/${aboveCert.id}/download`, {
      headers: { Cookie: sAbove.cookie },
    });
    assert.equal(dlRes.status, 200);
    assert.ok((await dlRes.text()).startsWith('%PDF'));

    // Step 16: Public verification
    const verifyValid = (await (await fetch(`${baseUrl}/certificates/verify/${aboveCert.certificateId}`)).json()) as { data: { status: string } };
    assert.equal(verifyValid.data.status, 'Valid');

    // Step 17: Revocation & re-verification
    assert.equal(
      (await fetch(`${baseUrl}/certificates/${aboveCert.id}/revoke`, {
        method: 'POST',
        headers: authHeaders(admin),
        body: JSON.stringify({ reason: 'Swagger E2E revocation check' }),
      })).status,
      200
    );
    const verifyRevoked = (await (await fetch(`${baseUrl}/certificates/verify/${aboveCert.certificateId}`)).json()) as { data: { status: string } };
    assert.equal(verifyRevoked.data.status, 'Revoked');

    // Negative: Unauthorized audit log access & immutability
    assert.equal(
      (await fetch(`${baseUrl}/support/audit-logs`, { headers: { Cookie: coordA.cookie } })).status,
      403
    );
    await assert.rejects(() => AuditLogModel.deleteMany({}).exec(), /immutable/i);

    // Contact form persistence & Admin contact-messages API
    assert.equal(
      (await fetch(`${baseUrl}/contact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'A', email: 'bad', subject: 'Hi', message: 'short' }),
      })).status,
      400
    );
    const contactCreate = await fetch(`${baseUrl}/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Contact Tester',
        email: 'tester@example.com',
        phone: '9876543210',
        subject: 'Workshop question',
        message: 'Testing real MongoDB persistence for contact form.',
      }),
    });
    assert.equal(contactCreate.status, 201);
    const contactData = ((await contactCreate.json()) as { data: { id: string; reference: string; status: string } }).data;
    assert.match(contactData.reference, /^MSG-/);
    assert.equal(contactData.status, 'OPEN');

    // Unauthenticated & Student denied on admin contact-messages
    assert.equal((await fetch(`${baseUrl}/admin/contact-messages`)).status, 401);
    assert.equal(
      (await fetch(`${baseUrl}/admin/contact-messages`, { headers: { Cookie: sAbove.cookie } })).status,
      403
    );

    // Admin can list, view, and update status
    const listMsgs = await fetch(`${baseUrl}/admin/contact-messages?search=${contactData.reference}`, {
      headers: { Cookie: admin.cookie },
    });
    assert.equal(listMsgs.status, 200);
    const listed = ((await listMsgs.json()) as { data: { messages: Array<{ id: string; reference: string }> } }).data.messages;
    assert.equal(listed.length, 1);
    assert.equal(listed[0].reference, contactData.reference);

    const getMsg = await fetch(`${baseUrl}/admin/contact-messages/${contactData.id}`, {
      headers: { Cookie: admin.cookie },
    });
    assert.equal(getMsg.status, 200);

    const patchMsg = await fetch(`${baseUrl}/admin/contact-messages/${contactData.id}`, {
      method: 'PATCH',
      headers: authHeaders(admin),
      body: JSON.stringify({ status: 'RESOLVED' }),
    });
    assert.equal(patchMsg.status, 200);
    assert.equal(
      ((await patchMsg.json()) as { data: { message: { status: string } } }).data.message.status,
      'RESOLVED'
    );
  });
});
