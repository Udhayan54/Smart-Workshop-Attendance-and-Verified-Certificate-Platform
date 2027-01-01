import fs from 'fs';
import { Router, Request, Response, NextFunction } from 'express';
import { Types } from 'mongoose';
import { z } from 'zod';
import { env } from '../../config/env';
import { AppError } from '../../common/errors/AppError';
import { requireAuth, requireCsrf, requireRoles } from '../../common/middleware/auth.middleware';
import { validate } from '../../common/middleware/validate';
import { logAudit } from '../../common/utils/audit';
import { sendSuccess } from '../../common/utils/response';
import { resolveSafeFilePath } from '../../common/utils/storage';
import { calculateEligibility } from '../attendance/attendance.routes';
import { RegistrationModel } from '../registrations/registration.model';
import { SessionModel } from '../sessions/session.model';
import { notifyUser } from '../support/notification.service';
import { getOrCreateSettings } from '../support/settings.model';
import { assertCanManageWorkshop } from '../workshops/workshop.helpers';
import { WorkshopModel } from '../workshops/workshop.model';
import {
  generateCertificateId,
  generateVerificationToken,
  syncPendingCertificatesForWorkshop,
} from './certificate.helpers';
import { CertificateModel, ICertificate } from './certificate.model';
import { generateCertificatePdf } from './certificate.pdf';

const router = Router();

function maskName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'Participant';
  return parts
    .map((p) => (p.length <= 2 ? `${p[0]}*` : `${p[0]}${'*'.repeat(Math.min(4, p.length - 1))}`))
    .join(' ');
}

async function assertWorkshopReadyForCertificates(workshopId: string | Types.ObjectId) {
  const workshop = await WorkshopModel.findById(workshopId);
  if (!workshop) {
    throw new AppError('Workshop not found', 404, 'WORKSHOP_NOT_FOUND');
  }
  if (workshop.status !== 'Completed') {
    throw new AppError(
      'Workshop must be marked Completed before certificates can be issued',
      400,
      'WORKSHOP_NOT_COMPLETED'
    );
  }
  const unfinalizedCount = await SessionModel.countDocuments({
    workshopId: workshop._id,
    status: { $nin: ['Finalized', 'Cancelled'] },
  });
  if (unfinalizedCount > 0) {
    throw new AppError(
      'All non-cancelled sessions must be finalized before issuing certificates',
      400,
      'SESSIONS_NOT_FINALIZED'
    );
  }
  return workshop;
}

async function renderAndSavePdf(certificate: ICertificate): Promise<ICertificate> {
  const settings = await getOrCreateSettings();
  const issueDate = certificate.issuedAt ?? new Date();
  const verificationUrl = `${env.WEB_APP_URL}/verify-certificate/${certificate.certificateId}`;

  certificate.generationAttempts += 1;
  try {
    const fileName = await generateCertificatePdf({
      certificateId: certificate.certificateId,
      verificationUrl,
      studentName: certificate.studentNameSnapshot,
      workshopTitle: certificate.workshopTitleSnapshot,
      issueDate,
      issuerName: settings.certificateTemplate.issuerName,
      heading: settings.certificateTemplate.heading,
      footerText: settings.certificateTemplate.footerText,
      signatoryTitle: settings.certificateTemplate.signatoryTitle,
    });
    certificate.pdfFile = fileName;
    certificate.issuedAt = issueDate;
    certificate.status = 'Issued';
    certificate.lastError = '';
  } catch (err) {
    certificate.status = 'Failed';
    certificate.lastError = err instanceof Error ? err.message.slice(0, 500) : 'PDF generation failed';
  }
  await certificate.save();
  return certificate;
}

const issueSchema = z.object({
  body: z.object({
    registrationId: z.string().refine((v) => Types.ObjectId.isValid(v), 'Invalid registration ID'),
  }),
});

