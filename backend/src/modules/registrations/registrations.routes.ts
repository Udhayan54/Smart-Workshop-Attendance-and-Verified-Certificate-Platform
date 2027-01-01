import crypto from 'crypto';
import QRCode from 'qrcode';
import { Router, Request, Response, NextFunction } from 'express';
import { Types } from 'mongoose';
import { z } from 'zod';
import { env } from '../../config/env';
import { AppError } from '../../common/errors/AppError';
import { requireAuth, requireCsrf, requireRoles } from '../../common/middleware/auth.middleware';
import { validate } from '../../common/middleware/validate';
import { logAudit } from '../../common/utils/audit';
import { toCsv } from '../../common/utils/csv';
import { sendMail } from '../../common/utils/mailer';
import { sendSuccess } from '../../common/utils/response';
import { withTransaction } from '../../common/utils/transaction';
import { notifyUser } from '../support/notification.service';
import { IUser } from '../users/user.model';
import { assertCanManageWorkshop } from '../workshops/workshop.helpers';
import { WorkshopModel } from '../workshops/workshop.model';
import { IRegistration, RegistrationModel } from './registration.model';

const router = Router();
const MAX_EMAIL_ATTEMPTS = 3;

function generateRef(): string {
  return `REG-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

function generateTicketToken(): string {
  return `TKT-${crypto.randomBytes(16).toString('hex')}`;
}

export async function dispatchTicketEmail(
  registration: IRegistration,
  student: Pick<IUser, 'name' | 'email'>,
  workshopTitle: string
): Promise<void> {
  if (registration.emailAttempts >= MAX_EMAIL_ATTEMPTS) {
    throw new AppError(
      `Maximum email retry limit (${MAX_EMAIL_ATTEMPTS}) reached`,
      400,
      'EMAIL_RETRY_LIMIT'
    );
  }

  registration.emailAttempts += 1;
  try {
    const qrBuffer = await QRCode.toBuffer(registration.ticketToken, {
      type: 'png',
      width: 240,
      margin: 2,
    });
    const portalUrl = `${env.WEB_APP_URL}/student/registrations`;
    const sent = await sendMail({
      to: student.email,
      subject: `Workshop Ticket Confirmation - ${workshopTitle}`,
      text: `Hello ${student.name},\n\nYour registration (${registration.registrationRef}) for "${workshopTitle}" is confirmed.\nTicket Token: ${registration.ticketToken}\n\nPlease present your QR ticket at check-in.\nView your registrations: ${portalUrl}`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 12px;">
          <h2 style="color: #013230; margin-top: 0;">Workshop Registration Confirmed</h2>
          <p style="color: #374151;">Hello <strong>${student.name}</strong>,</p>
          <p style="color: #374151;">Your registration for <strong>${workshopTitle}</strong> is confirmed.</p>
          <table style="width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 14px;">
            <tr>
              <td style="padding: 8px; background: #f3f4f6; font-weight: bold;">Registration Ref</td>
              <td style="padding: 8px; border: 1px solid #e5e7eb; font-family: monospace;">${registration.registrationRef}</td>
            </tr>
            <tr>
              <td style="padding: 8px; background: #f3f4f6; font-weight: bold;">Ticket Token</td>
              <td style="padding: 8px; border: 1px solid #e5e7eb; font-family: monospace;">${registration.ticketToken}</td>
            </tr>
          </table>
          <div style="text-align: center; margin: 20px 0;">
            <img src="cid:workshop-ticket-qr" alt="Workshop QR Ticket" width="200" height="200" style="border: 1px solid #e5e7eb; border-radius: 8px; padding: 8px;" />
            <p style="color: #6b7280; font-size: 12px; margin-top: 8px;">Present this QR code at workshop check-in.</p>
          </div>
          <p style="margin: 20px 0;">
            <a href="${portalUrl}" style="background: #FF6A1F; color: #ffffff; text-decoration: none; padding: 10px 20px; border-radius: 8px; font-weight: bold;">
              View My Registrations
            </a>
          </p>
        </div>
      `,
      attachments: [
        {
          filename: `${registration.registrationRef}-qr.png`,
          content: qrBuffer,
          cid: 'workshop-ticket-qr',
        },
      ],
    });
    if (sent) {
      registration.emailStatus = 'sent';
      registration.emailSentAt = new Date();
      registration.emailLastError = '';
    } else {
      registration.emailStatus = 'pending';
      registration.emailLastError = 'SMTP not configured';
    }
  } catch (err) {
    registration.emailStatus = 'failed';
    registration.emailLastError =
      err instanceof Error ? err.message.slice(0, 500) : 'Email delivery failed';
  }
  await registration.save();
}

