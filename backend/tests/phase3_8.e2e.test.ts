import assert from 'node:assert/strict';
import fs from 'node:fs';
import { after, before, describe, it } from 'node:test';
import { Server } from 'node:http';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI =
  process.env.TEST_MONGODB_URI ?? 'mongodb://127.0.0.1:27017/smart_workshop_e2e_test';
process.env.LOG_LEVEL = 'silent';
process.env.RATE_LIMIT_MAX = '2000';
process.env.COOKIE_SECURE = 'false';
process.env.CERTIFICATE_DIR = './storage/test_certificates';
process.env.UPLOAD_DIR = './storage/test_uploads';

import { createApp } from '../src/app';
import { AttendanceModel } from '../src/modules/attendance/attendance.model';
import { CertificateModel } from '../src/modules/certificates/certificate.model';
import { CategoryModel } from '../src/modules/categories/category.model';
import { RegistrationModel } from '../src/modules/registrations/registration.model';
import { SessionModel } from '../src/modules/sessions/session.model';
import { ContentModel } from '../src/modules/support/content.model';
import { NotificationModel } from '../src/modules/support/notification.model';
import { SettingsModel } from '../src/modules/support/settings.model';
import { TicketModel } from '../src/modules/support/ticket.model';
import { UserModel } from '../src/modules/users/user.model';
import { WorkshopModel } from '../src/modules/workshops/workshop.model';
import { AuditLogModel } from '../src/common/utils/audit';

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