const batchSchema = z.object({
  body: z.object({
    workshopId: z.string().refine((v) => Types.ObjectId.isValid(v), 'Invalid workshop ID'),
  }),
});

const revokeSchema = z.object({
  body: z.object({
    reason: z.string().trim().min(3, 'Revocation reason is required').max(500),
  }),
});

const rejectRegistrationSchema = z.object({
  body: z.object({
    registrationId: z.string().refine((v) => Types.ObjectId.isValid(v), 'Invalid registration ID'),
    reason: z.string().trim().min(3, 'Rejection reason is required').max(500),
  }),
});

// PUBLIC: verify certificate by certificateId (limited info only; no email/phone)
router.get('/verify/:certificateId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const cert = await CertificateModel.findOne({
      certificateId: req.params.certificateId.trim().toUpperCase(),
    });
    if (!cert) {
      sendSuccess(
        res,
        { status: 'Not found', certificate: null },
        'Certificate not found',
        200
      );
      return;
    }

    const displayName = cert.consentToDisplayName
      ? cert.studentNameSnapshot
      : maskName(cert.studentNameSnapshot);

    const status = cert.status === 'Revoked' ? 'Revoked' : cert.status === 'Issued' ? 'Valid' : 'Not found';
    sendSuccess(
      res,
      {
        status,
        certificate: {
          certificateId: cert.certificateId,
          participantName: displayName,
          workshopTitle: cert.workshopTitleSnapshot,
          issuedAt: cert.issuedAt,
          ...(cert.status === 'Revoked' ? { revokedAt: cert.revokedAt, revokeReason: cert.revokeReason } : {}),
        },
      },
      `Certificate verification status: ${status}`,
      200
    );
  } catch (err) {
    next(err);
  }
});

// STUDENT: view own certificates
router.get(
  '/my',
  requireAuth,
  requireRoles('Student'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const certificates = await CertificateModel.find({ studentId: req.user!._id })
        .populate('workshopId', 'title slug status')
        .sort({ createdAt: -1 });
      sendSuccess(res, { certificates }, 'Student certificates retrieved', 200);
    } catch (err) {
      next(err);
    }
  }
);

// ADMIN/COORDINATOR: list eligible students for a workshop
router.get(
  '/workshops/:workshopId/eligible',
  requireAuth,
  requireRoles('Administrator', 'Coordinator'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!Types.ObjectId.isValid(req.params.workshopId)) {
        throw new AppError('Invalid workshop ID', 400, 'INVALID_ID');
      }
      const workshop = await WorkshopModel.findById(req.params.workshopId);
      if (!workshop) {
        throw new AppError('Workshop not found', 404, 'WORKSHOP_NOT_FOUND');
      }
      assertCanManageWorkshop(req.user!, workshop);

      const registrations = await RegistrationModel.find({
        workshopId: workshop._id,
        status: 'Confirmed',
      }).populate('studentId', 'name email');

      const eligible: Array<Record<string, unknown>> = [];
      for (const reg of registrations) {
        const student = reg.studentId as unknown as { _id: Types.ObjectId; name: string; email: string };
        const calc = await calculateEligibility(workshop._id, student._id);
        if (calc.isEligible) {
          const existing = await CertificateModel.findOne({ registrationId: reg._id }).select('certificateId status');
          eligible.push({
            registrationId: reg._id.toString(),
            student: { id: student._id.toString(), name: student.name, email: student.email },
            ...calc,
            certificate: existing ? { id: existing._id.toString(), certificateId: existing.certificateId, status: existing.status } : null,
          });
        }
      }

      sendSuccess(res, { workshopId: workshop._id.toString(), eligible }, 'Eligible students retrieved', 200);
    } catch (err) {
      next(err);
    }
  }
);