const registerWorkshopSchema = z.object({
  body: z.object({
    workshopId: z.string().refine((v) => Types.ObjectId.isValid(v), 'Invalid workshop ID'),
    certificateConsent: z.boolean().optional().default(false),
  }),
});

const cancelSchema = z.object({
  body: z.object({
    reason: z.string().trim().min(3, 'Cancellation reason is required').max(500),
  }),
});

// STUDENT: register for a published workshop (atomic capacity reservation)
router.post(
  '/',
  requireAuth,
  requireCsrf,
  requireRoles('Student'),
  validate(registerWorkshopSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const workshopId = new Types.ObjectId(req.body.workshopId);
      const studentId = req.user!._id;

      const { registration, workshopTitle } = await withTransaction(async (session) => {
        const workshop = await WorkshopModel.findById(workshopId).session(session);
        if (!workshop || workshop.status !== 'Published') {
          throw new AppError('Workshop is not open for registration', 400, 'WORKSHOP_NOT_PUBLISHED');
        }

        const now = new Date();
        if (workshop.registrationOpenAt && now < workshop.registrationOpenAt) {
          throw new AppError('Registration has not opened yet', 400, 'REGISTRATION_NOT_OPEN');
        }
        if (workshop.registrationCloseAt && now > workshop.registrationCloseAt) {
          throw new AppError('Registration has closed', 400, 'REGISTRATION_CLOSED');
        }

        const existing = await RegistrationModel.findOne({
          workshopId,
          studentId,
          status: 'Confirmed',
        }).session(session);
        if (existing) {
          throw new AppError('You are already registered for this workshop', 409, 'DUPLICATE_REGISTRATION');
        }

        // Atomic seat reservation: succeeds ONLY if reservedCount < capacity
        const reserved = await WorkshopModel.findOneAndUpdate(
          {
            _id: workshopId,
            status: 'Published',
            $expr: { $lt: ['$reservedCount', '$capacity'] },
          },
          { $inc: { reservedCount: 1 } },
          { new: true, session }
        );
        if (!reserved) {
          throw new AppError('Workshop is full; no seats available', 409, 'WORKSHOP_FULL');
        }

        try {
          const [created] = await RegistrationModel.create(
            [
              {
                workshopId,
                studentId,
                registrationRef: generateRef(),
                ticketToken: generateTicketToken(),
                status: 'Confirmed',
                seatReleased: false,
                emailStatus: 'pending',
                emailAttempts: 0,
                certificateConsent: Boolean(req.body.certificateConsent),
              },
            ],
            { session: session ?? undefined }
          );
          return { registration: created, workshopTitle: workshop.title };
        } catch (err) {
          // If duplicate key race occurred on standalone fallback, roll back seat increment
          if (!session) {
            await WorkshopModel.updateOne(
              { _id: workshopId, reservedCount: { $gt: 0 } },
              { $inc: { reservedCount: -1 } }
            );
          }
          const mongoErr = err as { code?: number };
          if (mongoErr?.code === 11000) {
            throw new AppError('You are already registered for this workshop', 409, 'DUPLICATE_REGISTRATION');
          }
          throw err;
        }
      });

      // Send QR ticket email AFTER registration is committed; failure NEVER cancels registration
      await dispatchTicketEmail(registration, req.user!, workshopTitle);

      await notifyUser({
        userId: studentId,
        eventKey: `registration_confirmed:${registration._id.toString()}`,
        type: 'registration_confirmed',
        title: 'Registration Confirmed',
        message: `You are registered for "${workshopTitle}". Ref: ${registration.registrationRef}.`,
        metadata: { workshopId: workshopId.toString(), registrationId: registration._id.toString() },
      });

      await logAudit({
        actorId: studentId,
        actorRole: req.user!.role,
        action: 'REGISTRATION_CREATED',
        entityType: 'Registration',
        entityId: registration._id,
        metadata: { workshopId: workshopId.toString(), registrationRef: registration.registrationRef },
        ipAddress: req.ip,
      });

      sendSuccess(res, { registration }, 'Registration confirmed successfully', 201);
    } catch (err) {
      next(err);
    }
  }
);

// STUDENT: view own registrations (includes online meeting link ONLY for Confirmed registrations)
router.get(
  '/my',
  requireAuth,
  requireRoles('Student'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const registrations = await RegistrationModel.find({ studentId: req.user!._id })
        .populate({
          path: 'workshopId',
          select: 'title slug mode venue onlineMeetingLink timezone status cancellationCutoffAt',
        })
        .sort({ createdAt: -1 });

      const sanitized = registrations.map((reg) => {
        const json = reg.toJSON() as Record<string, unknown>;
        if (reg.status !== 'Confirmed' && json.workshopId && typeof json.workshopId === 'object') {
          const workshopObj = { ...(json.workshopId as Record<string, unknown>) };
          delete workshopObj.onlineMeetingLink;
          json.workshopId = workshopObj;
        }
        return json;
      });

      sendSuccess(res, { registrations: sanitized }, 'Student registrations retrieved', 200);
    } catch (err) {
      next(err);
    }
  }
);