describe('Phases 3–8 – Full Backend Integration & E2E Workflow', () => {
  let server: Server;
  let baseUrl: string;
  let admin: AuthCtx;
  let coordinator: AuthCtx;
  let otherCoordinator: AuthCtx;
  let trainer: AuthCtx;
  let student1: AuthCtx;
  let student2: AuthCtx;
  let student3: AuthCtx;

  let categoryId = '';
  let workshopId = '';
  let session1Id = '';
  let session2Id = '';
  let reg1Id = '';
  let reg1Token = '';
  let reg2Id = '';
  let reg2Token = '';
  let certId = '';
  let certDbId = '';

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

  function authHeaders(ctx: AuthCtx, json = true): Record<string, string> {
    return {
      ...(json ? { 'Content-Type': 'application/json' } : {}),
      Cookie: ctx.cookie,
      'x-csrf-token': ctx.csrf,
    };
  }

  before(async () => {
    await mongoose.connect(process.env.MONGODB_URI!);
    await Promise.all([
      UserModel.deleteMany({}),
      CategoryModel.deleteMany({}),
      WorkshopModel.deleteMany({}),
      SessionModel.deleteMany({}),
      RegistrationModel.deleteMany({}),
      AttendanceModel.deleteMany({}),
      CertificateModel.deleteMany({}),
      NotificationModel.deleteMany({}),
      TicketModel.deleteMany({}),
      ContentModel.deleteMany({}),
      SettingsModel.deleteMany({}),
      AuditLogModel.deleteMany({}),
    ]);

    await UserModel.create({
      name: 'Root Admin',
      email: 'admin@e2e.test',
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

    admin = await loginAs('admin@e2e.test', 'AdminPass123');
    student1 = await registerStudent('Alice One', 'alice1@e2e.test');
    student2 = await registerStudent('Bob Two', 'bob2@e2e.test');
    student3 = await registerStudent('Cara Three', 'cara3@e2e.test');
  });

  after(async () => {
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
    fs.rmSync('./storage/test_certificates', { recursive: true, force: true });
    fs.rmSync('./storage/test_uploads', { recursive: true, force: true });
  });

  it('Phase 3: creates category, staff, draft workshop, sessions, enforces draft privacy, and publishes', async () => {
    // Create Category
    const catRes = await fetch(`${baseUrl}/categories`, {
      method: 'POST',
      headers: authHeaders(admin),
      body: JSON.stringify({ name: 'Web Engineering', slug: 'web-engineering', description: 'Modern web dev' }),
    });
    assert.equal(catRes.status, 201);
    const catBody = (await catRes.json()) as { data: { category: { id: string } } };
    categoryId = catBody.data.category.id;

    // Duplicate slug rejected
    const dupCat = await fetch(`${baseUrl}/categories`, {
      method: 'POST',
      headers: authHeaders(admin),
      body: JSON.stringify({ name: 'Web 2', slug: 'web-engineering' }),
    });
    assert.equal(dupCat.status, 409);

    // Admin creates staff accounts
    for (const s of [
      { name: 'Coord Main', email: 'coord@e2e.test', role: 'Coordinator' },
      { name: 'Coord Other', email: 'coord2@e2e.test', role: 'Coordinator' },
      { name: 'Trainer Main', email: 'trainer@e2e.test', role: 'Trainer' },
    ]) {
      const r = await fetch(`${baseUrl}/users/staff`, {
        method: 'POST',
        headers: authHeaders(admin),
        body: JSON.stringify({ ...s, password: 'StaffPass123' }),
      });
      assert.equal(r.status, 201);
    }
    coordinator = await loginAs('coord@e2e.test', 'StaffPass123');
    otherCoordinator = await loginAs('coord2@e2e.test', 'StaffPass123');
    trainer = await loginAs('trainer@e2e.test', 'StaffPass123');

    // Create Draft Workshop (capacity = 2 to test last-seat concurrency!)
    const wsRes = await fetch(`${baseUrl}/workshops`, {
      method: 'POST',
      headers: authHeaders(admin),
      body: JSON.stringify({
        categoryId,
        title: 'Fullstack TypeScript Bootcamp',
        slug: 'fullstack-ts-bootcamp',
        description: 'Hands-on workshop covering Node.js, Express, and MongoDB.',
        mode: 'hybrid',
        venue: 'Auditorium A',
        onlineMeetingLink: 'https://secret-meet.example.com/room-1',
        capacity: 2,
        eligibilityPercentage: 75,
        coordinatorIds: [coordinator.userId],
        trainerIds: [trainer.userId],
      }),
    });
    assert.equal(wsRes.status, 201);
    const wsBody = (await wsRes.json()) as { data: { workshop: { id: string } } };
    workshopId = wsBody.data.workshop.id;

    // Draft MUST NOT appear publicly
    const pubBefore = await fetch(`${baseUrl}/workshops/public`);
    const pubBeforeBody = (await pubBefore.json()) as { data: { workshops: unknown[] } };
    assert.equal(pubBeforeBody.data.workshops.length, 0);

    // Publish without sessions MUST fail
    const badPub = await fetch(`${baseUrl}/workshops/${workshopId}/publish`, {
      method: 'POST',
      headers: authHeaders(admin),
    });
    assert.equal(badPub.status, 400);

    // Add 2 sessions (check-in window open now)
    const now = Date.now();
    const s1 = await fetch(`${baseUrl}/sessions`, {
      method: 'POST',
      headers: authHeaders(coordinator),
      body: JSON.stringify({
        workshopId,
        title: 'Session 1 - API Architecture',
        trainerId: trainer.userId,
        startTime: new Date(now - 5 * 60_000).toISOString(),
        endTime: new Date(now + 60 * 60_000).toISOString(),
        checkInOpenAt: new Date(now - 30 * 60_000).toISOString(),
        checkInCloseAt: new Date(now + 90 * 60_000).toISOString(),
      }),
    });
    assert.equal(s1.status, 201);
    session1Id = ((await s1.json()) as { data: { session: { id: string } } }).data.session.id;

    const s2 = await fetch(`${baseUrl}/sessions`, {
      method: 'POST',
      headers: authHeaders(coordinator),
      body: JSON.stringify({
        workshopId,
        title: 'Session 2 - Testing & Security',
        trainerId: trainer.userId,
        startTime: new Date(now + 120 * 60_000).toISOString(),
        endTime: new Date(now + 180 * 60_000).toISOString(),
        checkInOpenAt: new Date(now - 30 * 60_000).toISOString(),
        checkInCloseAt: new Date(now + 240 * 60_000).toISOString(),
      }),
    });
    assert.equal(s2.status, 201);
    session2Id = ((await s2.json()) as { data: { session: { id: string } } }).data.session.id;

    // Publish workshop
    const pubRes = await fetch(`${baseUrl}/workshops/${workshopId}/publish`, {
      method: 'POST',
      headers: authHeaders(admin),
    });
    assert.equal(pubRes.status, 200);

    // Public detail shows workshop WITHOUT secret onlineMeetingLink
    const pubDetail = await fetch(`${baseUrl}/workshops/public/fullstack-ts-bootcamp`);
    assert.equal(pubDetail.status, 200);
    const pubDetailBody = (await pubDetail.json()) as {
      data: { workshop: { onlineMeetingLink?: string }; sessions: unknown[] };
    };
    assert.equal(pubDetailBody.data.workshop.onlineMeetingLink, undefined);
    assert.equal(pubDetailBody.data.sessions.length, 2);

    // Contact form works
    const contact = await fetch(`${baseUrl}/support/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Visitor',
        email: 'visitor@e2e.test',
        subject: 'Workshop question',
        message: 'Can I attend remotely as a visitor?',
      }),
    });
    assert.equal(contact.status, 201);
  });

  it('Phase 4: registration, duplicate rejection, last-seat concurrency, cancel once, and roster CSV', async () => {
    // Student 1 registers (takes seat 1 of 2; opts in for name consent)
    const r1 = await fetch(`${baseUrl}/registrations`, {
      method: 'POST',
      headers: authHeaders(student1),
      body: JSON.stringify({ workshopId, certificateConsent: true }),
    });
    assert.equal(r1.status, 201);
    const r1Body = (await r1.json()) as {
      data: { registration: { id: string; ticketToken: string; status: string } };
    };
    assert.equal(r1Body.data.registration.status, 'Confirmed');
    reg1Id = r1Body.data.registration.id;
    reg1Token = r1Body.data.registration.ticketToken;

    // Duplicate registration rejected
    const dup = await fetch(`${baseUrl}/registrations`, {
      method: 'POST',
      headers: authHeaders(student1),
      body: JSON.stringify({ workshopId }),
    });
    assert.equal(dup.status, 409);

    // Last-seat concurrency: Student 2 & Student 3 race for seat 2 of 2!
    const [raceA, raceB] = await Promise.all([
      fetch(`${baseUrl}/registrations`, {
        method: 'POST',
        headers: authHeaders(student2),
        body: JSON.stringify({ workshopId }),
      }),
      fetch(`${baseUrl}/registrations`, {
        method: 'POST',
        headers: authHeaders(student3),
        body: JSON.stringify({ workshopId }),
      }),
    ]);
    const statuses = [raceA.status, raceB.status].sort();
    assert.deepEqual(statuses, [201, 409], 'Only ONE student must win the last seat');

    const winnerRes = raceA.status === 201 ? raceA : raceB;
    const loserCtx = raceA.status === 201 ? student3 : student2;
    const winnerBody = (await winnerRes.json()) as {
      data: { registration: { id: string; ticketToken: string } };
    };
    reg2Id = winnerBody.data.registration.id;
    reg2Token = winnerBody.data.registration.ticketToken;

    // Winner cancels once -> releases seat -> loser can now register
    const cancel1 = await fetch(`${baseUrl}/registrations/${reg2Id}/cancel`, {
      method: 'POST',
      headers: authHeaders(raceA.status === 201 ? student2 : student3),
      body: JSON.stringify({ reason: 'Schedule conflict' }),
    });
    assert.equal(cancel1.status, 200);

    // Second cancel MUST be rejected (seat cannot be released twice)
    const cancel2 = await fetch(`${baseUrl}/registrations/${reg2Id}/cancel`, {
      method: 'POST',
      headers: authHeaders(raceA.status === 201 ? student2 : student3),
      body: JSON.stringify({ reason: 'Duplicate cancel attempt' }),
    });
    assert.equal(cancel2.status, 400);

    // Cancelled ticket rejected at QR check-in
    const badScan = await fetch(`${baseUrl}/attendance/check-in`, {
      method: 'POST',
      headers: authHeaders(coordinator),
      body: JSON.stringify({ sessionId: session1Id, ticketToken: reg2Token }),
    });
    assert.equal(badScan.status, 400);

    // Seat is now free so loserCtx can register!
    const rNew = await fetch(`${baseUrl}/registrations`, {
      method: 'POST',
      headers: authHeaders(loserCtx),
      body: JSON.stringify({ workshopId }),
    });
    assert.equal(rNew.status, 201);
    const rNewBody = (await rNew.json()) as {
      data: { registration: { id: string; ticketToken: string } };
    };
    reg2Id = rNewBody.data.registration.id;
    reg2Token = rNewBody.data.registration.ticketToken;

    // Student cannot export CSV roster; Coordinator CAN
    const forbidCsv = await fetch(`${baseUrl}/registrations/export?workshopId=${workshopId}`, {
      headers: { Cookie: student1.cookie },
    });
    assert.equal(forbidCsv.status, 403);
    const okCsv = await fetch(`${baseUrl}/registrations/export?workshopId=${workshopId}`, {
      headers: { Cookie: coordinator.cookie },
    });
    assert.equal(okCsv.status, 200);
    assert.match(await okCsv.text(), /RegistrationRef,Workshop/);
  });

  it('Phase 5: QR check-in, duplicate scan, unassigned staff denial, correction reason, finalization & eligibility', async () => {
    // Unassigned coordinator rejected
    const unauthScan = await fetch(`${baseUrl}/attendance/check-in`, {
      method: 'POST',
      headers: authHeaders(otherCoordinator),
      body: JSON.stringify({ sessionId: session1Id, ticketToken: reg1Token }),
    });
    assert.equal(unauthScan.status, 403);

    // Assigned coordinator checks in student1 for session 1
    const scan1 = await fetch(`${baseUrl}/attendance/check-in`, {
      method: 'POST',
      headers: authHeaders(coordinator),
      body: JSON.stringify({ sessionId: session1Id, ticketToken: reg1Token }),
    });
    assert.equal(scan1.status, 201);
    const scan1Body = (await scan1.json()) as { data: { attendance: { id: string } } };
    const attendanceId = scan1Body.data.attendance.id;

    // Duplicate scan does NOT create a second record
    const scanDup = await fetch(`${baseUrl}/attendance/check-in`, {
      method: 'POST',
      headers: authHeaders(coordinator),
      body: JSON.stringify({ sessionId: session1Id, ticketToken: reg1Token }),
    });
    assert.equal(scanDup.status, 200);
    assert.equal(
      ((await scanDup.json()) as { data: { duplicate: boolean } }).data.duplicate,
      true
    );

    // Correction without reason rejected
    const badCorr = await fetch(`${baseUrl}/attendance/${attendanceId}/correct`, {
      method: 'PATCH',
      headers: authHeaders(coordinator),
      body: JSON.stringify({ status: 'Excused', reason: '' }),
    });
    assert.equal(badCorr.status, 400);

    // Valid correction works & records audit log
    const okCorr = await fetch(`${baseUrl}/attendance/${attendanceId}/correct`, {
      method: 'PATCH',
      headers: authHeaders(coordinator),
      body: JSON.stringify({ status: 'Present', reason: 'Verified manually by coordinator' }),
    });
    assert.equal(okCorr.status, 200);

    // Mark student1 Present for session 2 (100% attendance); mark second student Excused in session 1 (0% Present)
    const scan2 = await fetch(`${baseUrl}/attendance/check-in`, {
      method: 'POST',
      headers: authHeaders(coordinator),
      body: JSON.stringify({ sessionId: session2Id, ticketToken: reg1Token }),
    });
    assert.equal(scan2.status, 201);

    const manualExcused = await fetch(`${baseUrl}/attendance/manual`, {
      method: 'POST',
      headers: authHeaders(coordinator),
      body: JSON.stringify({ sessionId: session1Id, registrationId: reg2Id, status: 'Excused' }),
    });
    assert.equal(manualExcused.status, 201);

    // Finalize both sessions (unmarked student2/3 in session 2 becomes Absent)
    const f1 = await fetch(`${baseUrl}/attendance/sessions/${session1Id}/finalize`, {
      method: 'POST',
      headers: authHeaders(coordinator),
    });
    assert.equal(f1.status, 200);

    const f2 = await fetch(`${baseUrl}/attendance/sessions/${session2Id}/finalize`, {
      method: 'POST',
      headers: authHeaders(coordinator),
    });
    assert.equal(f2.status, 200);
    assert.equal(
      ((await f2.json()) as { data: { autoMarkedAbsentCount: number } }).data.autoMarkedAbsentCount,
      1
    );

    // Verify student1 eligibility = 100% (eligible)
    const myAtt = await fetch(`${baseUrl}/attendance/my/${workshopId}`, {
      headers: { Cookie: student1.cookie },
    });
    assert.equal(myAtt.status, 200);
    const myAttBody = (await myAtt.json()) as {
      data: { eligibility: { attendancePercentage: number; isEligible: boolean } };
    };
    assert.equal(myAttBody.data.eligibility.attendancePercentage, 100);
    assert.equal(myAttBody.data.eligibility.isEligible, true);
  });

  it('Phase 6: certificate issue, duplicate guard, retry preserves ID, verify, download & revoke', async () => {
    // Issuing before Completed rejected
    const earlyIssue = await fetch(`${baseUrl}/certificates/issue`, {
      method: 'POST',
      headers: authHeaders(admin),
      body: JSON.stringify({ registrationId: reg1Id }),
    });
    assert.equal(earlyIssue.status, 400);

    // Mark workshop Completed
    const comp = await fetch(`${baseUrl}/workshops/${workshopId}/complete`, {
      method: 'POST',
      headers: authHeaders(admin),
    });
    assert.equal(comp.status, 200);

    // Ineligible student (Excused/Absent = 0% Present) rejected
    const ineligible = await fetch(`${baseUrl}/certificates/issue`, {
      method: 'POST',
      headers: authHeaders(admin),
      body: JSON.stringify({ registrationId: reg2Id }),
    });
    assert.equal(ineligible.status, 400);

    // Eligible student receives PDF certificate
    const issue = await fetch(`${baseUrl}/certificates/issue`, {
      method: 'POST',
      headers: authHeaders(admin),
      body: JSON.stringify({ registrationId: reg1Id }),
    });
    assert.equal(issue.status, 201);
    const issueBody = (await issue.json()) as {
      data: { certificate: { id: string; certificateId: string; status: string } };
    };
    assert.equal(issueBody.data.certificate.status, 'Issued');
    certDbId = issueBody.data.certificate.id;
    certId = issueBody.data.certificate.certificateId;

    // Duplicate issuance prevented
    const dupIssue = await fetch(`${baseUrl}/certificates/issue`, {
      method: 'POST',
      headers: authHeaders(admin),
      body: JSON.stringify({ registrationId: reg1Id }),
    });
    assert.equal(dupIssue.status, 409);

    // Retry retains the SAME certificateId
    const retry = await fetch(`${baseUrl}/certificates/${certDbId}/retry`, {
      method: 'POST',
      headers: authHeaders(admin),
    });
    assert.equal(retry.status, 200);
    assert.equal(
      ((await retry.json()) as { data: { certificate: { certificateId: string } } }).data.certificate.certificateId,
      certId
    );

    // Public verification returns Valid with no email/phone
    const verify = await fetch(`${baseUrl}/certificates/verify/${certId}`);
    assert.equal(verify.status, 200);
    const verifyBody = (await verify.json()) as {
      data: { status: string; certificate: Record<string, unknown> };
    };
    assert.equal(verifyBody.data.status, 'Valid');
    assert.equal(verifyBody.data.certificate.participantName, 'Alice One');
    assert.equal(verifyBody.data.certificate.email, undefined);

    // Protected PDF download works for owner, blocked for other student
    const dlOk = await fetch(`${baseUrl}/certificates/${certDbId}/download`, {
      headers: { Cookie: student1.cookie },
    });
    assert.equal(dlOk.status, 200);
    const pdfText = await dlOk.text();
    assert.ok(pdfText.startsWith('%PDF'), 'Downloaded file must be a valid PDF');

    const dlForbidden = await fetch(`${baseUrl}/certificates/${certDbId}/download`, {
      headers: { Cookie: student2.cookie },
    });
    assert.equal(dlForbidden.status, 403);

    // Admin revokes with reason -> verify returns Revoked & download blocked
    const rev = await fetch(`${baseUrl}/certificates/${certDbId}/revoke`, {
      method: 'POST',
      headers: authHeaders(admin),
      body: JSON.stringify({ reason: 'Issued in error during QA check' }),
    });
    assert.equal(rev.status, 200);

    const verifyRev = await fetch(`${baseUrl}/certificates/verify/${certId}`);
    const verifyRevBody = (await verifyRev.json()) as { data: { status: string } };
    assert.equal(verifyRevBody.data.status, 'Revoked');

    const dlRev = await fetch(`${baseUrl}/certificates/${certDbId}/download`, {
      headers: { Cookie: student1.cookie },
    });
    assert.equal(dlRev.status, 403);
  });

  it('Phase 7: dashboard reports, CSV exports, notifications, support tickets, settings & audit logs', async () => {
    const dash = await fetch(`${baseUrl}/reports/dashboard`, {
      headers: { Cookie: admin.cookie },
    });
    assert.equal(dash.status, 200);
    const dashBody = (await dash.json()) as {
      data: { totalWorkshops: number; confirmedRegistrations: number; revokedCertificates: number };
    };
    assert.equal(dashBody.data.totalWorkshops, 1);
    assert.equal(dashBody.data.confirmedRegistrations, 2);
    assert.equal(dashBody.data.revokedCertificates, 1);

    // Reports CSV
    for (const ep of ['registrations', 'attendance', 'certificates']) {
      const csvRes = await fetch(`${baseUrl}/reports/${ep}?format=csv`, {
        headers: { Cookie: admin.cookie },
      });
      assert.equal(csvRes.status, 200);
    }

    // Notifications exist & mark-as-read works
    const notifs = await fetch(`${baseUrl}/support/notifications`, {
      headers: { Cookie: student1.cookie },
    });
    assert.equal(notifs.status, 200);
    const notifList = ((await notifs.json()) as { data: { notifications: Array<{ id: string }> } })
      .data.notifications;
    assert.ok(notifList.length >= 2);
    const markRead = await fetch(`${baseUrl}/support/notifications/${notifList[0].id}/read`, {
      method: 'PATCH',
      headers: authHeaders(student1),
    });
    assert.equal(markRead.status, 200);

    // Support ticket lifecycle
    const tRes = await fetch(`${baseUrl}/support/tickets`, {
      method: 'POST',
      headers: authHeaders(student1),
      body: JSON.stringify({ subject: 'Download help', message: 'Need assistance with certificate download.' }),
    });
    assert.equal(tRes.status, 201);
    const ticketId = ((await tRes.json()) as { data: { ticket: { id: string } } }).data.ticket.id;

    const reply = await fetch(`${baseUrl}/support/tickets/${ticketId}/reply`, {
      method: 'POST',
      headers: authHeaders(admin),
      body: JSON.stringify({ message: 'We have reviewed your request.' }),
    });
    assert.equal(reply.status, 200);

    const resolve = await fetch(`${baseUrl}/support/tickets/${ticketId}/resolve`, {
      method: 'POST',
      headers: authHeaders(admin),
    });
    assert.equal(resolve.status, 200);

    const reopen = await fetch(`${baseUrl}/support/tickets/${ticketId}/reopen`, {
      method: 'POST',
      headers: authHeaders(student1),
    });
    assert.equal(reopen.status, 200);

    // Settings & read-only Audit Logs
    const settingsRes = await fetch(`${baseUrl}/support/settings`, {
      method: 'PATCH',
      headers: authHeaders(admin),
      body: JSON.stringify({ defaultEligibilityPercentage: 80 }),
    });
    assert.equal(settingsRes.status, 200);

    const auditRes = await fetch(`${baseUrl}/support/audit-logs?action=CERTIFICATE_REVOKED`, {
      headers: { Cookie: admin.cookie },
    });
    assert.equal(auditRes.status, 200);
    const auditLogs = ((await auditRes.json()) as { data: { logs: unknown[] } }).data.logs;
    assert.equal(auditLogs.length, 1);

    // OpenAPI spec endpoint served
    const docsRes = await fetch(`${baseUrl}/docs.json`);
    assert.equal(docsRes.status, 200);
  });
});