// COORDINATOR: submit eligible batch for Administrator approval
router.post(
  '/submit-batch',
  requireAuth,
  requireCsrf,
  requireRoles('Coordinator', 'Administrator'),
  validate(batchSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const existingWorkshop = await WorkshopModel.findById(req.body.workshopId);
      if (!existingWorkshop) {
        throw new AppError('Workshop not found', 404, 'WORKSHOP_NOT_FOUND');
      }
      assertCanManageWorkshop(req.user!, existingWorkshop);
      const workshop = await assertWorkshopReadyForCertificates(existingWorkshop._id);

      const syncResult = await syncPendingCertificatesForWorkshop(workshop._id, {
        actorId: req.user!._id,
        actorRole: req.user!.role,
        ipAddress: req.ip,
      });

      const pendingCertificates = await CertificateModel.find({
        workshopId: workshop._id,
        status: 'PendingApproval',
      }).sort({ createdAt: -1 });

      await logAudit({
        actorId: req.user!._id,
        actorRole: req.user!.role,
        action: 'CERTIFICATES_BATCH_SUBMITTED',
        entityType: 'Workshop',
        entityId: workshop._id,
        metadata: {
          newlyCreatedCount: syncResult.createdCount,
          pendingCount: pendingCertificates.length,
        },
        ipAddress: req.ip,
      });

      sendSuccess(
        res,
        {
          submittedCount: pendingCertificates.length,
          newlyCreatedCount: syncResult.createdCount,
          certificates: pendingCertificates,
        },
        'Batch submitted for approval',
        201
      );
    } catch (err) {
      next(err);
    }
  }
);

// ADMIN: issue single certificate
router.post(
  '/issue',
  requireAuth,
  requireCsrf,
  requireRoles('Administrator'),
  validate(issueSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reg = await RegistrationModel.findById(req.body.registrationId).populate(
        'studentId',
        'name email'
      );
      if (!reg || reg.status !== 'Confirmed') {
        throw new AppError('Confirmed registration not found', 404, 'REGISTRATION_NOT_FOUND');
      }
      const workshop = await assertWorkshopReadyForCertificates(reg.workshopId);

      const student = reg.studentId as unknown as { _id: Types.ObjectId; name: string; email: string };
      const calc = await calculateEligibility(workshop._id, student._id);
      if (!calc.isEligible) {
        throw new AppError(
          `Student is not eligible (${calc.attendancePercentage}% < ${calc.requiredPercentage}%)`,
          400,
          'NOT_ELIGIBLE'
        );
      }

      const existing = await CertificateModel.findOne({ registrationId: reg._id });
      if (existing) {
        if (existing.status === 'Issued') {
          throw new AppError('Certificate already issued for this registration', 409, 'DUPLICATE_CERTIFICATE');
        }
        if (existing.status === 'Revoked') {
          throw new AppError('Certificate was revoked and cannot be reissued', 400, 'CERTIFICATE_REVOKED');
        }
        if (existing.status === 'Rejected') {
          throw new AppError('Certificate request was rejected and cannot be issued', 400, 'CERTIFICATE_REJECTED');
        }
        existing.issuedBy = req.user!._id;
        existing.issuedAt = new Date();
        const rendered = await renderAndSavePdf(existing);
        if (rendered.status === 'Issued') {
          await notifyUser({
            userId: student._id,
            eventKey: `certificate_issued:${rendered._id.toString()}`,
            type: 'certificate_issued',
            title: 'Certificate Issued',
            message: `Your certificate (${rendered.certificateId}) for "${workshop.title}" is ready to download.`,
            metadata: { certificateId: rendered.certificateId, workshopId: workshop._id.toString() },
          });
        }
        await logAudit({
          actorId: req.user!._id,
          actorRole: req.user!.role,
          action: 'CERTIFICATE_ISSUED',
          entityType: 'Certificate',
          entityId: rendered._id,
          metadata: { certificateId: rendered.certificateId, status: rendered.status },
          ipAddress: req.ip,
        });
        sendSuccess(res, { certificate: rendered }, 'Certificate issued successfully', 200);
        return;
      }

      let cert = await CertificateModel.create({
        certificateId: generateCertificateId(),
        verificationToken: generateVerificationToken(),
        workshopId: workshop._id,
        registrationId: reg._id,
        studentId: student._id,
        studentNameSnapshot: student.name,
        workshopTitleSnapshot: workshop.title,
        attendancePercentageSnapshot: calc.attendancePercentage,
        consentToDisplayName: reg.certificateConsent,
        status: 'PendingApproval',
        issuedBy: req.user!._id,
        issuedAt: new Date(),
      });

      await renderAndSavePdf(cert);

      if (cert.status === 'Issued') {
        await notifyUser({
          userId: student._id,
          eventKey: `certificate_issued:${cert._id.toString()}`,
          type: 'certificate_issued',
          title: 'Certificate Issued',
          message: `Your certificate (${cert.certificateId}) for "${workshop.title}" is ready to download.`,
          metadata: { certificateId: cert.certificateId, workshopId: workshop._id.toString() },
        });
      }

      await logAudit({
        actorId: req.user!._id,
        actorRole: req.user!.role,
        action: 'CERTIFICATE_ISSUED',
        entityType: 'Certificate',
        entityId: cert._id,
        metadata: { certificateId: cert.certificateId, status: cert.status },
        ipAddress: req.ip,
      });

      sendSuccess(res, { certificate: cert }, 'Certificate issued successfully', 201);
    } catch (err) {
      next(err);
    }
  }
);