// STUDENT/STAFF/ADMIN: view ticket with QR data URL
router.get(
  '/:id/ticket',
  requireAuth,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!Types.ObjectId.isValid(req.params.id)) {
        throw new AppError('Invalid registration ID', 400, 'INVALID_ID');
      }
      const registration = await RegistrationModel.findById(req.params.id).populate(
        'studentId',
        'name email'
      );
      if (!registration) {
        throw new AppError('Registration not found', 404, 'REGISTRATION_NOT_FOUND');
      }

      const workshop = await WorkshopModel.findById(registration.workshopId).select(
        '+onlineMeetingLink'
      );
      if (!workshop) {
        throw new AppError('Workshop not found', 404, 'WORKSHOP_NOT_FOUND');
      }

      const ownerId =
        registration.studentId && typeof registration.studentId === 'object' && '_id' in registration.studentId
          ? String((registration.studentId as { _id: Types.ObjectId })._id)
          : String(registration.studentId);

      if (req.user!.role === 'Student') {
        if (ownerId !== req.user!._id.toString()) {
          throw new AppError('You can only view your own ticket', 403, 'FORBIDDEN');
        }
      } else {
        assertCanManageWorkshop(req.user!, workshop);
      }

      const qrDataUrl = await QRCode.toDataURL(registration.ticketToken);

      sendSuccess(
        res,
        {
          ticket: {
            registrationId: registration._id.toString(),
            registrationRef: registration.registrationRef,
            ticketToken: registration.ticketToken,
            status: registration.status,
            emailStatus: registration.emailStatus,
            qrDataUrl,
            workshop: {
              id: workshop._id.toString(),
              title: workshop.title,
              mode: workshop.mode,
              venue: workshop.venue,
              onlineMeetingLink:
                registration.status === 'Confirmed' ? workshop.onlineMeetingLink : '',
              timezone: workshop.timezone,
            },
          },
        },
        'Ticket retrieved successfully',
        200
      );
    } catch (err) {
      next(err);
    }
  }
);

// STUDENT (own) or ADMIN/ASSIGNED COORDINATOR: cancel registration (releases seat ONLY ONCE)
router.post(
  '/:id/cancel',
  requireAuth,
  requireCsrf,
  validate(cancelSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!Types.ObjectId.isValid(req.params.id)) {
        throw new AppError('Invalid registration ID', 400, 'INVALID_ID');
      }

      const registration = await withTransaction(async (session) => {
        const reg = await RegistrationModel.findById(req.params.id).session(session);
        if (!reg) {
          throw new AppError('Registration not found', 404, 'REGISTRATION_NOT_FOUND');
        }

        const workshop = await WorkshopModel.findById(reg.workshopId).session(session);
        if (!workshop) {
          throw new AppError('Workshop not found', 404, 'WORKSHOP_NOT_FOUND');
        }

        const isStudentOwner =
          req.user!.role === 'Student' && reg.studentId.toString() === req.user!._id.toString();
        if (req.user!.role === 'Student') {
          if (!isStudentOwner) {
            throw new AppError('You can only cancel your own registration', 403, 'FORBIDDEN');
          }
          if (workshop.cancellationCutoffAt && new Date() > workshop.cancellationCutoffAt) {
            throw new AppError(
              'Cancellation cutoff period has passed',
              400,
              'CANCELLATION_CUTOFF_PASSED'
            );
          }
        } else {
          assertCanManageWorkshop(req.user!, workshop);
        }

        if (reg.status === 'Cancelled') {
          throw new AppError('Registration is already cancelled', 400, 'ALREADY_CANCELLED');
        }

        const updatedReg = await RegistrationModel.findOneAndUpdate(
          { _id: reg._id, status: 'Confirmed', seatReleased: false },
          {
            $set: {
              status: 'Cancelled',
              seatReleased: true,
              cancelledAt: new Date(),
              cancelReason: req.body.reason,
              cancelledBy: req.user!._id,
            },
          },
          { new: true, session }
        );
        if (!updatedReg) {
          throw new AppError('Registration was already cancelled', 400, 'ALREADY_CANCELLED');
        }

        await WorkshopModel.updateOne(
          { _id: workshop._id, reservedCount: { $gt: 0 } },
          { $inc: { reservedCount: -1 } },
          { session: session ?? undefined }
        );

        return updatedReg;
      });

      await logAudit({
        actorId: req.user!._id,
        actorRole: req.user!.role,
        action: 'REGISTRATION_CANCELLED',
        entityType: 'Registration',
        entityId: registration._id,
        reason: req.body.reason,
        ipAddress: req.ip,
      });

      sendSuccess(res, { registration }, 'Registration cancelled and seat released', 200);
    } catch (err) {
      next(err);
    }
  }
);

