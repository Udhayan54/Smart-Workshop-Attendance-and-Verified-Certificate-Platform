import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { Types } from 'mongoose';
import { connectDatabase, disconnectDatabase } from '../config/db';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { AuditLogModel } from '../common/utils/audit';
import { AttendanceModel } from '../modules/attendance/attendance.model';
import { CategoryModel } from '../modules/categories/category.model';
import { CertificateModel } from '../modules/certificates/certificate.model';
import { generateCertificatePdf } from '../modules/certificates/certificate.pdf';
import { RegistrationModel } from '../modules/registrations/registration.model';
import { SessionModel } from '../modules/sessions/session.model';
import { ContentModel } from '../modules/support/content.model';
import { NotificationModel } from '../modules/support/notification.model';
import { getOrCreateSettings } from '../modules/support/settings.model';
import { TicketModel } from '../modules/support/ticket.model';
import { IUser, UserModel, UserRole } from '../modules/users/user.model';
import { WorkshopModel } from '../modules/workshops/workshop.model';
import demoCredentials from './demoCredentials.json';

function deterministicToken(prefix: string, seed: string): string {
  return `${prefix}-${crypto.createHash('sha256').update(seed).digest('hex').slice(0, 32)}`;
}

async function ensureUser(input: {
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  phone?: string;
  institution?: string;
  department?: string;
  updateDemoPassword?: boolean;
}): Promise<IUser> {
  const existing = await UserModel.findOne({ email: input.email });
  if (existing) {
    // Only update password for intentional demo-account resets on @smartworkshop.local accounts
    if (input.updateDemoPassword && input.email.endsWith('@smartworkshop.local')) {
      existing.passwordHash = input.passwordHash;
      await existing.save();
    }
    return existing;
  }
  return UserModel.create({
    name: input.name,
    email: input.email,
    passwordHash: input.passwordHash,
    role: input.role,
    phone: input.phone ?? '',
    institution: input.institution ?? 'Smart Tech Institute',
    department: input.department ?? 'Computer Science',
    status: 'active',
  });
}