// ADMIN: batch issue all eligible / pending certificates for a workshop
router.post(
  '/issue-batch',
  requireAuth,
  requireCsrf,
  requireRoles('Administrator'),
  validate(batchSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const workshop = await assertWorkshopReadyForCertificates(req.body.workshopId);

      const registrations = await RegistrationModel.find({
        workshopId: workshop._id,
        status: 'Confirmed',
      }).populate('studentId', 'name email');

      const issued: ICertificate[] = [];
      let skipped = 0;

      for (const reg of registrations) {
        const student = reg.studentId as unknown as { _id: Types.ObjectId; name: string; email: string };
        const calc = await calculateEligibility(workshop._id, student._id);
        if (!calc.isEligible) {
          skipped += 1;
          continue;
        }

        let cert = await CertificateModel.findOne({ registrationId: reg._id });
        if (cert && (cert.status === 'Issued' || cert.status === 'Revoked' || cert.status === 'Rejected')) {
          skipped += 1;
          continue;
        }

        if (!cert) {
          cert = await CertificateModel.create({
            certificateId: generateCertificateId(),
            verificationToken: generateVerificationToken(),
            workshopId: workshop._id,
            registrationId: reg._id,
            studentId: student._id,
            studentNameSnapshot: student.name,
            workshopTitleSnapshot: workshop.title,
            attendancePercentageSnapshot: calc.attendancePercentage,
            consentToDisplayName: reg.certificateConsent,
            status: 'PendingApproval',
            issuedBy: req.user!._id,
            issuedAt: new Date(),
          });
        } else {
          cert.issuedBy = req.user!._id;
          cert.issuedAt = new Date();
        }

        await renderAndSavePdf(cert);
        if (cert.status === 'Issued') {
          await notifyUser({
            userId: student._id,
            eventKey: `certificate_issued:${cert._id.toString()}`,
            type: 'certificate_issued',
            title: 'Certificate Issued',
            message: `Your certificate (${cert.certificateId}) for "${workshop.title}" is ready to download.`,
            metadata: { certificateId: cert.certificateId, workshopId: workshop._id.toString() },
          });
        }
        issued.push(cert);
      }

      await logAudit({
        actorId: req.user!._id,
        actorRole: req.user!.role,
        action: 'CERTIFICATES_BATCH_ISSUED',
        entityType: 'Workshop',
        entityId: workshop._id,
        metadata: { issuedCount: issued.length, skippedCount: skipped },
        ipAddress: req.ip,
      });

      sendSuccess(
        res,
        { issuedCount: issued.length, skippedCount: skipped, certificates: issued },
        'Batch certificate issuance completed',
        200
      );
    } catch (err) {
      next(err);
    }
  }
);

