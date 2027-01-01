import assert from 'node:assert/strict';
import fs from 'node:fs';
import { after, before, describe, it } from 'node:test';
import { Server } from 'node:http';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI =
  process.env.TEST_CERT_MONGODB_URI ?? 'mongodb://127.0.0.1:27017/smart_workshop_cert_workflow_test';
process.env.LOG_LEVEL = 'silent';
process.env.RATE_LIMIT_MAX = '5000';
process.env.COOKIE_SECURE = 'false';
process.env.CERTIFICATE_DIR = './storage/test_cert_workflow_pdfs';
process.env.UPLOAD_DIR = './storage/test_cert_workflow_uploads';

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

describe('Certificate Approval Workflow — Auto Pending Creation & Idempotency', () => {
  let server: Server;
  let baseUrl: string;
  let admin: AuthCtx;
  let student: AuthCtx;
  let categoryId = '';

  async function loginAs(email: string, password: string): Promise<AuthCtx> {
    const res = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as { data: { user: { id: string }; csrfToken: string } };
    return { cookie: extractCookies(res), csrf: body.data.csrfToken, userId: body.data.user.id };
  }

  before(async () => {
    const { UserModel } = await import('../src/modules/users/user.model');
    const { createApp } = await import('../src/app');

    await mongoose.connect(process.env.MONGODB_URI!);
    await mongoose.connection.dropDatabase();

    await UserModel.create({
      name: 'Cert Admin',
      email: 'admin@certwf.test',
      passwordHash: await bcrypt.hash('AdminPass123', 10),
      role: 'Administrator',
      status: 'active',
    });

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

    admin = await loginAs('admin@certwf.test', 'AdminPass123');

    const reg = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Eligible Student', email: 'student@certwf.test', password: 'Password123' }),
    });
    assert.equal(reg.status, 201);
    student = await loginAs('student@certwf.test', 'Password123');

    const catRes = await fetch(`${baseUrl}/categories`, {
      method: 'POST',
      headers: authHeaders(admin),
      body: JSON.stringify({ name: 'Cert Test Cat', slug: 'cert-test-cat' }),
    });
    assert.equal(catRes.status, 201);
    categoryId = ((await catRes.json()) as { data: { category: { id: string } } }).data.category.id;
  });

  after(async () => {
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
    fs.rmSync('./storage/test_cert_workflow_pdfs', { recursive: true, force: true });
    fs.rmSync('./storage/test_cert_workflow_uploads', { recursive: true, force: true });
  });

  it('auto-creates PendingApproval on workshop completion, lists in GET /certificates, approves to PDF, appears in /my, and prevents duplicates', async () => {
    const wsRes = await fetch(`${baseUrl}/workshops`, {
      method: 'POST',
      headers: authHeaders(admin),
      body: JSON.stringify({
        categoryId,
        title: 'Auto Pending Workshop',
        slug: 'auto-pending-workshop',
        description: 'Workshop testing automatic pending certificate creation.',
        mode: 'online',
        onlineMeetingLink: 'https://meet.example.com/certwf',
        capacity: 10,
        eligibilityPercentage: 75,
      }),
    });
    assert.equal(wsRes.status, 201);
    const workshopId = ((await wsRes.json()) as { data: { workshop: { id: string } } }).data.workshop.id;

    const now = Date.now();
    const sRes = await fetch(`${baseUrl}/sessions`, {
      method: 'POST',
      headers: authHeaders(admin),
      body: JSON.stringify({
        workshopId,
        title: 'Only Session',
        startTime: new Date(now - 3600_000).toISOString(),
        endTime: new Date(now + 3600_000).toISOString(),
      }),
    });
    assert.equal(sRes.status, 201);
    const sessionId = ((await sRes.json()) as { data: { session: { id: string } } }).data.session.id;

    assert.equal(
      (await fetch(`${baseUrl}/workshops/${workshopId}/publish`, { method: 'POST', headers: authHeaders(admin) })).status,
      200
    );

    const regRes = await fetch(`${baseUrl}/registrations`, {
      method: 'POST',
      headers: authHeaders(student),
      body: JSON.stringify({ workshopId, certificateConsent: true }),
    });
    assert.equal(regRes.status, 201);
    const registrationId = ((await regRes.json()) as { data: { registration: { id: string } } }).data.registration.id;

    // 100% attendance
    assert.equal(
      (await fetch(`${baseUrl}/attendance/manual`, {
        method: 'POST',
        headers: authHeaders(admin),
        body: JSON.stringify({ sessionId, registrationId, status: 'Present' }),
      })).status,
      201
    );

    // Finalize session first
    assert.equal(
      (await fetch(`${baseUrl}/attendance/sessions/${sessionId}/finalize`, {
        method: 'POST',
        headers: authHeaders(admin),
      })).status,
      200
    );

    // Mark workshop Completed -> MUST auto-create PendingApproval certificate
    const compRes = await fetch(`${baseUrl}/workshops/${workshopId}/complete`, {
      method: 'POST',
      headers: authHeaders(admin),
    });
    assert.equal(compRes.status, 200);
    const compBody = (await compRes.json()) as { data: { pendingCertificatesCreated: number } };
    assert.equal(compBody.data.pendingCertificatesCreated, 1);

    // GET /certificates returns the PendingApproval record
    const list1 = await fetch(`${baseUrl}/certificates?workshopId=${workshopId}&status=PendingApproval`, {
      headers: { Cookie: admin.cookie },
    });
    assert.equal(list1.status, 200);
    const pending1 = ((await list1.json()) as { data: { certificates: Array<{ id: string; certificateId: string; status: string; attendancePercentageSnapshot: number }> } }).data.certificates;
    assert.equal(pending1.length, 1);
    assert.equal(pending1[0].status, 'PendingApproval');
    assert.equal(pending1[0].attendancePercentageSnapshot, 100);
    assert.match(pending1[0].certificateId, /^CERT-\d{4}-[A-F0-9]{8}$/);

    // Calling submit-batch or GET /certificates again creates 0 duplicates
    const submitRes = await fetch(`${baseUrl}/certificates/submit-batch`, {
      method: 'POST',
      headers: authHeaders(admin),
      body: JSON.stringify({ workshopId }),
    });
    assert.equal(submitRes.status, 201);
    const submitBody = (await submitRes.json()) as { data: { submittedCount: number; newlyCreatedCount: number } };
    assert.equal(submitBody.data.submittedCount, 1);
    assert.equal(submitBody.data.newlyCreatedCount, 0);

    // Admin approves & issues -> generates PDF
    const issueRes = await fetch(`${baseUrl}/certificates/issue`, {
      method: 'POST',
      headers: authHeaders(admin),
      body: JSON.stringify({ registrationId }),
    });
    assert.equal(issueRes.status, 200);
    const issued = ((await issueRes.json()) as { data: { certificate: { id: string; certificateId: string; status: string } } }).data.certificate;
    assert.equal(issued.status, 'Issued');
    assert.equal(issued.certificateId, pending1[0].certificateId);

    // Downloadable PDF works for Student
    const dlRes = await fetch(`${baseUrl}/certificates/${issued.id}/download`, {
      headers: { Cookie: student.cookie },
    });
    assert.equal(dlRes.status, 200);
    assert.ok((await dlRes.text()).startsWith('%PDF'));

    // Appears in Student's My Certificates API
    const myRes = await fetch(`${baseUrl}/certificates/my`, {
      headers: { Cookie: student.cookie },
    });
    assert.equal(myRes.status, 200);
    const myCerts = ((await myRes.json()) as { data: { certificates: Array<{ id: string; status: string }> } }).data.certificates;
    assert.equal(myCerts.length, 1);
    assert.equal(myCerts[0].id, issued.id);
    assert.equal(myCerts[0].status, 'Issued');

    // Revoking preserves Revoked status and GET /certificates never recreates a duplicate
    assert.equal(
      (await fetch(`${baseUrl}/certificates/${issued.id}/revoke`, {
        method: 'POST',
        headers: authHeaders(admin),
        body: JSON.stringify({ reason: 'Preserve revoked test' }),
      })).status,
      200
    );

    const listAfterRevoke = await fetch(`${baseUrl}/certificates?workshopId=${workshopId}`, {
      headers: { Cookie: admin.cookie },
    });
    const certsAfterRevoke = ((await listAfterRevoke.json()) as { data: { certificates: Array<{ status: string }> } }).data.certificates;
    assert.equal(certsAfterRevoke.length, 1);
    assert.equal(certsAfterRevoke[0].status, 'Revoked');
  });

  it('auto-creates PendingApproval when the last session is finalized on an already-Completed workshop', async () => {
    const wsRes = await fetch(`${baseUrl}/workshops`, {
      method: 'POST',
      headers: authHeaders(admin),
      body: JSON.stringify({
        categoryId,
        title: 'Reverse Order Workshop',
        slug: 'reverse-order-workshop',
        description: 'Workshop marked Completed before finalizing its last session.',
        mode: 'online',
        onlineMeetingLink: 'https://meet.example.com/certwf2',
        capacity: 10,
        eligibilityPercentage: 75,
      }),
    });
    const workshopId = ((await wsRes.json()) as { data: { workshop: { id: string } } }).data.workshop.id;

    const now = Date.now();
    const sRes = await fetch(`${baseUrl}/sessions`, {
      method: 'POST',
      headers: authHeaders(admin),
      body: JSON.stringify({
        workshopId,
        title: 'Session To Finalize Last',
        startTime: new Date(now - 3600_000).toISOString(),
        endTime: new Date(now + 3600_000).toISOString(),
      }),
    });
    const sessionId = ((await sRes.json()) as { data: { session: { id: string } } }).data.session.id;

    await fetch(`${baseUrl}/workshops/${workshopId}/publish`, { method: 'POST', headers: authHeaders(admin) });
    const regRes = await fetch(`${baseUrl}/registrations`, {
      method: 'POST',
      headers: authHeaders(student),
      body: JSON.stringify({ workshopId, certificateConsent: false }),
    });
    const registrationId = ((await regRes.json()) as { data: { registration: { id: string } } }).data.registration.id;

    await fetch(`${baseUrl}/attendance/manual`, {
      method: 'POST',
      headers: authHeaders(admin),
      body: JSON.stringify({ sessionId, registrationId, status: 'Present' }),
    });

    // Complete workshop BEFORE finalizing session -> 0 created yet
    const compRes = await fetch(`${baseUrl}/workshops/${workshopId}/complete`, {
      method: 'POST',
      headers: authHeaders(admin),
    });
    assert.equal(((await compRes.json()) as { data: { pendingCertificatesCreated: number } }).data.pendingCertificatesCreated, 0);

    // Finalizing the last session MUST auto-create PendingApproval now
    const finRes = await fetch(`${baseUrl}/attendance/sessions/${sessionId}/finalize`, {
      method: 'POST',
      headers: authHeaders(admin),
    });
    assert.equal(finRes.status, 200);
    assert.equal(((await finRes.json()) as { data: { pendingCertificatesCreated: number } }).data.pendingCertificatesCreated, 1);
  });
});