async function seedDemo(): Promise<void> {
  if (env.NODE_ENV === 'production') {
    throw new Error('seed:demo is a development-only command and cannot run in production');
  }

  const demoPassword = process.env.SEED_DEMO_PASSWORD || demoCredentials.defaultPassword;
  const adminEmail = (
    process.env.SEED_ADMIN_EMAIL || demoCredentials.accounts.Administrator.email
  )
    .trim()
    .toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || demoPassword;
  const updateDemoPassword =
    process.env.SEED_DEMO_UPDATE_PASSWORDS === 'true' || Boolean(process.env.SEED_DEMO_PASSWORD);

  await connectDatabase();

  const [demoHash, adminHash] = await Promise.all([
    bcrypt.hash(demoPassword, 12),
    bcrypt.hash(adminPassword, 12),
  ]);

  // 1. Users: always ensure the demo Administrator account exists alongside any existing admin
  const adminUser: IUser = await ensureUser({
    name: process.env.SEED_ADMIN_NAME?.trim() || demoCredentials.accounts.Administrator.name,
    email: adminEmail,
    passwordHash: adminHash,
    role: 'Administrator',
    department: 'Administration',
    updateDemoPassword,
  });

  const trainer1 = await ensureUser({
    name: demoCredentials.accounts.Trainer.name,
    email: demoCredentials.accounts.Trainer.email,
    passwordHash: demoHash,
    role: 'Trainer',
    phone: '9876500001',
    department: 'Software Engineering',
    updateDemoPassword,
  });
  const trainer2 = await ensureUser({
    name: 'Arjun Trainer',
    email: 'trainer2@smartworkshop.local',
    passwordHash: demoHash,
    role: 'Trainer',
    phone: '9876500002',
    department: 'Cloud & Security',
    updateDemoPassword,
  });
  const coord1 = await ensureUser({
    name: demoCredentials.accounts.Coordinator.name,
    email: demoCredentials.accounts.Coordinator.email,
    passwordHash: demoHash,
    role: 'Coordinator',
    phone: '9876500003',
    department: 'Operations',
    updateDemoPassword,
  });
  const coord2 = await ensureUser({
    name: 'Neha Coordinator',
    email: 'coordinator2@smartworkshop.local',
    passwordHash: demoHash,
    role: 'Coordinator',
    phone: '9876500004',
    department: 'Events',
    updateDemoPassword,
  });
  const student1 = await ensureUser({
    name: demoCredentials.accounts.Student.name,
    email: demoCredentials.accounts.Student.email,
    passwordHash: demoHash,
    role: 'Student',
    phone: '9876500011',
    updateDemoPassword,
  });
  const student2 = await ensureUser({
    name: 'Bob Student',
    email: 'bob@smartworkshop.local',
    passwordHash: demoHash,
    role: 'Student',
    phone: '9876500012',
  });
  const student3 = await ensureUser({
    name: 'Cara Student',
    email: 'cara@smartworkshop.local',
    passwordHash: demoHash,
    role: 'Student',
    phone: '9876500013',
  });

  // 2. Categories
  const categoryDefs = [
    { name: 'Web Engineering', slug: 'web-engineering', description: 'Modern fullstack web development workshops.' },
    { name: 'Cloud & Security', slug: 'cloud-security', description: 'API security, testing, and cloud-native systems.' },
    { name: 'AI & Data Science', slug: 'ai-data-science', description: 'Applied machine learning and analytics workshops.' },
  ];
  const categories: Record<string, Types.ObjectId> = {};
  for (const def of categoryDefs) {
    let cat = await CategoryModel.findOne({ slug: def.slug });
    if (!cat) {
      cat = await CategoryModel.create({ ...def, isActive: true });
    }
    categories[def.slug] = cat._id;
  }

  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;

  // 3. Workshops (Completed, Published, Draft)
  let completedWs = await WorkshopModel.findOne({ slug: 'fullstack-typescript-bootcamp' });
  if (!completedWs) {
    completedWs = await WorkshopModel.create({
      categoryId: categories['web-engineering'],
      title: 'Fullstack TypeScript Bootcamp',
      slug: 'fullstack-typescript-bootcamp',
      description: 'Hands-on workshop covering Node.js, Express, MongoDB, and secure REST APIs.',
      agenda: ['REST API Design', 'Authentication & CSRF', 'MongoDB Modeling', 'Testing & Deployment'],
      outcomes: ['Build typed APIs', 'Implement session auth', 'Write integration tests'],
      prerequisites: ['Basic JavaScript/TypeScript knowledge'],
      trainerIds: [trainer1._id],
      coordinatorIds: [coord1._id],
      mode: 'hybrid',
      venue: 'Main Seminar Hall A',
      onlineMeetingLink: 'https://meet.example.com/demo-fullstack-ts',
      timezone: 'Asia/Kolkata',
      capacity: 40,
      reservedCount: 3,
      registrationOpenAt: new Date(now - 14 * dayMs),
      registrationCloseAt: new Date(now - 7 * dayMs),
      cancellationCutoffAt: new Date(now - 8 * dayMs),
      eligibilityPercentage: 75,
      status: 'Completed',
      createdBy: adminUser._id,
      publishedAt: new Date(now - 14 * dayMs),
      completedAt: new Date(now - 1 * dayMs),
    });
  }

  let publishedWs = await WorkshopModel.findOne({ slug: 'api-security-testing-lab' });
  if (!publishedWs) {
    publishedWs = await WorkshopModel.create({
      categoryId: categories['cloud-security'],
      title: 'API Security & Testing Lab',
      slug: 'api-security-testing-lab',
      description: 'Practical lab on OWASP API Top 10, role-based access control, and automated testing.',
      agenda: ['OWASP API Risks', 'RBAC & Data Isolation', 'Automated E2E Tests'],
      outcomes: ['Audit APIs for access flaws', 'Write security regression tests'],
      prerequisites: ['HTTP and REST basics'],
      trainerIds: [trainer2._id],
      coordinatorIds: [coord2._id],
      mode: 'online',
      venue: '',
      onlineMeetingLink: 'https://meet.example.com/demo-api-security',
      timezone: 'Asia/Kolkata',
      capacity: 50,
      reservedCount: 1,
      registrationOpenAt: new Date(now - 2 * dayMs),
      registrationCloseAt: new Date(now + 10 * dayMs),
      cancellationCutoffAt: new Date(now + 8 * dayMs),
      eligibilityPercentage: 75,
      status: 'Published',
      createdBy: adminUser._id,
      publishedAt: new Date(now - 2 * dayMs),
    });
  }

  let draftWs = await WorkshopModel.findOne({ slug: 'intro-applied-ai-workshop' });
  if (!draftWs) {
    draftWs = await WorkshopModel.create({
      categoryId: categories['ai-data-science'],
      title: 'Intro to Applied AI Workshop',
      slug: 'intro-applied-ai-workshop',
      description: 'Upcoming introductory workshop on building practical AI workflows and evaluations.',
      agenda: ['Prompt Engineering', 'Evaluation Metrics', 'Safety Basics'],
      outcomes: ['Design structured prompts', 'Measure model outputs'],
      prerequisites: ['None'],
      trainerIds: [trainer1._id],
      coordinatorIds: [coord1._id],
      mode: 'offline',
      venue: 'Innovation Lab B',
      onlineMeetingLink: '',
      timezone: 'Asia/Kolkata',
      capacity: 30,
      reservedCount: 0,
      eligibilityPercentage: 75,
      status: 'Draft',
      createdBy: adminUser._id,
    });
  }

  // 4. Sessions (4 finalized sessions for Completed workshop, 2 scheduled for Published workshop)
  const ensureSession = async (
    workshopId: Types.ObjectId,
    title: string,
    trainerId: Types.ObjectId | null,
    startTime: Date,
    endTime: Date,
    status: 'Scheduled' | 'Finalized',
    finalizedBy: Types.ObjectId | null = null
  ) => {
    const existing = await SessionModel.findOne({ workshopId, title });
    if (existing) return existing;
    return SessionModel.create({
      workshopId,
      title,
      description: `${title} session`,
      trainerId,
      startTime,
      endTime,
      checkInOpenAt: new Date(startTime.getTime() - 30 * 60_000),
      checkInCloseAt: new Date(endTime.getTime() + 15 * 60_000),
      status,
      finalizedAt: status === 'Finalized' ? endTime : null,
      finalizedBy,
    });
  };

  const cSessions = [
    await ensureSession(
      completedWs._id,
      'Session 1 - Architecture & Setup',
      null,
      new Date(now - 5 * dayMs),
      new Date(now - 5 * dayMs + 2 * 3600_000),
      'Finalized',
      coord1._id
    ),
    await ensureSession(
      completedWs._id,
      'Session 2 - Auth & Security (Override Trainer)',
      trainer2._id, // demonstrates session-level trainer override
      new Date(now - 4 * dayMs),
      new Date(now - 4 * dayMs + 2 * 3600_000),
      'Finalized',
      coord1._id
    ),
    await ensureSession(
      completedWs._id,
      'Session 3 - Data Modeling & APIs',
      null,
      new Date(now - 3 * dayMs),
      new Date(now - 3 * dayMs + 2 * 3600_000),
      'Finalized',
      coord1._id
    ),
    await ensureSession(
      completedWs._id,
      'Session 4 - Testing & Deployment',
      null,
      new Date(now - 2 * dayMs),
      new Date(now - 2 * dayMs + 2 * 3600_000),
      'Finalized',
      coord1._id
    ),
  ];

  await ensureSession(
    publishedWs._id,
    'Session 1 - OWASP API Top 10',
    null,
    new Date(now + 2 * dayMs),
    new Date(now + 2 * dayMs + 2 * 3600_000),
    'Scheduled'
  );
  await ensureSession(
    publishedWs._id,
    'Session 2 - RBAC & Automated Testing',
    null,
    new Date(now + 3 * dayMs),
    new Date(now + 3 * dayMs + 2 * 3600_000),
    'Scheduled'
  );

  // 5. Registrations (Confirmed + Cancelled)
  const ensureRegistration = async (input: {
    workshopId: Types.ObjectId;
    studentId: Types.ObjectId;
    registrationRef: string;
    status: 'Confirmed' | 'Cancelled';
    certificateConsent: boolean;
    cancelReason?: string;
  }) => {
    const existing = await RegistrationModel.findOne({ registrationRef: input.registrationRef });
    if (existing) return existing;
    return RegistrationModel.create({
      workshopId: input.workshopId,
      studentId: input.studentId,
      registrationRef: input.registrationRef,
      ticketToken: deterministicToken('TKT', input.registrationRef),
      status: input.status,
      seatReleased: input.status === 'Cancelled',
      cancelledAt: input.status === 'Cancelled' ? new Date(now - 1 * dayMs) : null,
      cancelReason: input.cancelReason ?? '',
      cancelledBy: input.status === 'Cancelled' ? input.studentId : null,
      emailStatus: 'pending',
      emailAttempts: 0,
      certificateConsent: input.certificateConsent,
    });
  };

  const regAlice = await ensureRegistration({
    workshopId: completedWs._id,
    studentId: student1._id,
    registrationRef: 'REG-DEMO-0001',
    status: 'Confirmed',
    certificateConsent: true,
  });
  const regBob = await ensureRegistration({
    workshopId: completedWs._id,
    studentId: student2._id,
    registrationRef: 'REG-DEMO-0002',
    status: 'Confirmed',
    certificateConsent: false,
  });
  const regCara = await ensureRegistration({
    workshopId: completedWs._id,
    studentId: student3._id,
    registrationRef: 'REG-DEMO-0003',
    status: 'Confirmed',
    certificateConsent: false,
  });
  await ensureRegistration({
    workshopId: publishedWs._id,
    studentId: student1._id,
    registrationRef: 'REG-DEMO-0004',
    status: 'Confirmed',
    certificateConsent: true,
  });
  await ensureRegistration({
    workshopId: publishedWs._id,
    studentId: student3._id,
    registrationRef: 'REG-DEMO-0005',
    status: 'Cancelled',
    certificateConsent: false,
    cancelReason: 'Schedule conflict (demo cancelled registration)',
  });

  // 6. Attendance (Alice: 100%, Bob: 75%, Cara: 50% + Excused)
  const ensureAttendance = async (
    workshopId: Types.ObjectId,
    sessionId: Types.ObjectId,
    registrationId: Types.ObjectId,
    studentId: Types.ObjectId,
    status: 'Present' | 'Absent' | 'Excused',
    method: 'qr' | 'manual' | 'finalization'
  ) => {
    const existing = await AttendanceModel.findOne({ sessionId, registrationId });
    if (existing) return existing;
    return AttendanceModel.create({
      workshopId,
      sessionId,
      registrationId,
      studentId,
      status,
      method,
      markedBy: coord1._id,
      markedAt: new Date(now - 2 * dayMs),
    });
  };

  // Alice: 4/4 Present = 100%
  for (const s of cSessions) {
    await ensureAttendance(completedWs._id, s._id, regAlice._id, student1._id, 'Present', 'qr');
  }
  // Bob: 3/4 Present + 1 Absent = 75% (exactly at threshold)
  await ensureAttendance(completedWs._id, cSessions[0]._id, regBob._id, student2._id, 'Present', 'qr');
  await ensureAttendance(completedWs._id, cSessions[1]._id, regBob._id, student2._id, 'Present', 'manual');
  await ensureAttendance(completedWs._id, cSessions[2]._id, regBob._id, student2._id, 'Present', 'qr');
  await ensureAttendance(completedWs._id, cSessions[3]._id, regBob._id, student2._id, 'Absent', 'finalization');
  // Cara: 2/4 Present + 2 Excused = 50% (not eligible)
  await ensureAttendance(completedWs._id, cSessions[0]._id, regCara._id, student3._id, 'Present', 'qr');
  await ensureAttendance(completedWs._id, cSessions[1]._id, regCara._id, student3._id, 'Present', 'manual');
  await ensureAttendance(completedWs._id, cSessions[2]._id, regCara._id, student3._id, 'Excused', 'manual');
  await ensureAttendance(completedWs._id, cSessions[3]._id, regCara._id, student3._id, 'Excused', 'manual');

  // 7. Settings & Certificates (Issued, PendingApproval, Revoked)
  const settings = await getOrCreateSettings();

  let issuedCert = await CertificateModel.findOne({ certificateId: 'CERT-DEMO-2026-0001' });
  if (!issuedCert) {
    const issueDate = new Date(now - 1 * dayMs);
    const pdfFile = await generateCertificatePdf({
      certificateId: 'CERT-DEMO-2026-0001',
      verificationUrl: `${env.WEB_APP_URL}/verify-certificate/CERT-DEMO-2026-0001`,
      studentName: student1.name,
      workshopTitle: completedWs.title,
      issueDate,
      issuerName: settings.certificateTemplate.issuerName,
      heading: settings.certificateTemplate.heading,
      footerText: settings.certificateTemplate.footerText,
      signatoryTitle: settings.certificateTemplate.signatoryTitle,
    });
    issuedCert = await CertificateModel.create({
      certificateId: 'CERT-DEMO-2026-0001',
      verificationToken: deterministicToken('VFY', 'CERT-DEMO-2026-0001'),
      workshopId: completedWs._id,
      registrationId: regAlice._id,
      studentId: student1._id,
      studentNameSnapshot: student1.name,
      workshopTitleSnapshot: completedWs.title,
      attendancePercentageSnapshot: 100,
      consentToDisplayName: true,
      status: 'Issued',
      pdfFile,
      issuedAt: issueDate,
      issuedBy: adminUser._id,
      submittedBy: coord1._id,
      submittedAt: new Date(now - 1 * dayMs),
      generationAttempts: 1,
    });
  }

  const existingBobCert = await CertificateModel.findOne({ registrationId: regBob._id });
  if (!existingBobCert) {
    await CertificateModel.create({
      certificateId: 'CERT-DEMO-2026-0002',
      verificationToken: deterministicToken('VFY', 'CERT-DEMO-2026-0002'),
      workshopId: completedWs._id,
      registrationId: regBob._id,
      studentId: student2._id,
      studentNameSnapshot: student2.name,
      workshopTitleSnapshot: completedWs.title,
      attendancePercentageSnapshot: 75,
      consentToDisplayName: false,
      status: 'PendingApproval',
      submittedBy: coord1._id,
      submittedAt: new Date(now - 1 * dayMs),
    });
  }

  // 8. Support Tickets (1 contact + 1 support with reply)
  await TicketModel.updateOne(
    { reference: 'TKT-DEMO01' },
    {
      $setOnInsert: {
        reference: 'TKT-DEMO01',
        type: 'contact',
        userId: null,
        name: 'Demo Visitor',
        email: 'visitor@smartworkshop.local',
        subject: 'Upcoming workshop schedule',
        message: 'When will the next batch of workshops be published?',
        status: 'Open',
      },
    },
    { upsert: true }
  );

  await TicketModel.updateOne(
    { reference: 'TKT-DEMO02' },
    {
      $setOnInsert: {
        reference: 'TKT-DEMO02',
        type: 'support',
        userId: student1._id,
        name: student1.name,
        email: student1.email,
        subject: 'Certificate download check',
        message: 'Confirming where to download my issued certificate.',
        status: 'InProgress',
        assignedTo: coord1._id,
        replies: [
          {
            authorId: coord1._id,
            authorName: coord1.name,
            authorRole: coord1.role,
            message: 'You can download it from your student portal under My Certificates.',
            createdAt: new Date(now - 12 * 3600_000),
          },
        ],
      },
    },
    { upsert: true }
  );

  // 9. Notifications
  await NotificationModel.updateOne(
    { userId: student1._id, eventKey: 'demo:registration_confirmed:REG-DEMO-0004' },
    {
      $setOnInsert: {
        userId: student1._id,
        eventKey: 'demo:registration_confirmed:REG-DEMO-0004',
        type: 'registration_confirmed',
        title: 'Registration Confirmed',
        message: `You are registered for "${publishedWs.title}". Ref: REG-DEMO-0004.`,
        metadata: { workshopId: publishedWs._id.toString() },
        isRead: false,
      },
    },
    { upsert: true }
  );

  await NotificationModel.updateOne(
    { userId: student1._id, eventKey: 'demo:certificate_issued:CERT-DEMO-2026-0001' },
    {
      $setOnInsert: {
        userId: student1._id,
        eventKey: 'demo:certificate_issued:CERT-DEMO-2026-0001',
        type: 'certificate_issued',
        title: 'Certificate Issued',
        message: `Your certificate (${issuedCert.certificateId}) for "${completedWs.title}" is ready.`,
        metadata: { certificateId: issuedCert.certificateId },
        isRead: false,
      },
    },
    { upsert: true }
  );

  // 10. CMS Content
  const contentBlocks = [
    {
      key: 'about',
      title: 'About Smart Workshop Platform',
      body: 'A platform for discovering workshops, managing attendance, and issuing verifiable certificates.',
    },
    {
      key: 'privacy-policy',
      title: 'Privacy Policy',
      body: 'Participant names are masked on public verification pages unless explicit consent is granted during registration.',
    },
    {
      key: 'terms',
      title: 'Terms of Participation',
      body: 'Certificate eligibility requires finalized attendance meeting or exceeding the workshop threshold.',
    },
  ];
  for (const block of contentBlocks) {
    await ContentModel.updateOne(
      { key: block.key },
      { $setOnInsert: { ...block, isPublished: true, updatedBy: adminUser._id } },
      { upsert: true }
    );
  }

  // 11. Append-only Audit Log entry (insert once)
  const existingSeedAudit = await AuditLogModel.findOne({
    action: 'DEMO_DATA_SEEDED',
    entityId: 'seed-demo-v1',
  });
  if (!existingSeedAudit) {
    await AuditLogModel.create({
      actorId: adminUser._id,
      actorRole: 'Administrator',
      action: 'DEMO_DATA_SEEDED',
      entityType: 'System',
      entityId: 'seed-demo-v1',
      reason: 'Development demo dataset populated across all models',
      metadata: {
        workshops: [completedWs.slug, publishedWs.slug, draftWs.slug],
      },
    });
  }

  logger.info('Demo seed completed successfully across all models (idempotent)');
  await disconnectDatabase();
}

seedDemo().catch((err) => {
  logger.fatal({ err }, 'Demo seed script failed');
  process.exit(1);
});