// ADMIN: retry failed PDF generation while preserving the SAME certificateId
router.post(
  '/:id/retry',
  requireAuth,
  requireCsrf,
  requireRoles('Administrator'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!Types.ObjectId.isValid(req.params.id)) {
        throw new AppError('Invalid certificate ID', 400, 'INVALID_ID');
      }
      const cert = await CertificateModel.findById(req.params.id);
      if (!cert) {
        throw new AppError('Certificate not found', 404, 'CERTIFICATE_NOT_FOUND');
      }
      if (cert.status === 'Revoked') {
        throw new AppError('Revoked certificates cannot be regenerated', 400, 'CERTIFICATE_REVOKED');
      }

      await renderAndSavePdf(cert);
      await logAudit({
        actorId: req.user!._id,
        actorRole: req.user!.role,
        action: 'CERTIFICATE_RETRIED',
        entityType: 'Certificate',
        entityId: cert._id,
        metadata: { certificateId: cert.certificateId, status: cert.status },
        ipAddress: req.ip,
      });

      sendSuccess(res, { certificate: cert }, 'Certificate generation retried', 200);
    } catch (err) {
      next(err);
    }
  }
);

// PROTECTED DOWNLOAD: only owning student, assigned coordinator, or admin; BLOCKED if revoked
router.get(
  '/:id/download',
  requireAuth,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!Types.ObjectId.isValid(req.params.id)) {
        throw new AppError('Invalid certificate ID', 400, 'INVALID_ID');
      }
      const cert = await CertificateModel.findById(req.params.id);
      if (!cert) {
        throw new AppError('Certificate not found', 404, 'CERTIFICATE_NOT_FOUND');
      }

      if (req.user!.role === 'Student') {
        if (cert.studentId.toString() !== req.user!._id.toString()) {
          throw new AppError('You can only download your own certificate', 403, 'FORBIDDEN');
        }
      } else {
        const workshop = await WorkshopModel.findById(cert.workshopId);
        if (!workshop) throw new AppError('Workshop not found', 404, 'WORKSHOP_NOT_FOUND');
        assertCanManageWorkshop(req.user!, workshop);
      }

      if (cert.status === 'Revoked') {
        throw new AppError('This certificate has been revoked and cannot be downloaded', 403, 'CERTIFICATE_REVOKED');
      }
      if (cert.status !== 'Issued' || !cert.pdfFile) {
        throw new AppError('Certificate PDF is not yet available', 400, 'CERTIFICATE_NOT_READY');
      }

      const fullPath = resolveSafeFilePath(env.CERTIFICATE_DIR, cert.pdfFile);
      if (!fs.existsSync(fullPath)) {
        throw new AppError('Certificate file missing on disk', 404, 'FILE_NOT_FOUND');
      }

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${cert.certificateId}.pdf"`);
      res.sendFile(fullPath);
    } catch (err) {
      next(err);
    }
  }
);

