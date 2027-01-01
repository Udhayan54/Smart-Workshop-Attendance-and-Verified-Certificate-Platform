import crypto from 'crypto';
import { Types } from 'mongoose';
import { logAudit } from '../../common/utils/audit';
import { logger } from '../../config/logger';
import { AttendanceModel } from '../attendance/attendance.model';
import { RegistrationModel } from '../registrations/registration.model';
import { SessionModel } from '../sessions/session.model';
import { WorkshopModel } from '../workshops/workshop.model';
import { CertificateModel, ICertificate } from './certificate.model';

export function generateCertificateId(): string {
  const year = new Date().getUTCFullYear();
  return `CERT-${year}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

export function generateVerificationToken(): string {
  return crypto.randomBytes(16).toString('hex');
}

export interface SyncPendingResult {
  createdCount: number;
  certificates: ICertificate[];
}

/**
 * Idempotently creates PendingApproval certificate records for all eligible
 * Confirmed registrations in a Completed workshop whose non-cancelled sessions
 * are all Finalized. Never duplicates or modifies existing PendingApproval,
 * Issued, Failed, or Revoked certificates.
 */
export async function syncPendingCertificatesForWorkshop(
  workshopId: string | Types.ObjectId,
  options?: { actorId?: Types.ObjectId | null; actorRole?: string; ipAddress?: string }
): Promise<SyncPendingResult> {
  const workshop = await WorkshopModel.findById(workshopId);
  if (!workshop || workshop.status !== 'Completed') {
    return { createdCount: 0, certificates: [] };
  }

  const nonCancelledSessions = await SessionModel.find({
    workshopId: workshop._id,
    status: { $ne: 'Cancelled' },
  }).select('_id status');

  if (nonCancelledSessions.length === 0) {
    return { createdCount: 0, certificates: [] };
  }

  const hasUnfinalized = nonCancelledSessions.some((s) => s.status !== 'Finalized');
  if (hasUnfinalized) {
    return { createdCount: 0, certificates: [] };
  }

  const sessionIds = nonCancelledSessions.map((s) => s._id);
  const totalSessions = sessionIds.length;

  const registrations = await RegistrationModel.find({
    workshopId: workshop._id,
    status: 'Confirmed',
  }).populate('studentId', 'name email');

  const created: ICertificate[] = [];

  for (const reg of registrations) {
    const student = reg.studentId as unknown as {
      _id?: Types.ObjectId;
      name?: string;
      email?: string;
    } | null;
    if (!student?._id) continue;

    // Never duplicate or overwrite any existing certificate (PendingApproval, Issued, Failed, Revoked)
    const existing = await CertificateModel.findOne({ registrationId: reg._id }).select('_id');
    if (existing) continue;

    const records = await AttendanceModel.find({
      workshopId: workshop._id,
      studentId: student._id,
      sessionId: { $in: sessionIds },
    }).select('status');

    // Rule: Excused is NOT counted as Present.
    const presentSessions = records.filter((r) => r.status === 'Present').length;
    const attendancePercentage =
      totalSessions > 0 ? Number(((presentSessions / totalSessions) * 100).toFixed(2)) : 0;

    if (attendancePercentage < workshop.eligibilityPercentage) {
      continue;
    }

    try {
      const cert = await CertificateModel.create({
        certificateId: generateCertificateId(),
        verificationToken: generateVerificationToken(),
        workshopId: workshop._id,
        registrationId: reg._id,
        studentId: student._id,
        studentNameSnapshot: student.name ?? 'Participant',
        workshopTitleSnapshot: workshop.title,
        attendancePercentageSnapshot: attendancePercentage,
        consentToDisplayName: Boolean(reg.certificateConsent),
        status: 'PendingApproval',
        submittedBy: options?.actorId ?? null,
        submittedAt: new Date(),
      });
      created.push(cert);
    } catch (err) {
      const mongoErr = err as { code?: number };
      if (mongoErr?.code === 11000) {
        // Concurrent sync already created the record; safe to ignore.
        continue;
      }
      logger.error({ err, registrationId: String(reg._id) }, 'Failed to create pending certificate');
      throw err;
    }
  }

  if (created.length > 0) {
    await logAudit({
      actorId: options?.actorId ?? null,
      actorRole: options?.actorRole ?? 'System',
      action: 'CERTIFICATES_PENDING_SYNCED',
      entityType: 'Workshop',
      entityId: workshop._id,
      metadata: { createdCount: created.length },
      ipAddress: options?.ipAddress,
    });
  }

  return { createdCount: created.length, certificates: created };
}