// STUDENT (own) or ADMIN/COORDINATOR: resend QR ticket email (max 3 attempts)
router.post(
  '/:id/resend-email',
  requireAuth,
  requireCsrf,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!Types.ObjectId.isValid(req.params.id)) {
        throw new AppError('Invalid registration ID', 400, 'INVALID_ID');
      }
      const registration = await RegistrationModel.findById(req.params.id).populate(
        'studentId',
        'name email'
      );
      if (!registration) {
        throw new AppError('Registration not found', 404, 'REGISTRATION_NOT_FOUND');
      }
      if (registration.status !== 'Confirmed') {
        throw new AppError('Cannot resend ticket for a cancelled registration', 400, 'TICKET_CANCELLED');
      }
      const workshop = await WorkshopModel.findById(registration.workshopId);
      if (!workshop) {
        throw new AppError('Workshop not found', 404, 'WORKSHOP_NOT_FOUND');
      }

      const studentDoc = registration.studentId as unknown as Pick<IUser, 'name' | 'email'> & {
        _id: Types.ObjectId;
      };
      if (req.user!.role === 'Student') {
        if (studentDoc._id.toString() !== req.user!._id.toString()) {
          throw new AppError('Forbidden', 403, 'FORBIDDEN');
        }
      } else {
        assertCanManageWorkshop(req.user!, workshop);
      }

      await dispatchTicketEmail(registration, studentDoc, workshop.title);
      sendSuccess(
        res,
        {
          emailStatus: registration.emailStatus,
          emailAttempts: registration.emailAttempts,
          emailLastError: registration.emailLastError,
        },
        'Ticket email resend processed',
        200
      );
    } catch (err) {
      next(err);
    }
  }
);

// ADMIN/COORDINATOR: list registrations (roster)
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
        if (!workshop) {
          throw new AppError('Workshop not found', 404, 'WORKSHOP_NOT_FOUND');
        }
        assertCanManageWorkshop(req.user!, workshop);
        filter.workshopId = workshop._id;
      } else if (req.user!.role === 'Coordinator') {
        const assigned = await WorkshopModel.find({ coordinatorIds: req.user!._id }).select('_id');
        filter.workshopId = { $in: assigned.map((w) => w._id) };
      }

      if (typeof req.query.status === 'string') {
        filter.status = req.query.status;
      }

      const registrations = await RegistrationModel.find(filter)
        .populate('studentId', 'name email phone institution department')
        .populate('workshopId', 'title slug status')
        .sort({ createdAt: -1 });
      sendSuccess(res, { registrations }, 'Registrations retrieved', 200);
    } catch (err) {
      next(err);
    }
  }
);

// ADMIN/COORDINATOR: CSV export of workshop roster
router.get(
  '/export',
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
        if (!workshop) {
          throw new AppError('Workshop not found', 404, 'WORKSHOP_NOT_FOUND');
        }
        assertCanManageWorkshop(req.user!, workshop);
        filter.workshopId = workshop._id;
      } else if (req.user!.role === 'Coordinator') {
        const assigned = await WorkshopModel.find({ coordinatorIds: req.user!._id }).select('_id');
        filter.workshopId = { $in: assigned.map((w) => w._id) };
      }

      const registrations = await RegistrationModel.find(filter)
        .populate('studentId', 'name email institution department')
        .populate('workshopId', 'title')
        .sort({ createdAt: -1 });

      const headers = [
        'RegistrationRef',
        'Workshop',
        'StudentName',
        'StudentEmail',
        'Institution',
        'Status',
        'EmailStatus',
        'RegisteredAt',
      ];
      const rows = registrations.map((r) => {
        const student = r.studentId as unknown as {
          name?: string;
          email?: string;
          institution?: string;
        };
        const workshop = r.workshopId as unknown as { title?: string };
        return {
          RegistrationRef: r.registrationRef,
          Workshop: workshop?.title ?? '',
          StudentName: student?.name ?? '',
          StudentEmail: student?.email ?? '',
          Institution: student?.institution ?? '',
          Status: r.status,
          EmailStatus: r.emailStatus,
          RegisteredAt: r.createdAt.toISOString(),
        };
      });

      const csv = toCsv(headers, rows);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="registrations.csv"');
      res.status(200).send(csv);
    } catch (err) {
      next(err);
    }
  }
);

export const registrationsRouter = router;