// ADMIN: reject an eligible registration directly (creates or updates certificate to Rejected)
router.post(
  '/reject',
  requireAuth,
  requireCsrf,
  requireRoles('Administrator'),
  validate(rejectRegistrationSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reg = await RegistrationModel.findById(req.body.registrationId).populate(
        'studentId',
        'name email'
      );
      if (!reg || reg.status !== 'Confirmed') {
        throw new AppError('Confirmed registration not found', 404, 'REGISTRATION_NOT_FOUND');
      }
      const workshop = await assertWorkshopReadyForCertificates(reg.workshopId);

      const student = reg.studentId as unknown as { _id: Types.ObjectId; name: string; email: string };
      const calc = await calculateEligibility(workshop._id, student._id);

      let cert = await CertificateModel.findOne({ registrationId: reg._id });
      if (cert) {
        if (cert.status === 'Issued') {
          throw new AppError('Issued certificate must be revoked, not rejected', 400, 'ALREADY_ISSUED');
        }
        if (cert.status === 'Revoked' || cert.status === 'Rejected') {
          throw new AppError(`Certificate is already ${cert.status.toLowerCase()}`, 400, 'ALREADY_FINALIZED');
        }
        cert.status = 'Rejected';
        cert.revokedAt = new Date();
        cert.revokedBy = req.user!._id;
        cert.revokeReason = req.body.reason;
        await cert.save();
      } else {
        cert = await CertificateModel.create({
          certificateId: generateCertificateId(),
          verificationToken: generateVerificationToken(),
          workshopId: workshop._id,
          registrationId: reg._id,
          studentId: student._id,
          studentNameSnapshot: student.name,
          workshopTitleSnapshot: workshop.title,
          attendancePercentageSnapshot: calc.attendancePercentage,
          consentToDisplayName: reg.certificateConsent,
          status: 'Rejected',
          revokedAt: new Date(),
          revokedBy: req.user!._id,
          revokeReason: req.body.reason,
        });
      }

      await notifyUser({
        userId: cert.studentId,
        eventKey: `certificate_rejected:${cert._id.toString()}`,
        type: 'certificate_revoked',
        title: 'Certificate Request Rejected',
        message: `Your certificate request for "${workshop.title}" was rejected. Reason: ${req.body.reason}`,
        metadata: { certificateId: cert.certificateId },
      });

      await logAudit({
        actorId: req.user!._id,
        actorRole: req.user!.role,
        action: 'CERTIFICATE_REJECTED',
        entityType: 'Certificate',
        entityId: cert._id,
        reason: req.body.reason,
        metadata: { certificateId: cert.certificateId },
        ipAddress: req.ip,
      });

      sendSuccess(res, { certificate: cert }, 'Certificate request rejected', 200);
    } catch (err) {
      next(err);
    }
  }
);

// ADMIN: reject a pending certificate record with mandatory reason
router.post(
  '/:id/reject',
  requireAuth,
  requireCsrf,
  requireRoles('Administrator'),
  validate(revokeSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!Types.ObjectId.isValid(req.params.id)) {
        throw new AppError('Invalid certificate ID', 400, 'INVALID_ID');
      }
      const cert = await CertificateModel.findById(req.params.id);
      if (!cert) {
        throw new AppError('Certificate not found', 404, 'CERTIFICATE_NOT_FOUND');
      }
      if (cert.status === 'Issued') {
        throw new AppError('Issued certificate must be revoked, not rejected', 400, 'ALREADY_ISSUED');
      }
      if (cert.status === 'Revoked' || cert.status === 'Rejected') {
        throw new AppError(`Certificate is already ${cert.status.toLowerCase()}`, 400, 'ALREADY_FINALIZED');
      }

      cert.status = 'Rejected';
      cert.revokedAt = new Date();
      cert.revokedBy = req.user!._id;
      cert.revokeReason = req.body.reason;
      await cert.save();

      await notifyUser({
        userId: cert.studentId,
        eventKey: `certificate_rejected:${cert._id.toString()}`,
        type: 'certificate_revoked',
        title: 'Certificate Request Rejected',
        message: `Your certificate request (${cert.certificateId}) for "${cert.workshopTitleSnapshot}" was rejected. Reason: ${req.body.reason}`,
        metadata: { certificateId: cert.certificateId },
      });

      await logAudit({
        actorId: req.user!._id,
        actorRole: req.user!.role,
        action: 'CERTIFICATE_REJECTED',
        entityType: 'Certificate',
        entityId: cert._id,
        reason: req.body.reason,
        metadata: { certificateId: cert.certificateId },
        ipAddress: req.ip,
      });

      sendSuccess(res, { certificate: cert }, 'Certificate request rejected', 200);
    } catch (err) {
      next(err);
    }
  }
);

// ADMIN: revoke certificate with mandatory reason
router.post(
  '/:id/revoke',
  requireAuth,
  requireCsrf,
  requireRoles('Administrator'),
  validate(revokeSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!Types.ObjectId.isValid(req.params.id)) {
        throw new AppError('Invalid certificate ID', 400, 'INVALID_ID');
      }
      const cert = await CertificateModel.findById(req.params.id);
      if (!cert) {
        throw new AppError('Certificate not found', 404, 'CERTIFICATE_NOT_FOUND');
      }
      if (cert.status === 'Revoked') {
        throw new AppError('Certificate is already revoked', 400, 'ALREADY_REVOKED');
      }

      cert.status = 'Revoked';
      cert.revokedAt = new Date();
      cert.revokedBy = req.user!._id;
      cert.revokeReason = req.body.reason;
      await cert.save();

      await notifyUser({
        userId: cert.studentId,
        eventKey: `certificate_revoked:${cert._id.toString()}`,
        type: 'certificate_revoked',
        title: 'Certificate Revoked',
        message: `Your certificate (${cert.certificateId}) for "${cert.workshopTitleSnapshot}" was revoked. Reason: ${req.body.reason}`,
        metadata: { certificateId: cert.certificateId },
      });

      await logAudit({
        actorId: req.user!._id,
        actorRole: req.user!.role,
        action: 'CERTIFICATE_REVOKED',
        entityType: 'Certificate',
        entityId: cert._id,
        reason: req.body.reason,
        metadata: { certificateId: cert.certificateId },
        ipAddress: req.ip,
      });

      sendSuccess(res, { certificate: cert }, 'Certificate revoked successfully', 200);
    } catch (err) {
      next(err);
    }
  }
);

// ADMIN/COORDINATOR: list certificates (auto-syncs eligible PendingApproval records idempotently)
router.get(
  '/',
  requireAuth,
  requireRoles('Administrator', 'Coordinator'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const filter: Record<string, unknown> = {};
      if (typeof req.query.workshopId === 'string') {
        if (!Types.ObjectId.isValid(req.query.workshopId)) {
          throw new AppError('Invalid workshop ID', 400, 'INVALID_ID');
        }
        const workshop = await WorkshopModel.findById(req.query.workshopId);
        if (!workshop) throw new AppError('Workshop not found', 404, 'WORKSHOP_NOT_FOUND');
        assertCanManageWorkshop(req.user!, workshop);
        filter.workshopId = workshop._id;

        if (workshop.status === 'Completed') {
          await syncPendingCertificatesForWorkshop(workshop._id, {
            actorId: req.user!._id,
            actorRole: req.user!.role,
            ipAddress: req.ip,
          });
        }
      } else {
        const wsFilter: Record<string, unknown> = { status: 'Completed' };
        if (req.user!.role === 'Coordinator') {
          wsFilter.coordinatorIds = req.user!._id;
          const assigned = await WorkshopModel.find({ coordinatorIds: req.user!._id }).select('_id');
          filter.workshopId = { $in: assigned.map((w) => w._id) };
        }
        const completedWorkshops = await WorkshopModel.find(wsFilter).select('_id');
        for (const cw of completedWorkshops) {
          await syncPendingCertificatesForWorkshop(cw._id, {
            actorId: req.user!._id,
            actorRole: req.user!.role,
            ipAddress: req.ip,
          });
        }
      }
      if (typeof req.query.status === 'string') {
        filter.status = req.query.status;
      }

      const certificates = await CertificateModel.find(filter)
        .populate('workshopId', 'title slug')
        .sort({ createdAt: -1 });
      sendSuccess(res, { certificates }, 'Certificates retrieved', 200);
    } catch (err) {
      next(err);
    }
  }
);

export const certificatesRouter = router;
