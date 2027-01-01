import { Router, Request, Response, NextFunction } from 'express';
import { Types } from 'mongoose';
import { z } from 'zod';
import { AppError } from '../../common/errors/AppError';
import { requireAuth, requireCsrf, requireRoles } from '../../common/middleware/auth.middleware';
import { validate } from '../../common/middleware/validate';
import { logAudit } from '../../common/utils/audit';
import { sendSuccess } from '../../common/utils/response';
import { RegistrationModel } from '../registrations/registration.model';
import { SessionModel } from '../sessions/session.model';
import { assertCanManageWorkshop, isStaffAssignedToSession } from '../workshops/workshop.helpers';
import { WorkshopModel } from '../workshops/workshop.model';
import { syncPendingCertificatesForWorkshop } from '../certificates/certificate.helpers';
import { ATTENDANCE_STATUSES, AttendanceModel } from './attendance.model';

const router = Router();

export async function calculateEligibility(
  workshopId: string | Types.ObjectId,
  studentId: string | Types.ObjectId
): Promise<{
  totalSessions: number;
  presentSessions: number;
  excusedSessions: number;
  absentSessions: number;
  attendancePercentage: number;
  requiredPercentage: number;
  isEligible: boolean;
}> {
  const workshop = await WorkshopModel.findById(workshopId);
  if (!workshop) {
    throw new AppError('Workshop not found', 404, 'WORKSHOP_NOT_FOUND');
  }

  const nonCancelledSessions = await SessionModel.find({
    workshopId: workshop._id,
    status: { $ne: 'Cancelled' },
  }).select('_id');
  const sessionIds = nonCancelledSessions.map((s) => s._id);
  const totalSessions = sessionIds.length;

  const records = await AttendanceModel.find({
    workshopId: workshop._id,
    studentId,
    sessionId: { $in: sessionIds },
  });

  // Rule: Excused is NOT counted as Present.
  const presentSessions = records.filter((r) => r.status === 'Present').length;
  const excusedSessions = records.filter((r) => r.status === 'Excused').length;
  const absentSessions = records.filter((r) => r.status === 'Absent').length;
  const attendancePercentage =
    totalSessions > 0 ? Number(((presentSessions / totalSessions) * 100).toFixed(2)) : 0;

  return {
    totalSessions,
    presentSessions,
    excusedSessions,
    absentSessions,
    attendancePercentage,
    requiredPercentage: workshop.eligibilityPercentage,
    isEligible: totalSessions > 0 && attendancePercentage >= workshop.eligibilityPercentage,
  };
}

const qrCheckInSchema = z.object({
  body: z.object({
    sessionId: z.string().refine((v) => Types.ObjectId.isValid(v), 'Invalid session ID'),
    workshopId: z
      .string()
      .refine((v) => Types.ObjectId.isValid(v), 'Invalid workshop ID')
      .optional(),
    ticketToken: z.string().trim().min(5, 'Ticket token or registration reference is required'),
  }),
});

const manualMarkSchema = z.object({
  body: z.object({
    sessionId: z.string().refine((v) => Types.ObjectId.isValid(v), 'Invalid session ID'),
    registrationId: z.string().refine((v) => Types.ObjectId.isValid(v), 'Invalid registration ID'),
    status: z.enum(ATTENDANCE_STATUSES),
  }),
});

const correctAttendanceSchema = z.object({
  body: z.object({
    status: z.enum(ATTENDANCE_STATUSES),
    reason: z.string().trim().min(3, 'Correction reason is required').max(500),
  }),
});

// STAFF/ADMIN: QR ticket check-in
router.post(
  '/check-in',
  requireAuth,
  requireCsrf,
  requireRoles('Administrator', 'Coordinator', 'Trainer'),
  validate(qrCheckInSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const session = await SessionModel.findById(req.body.sessionId);
      if (!session || session.status === 'Cancelled') {
        throw new AppError('Session not found or cancelled', 404, 'SESSION_NOT_FOUND');
      }
      if (session.status === 'Finalized') {
        throw new AppError('Attendance for this session is already finalized', 400, 'SESSION_FINALIZED');
      }

      const workshop = await WorkshopModel.findById(session.workshopId);
      if (!workshop) {
        throw new AppError('Workshop not found', 404, 'WORKSHOP_NOT_FOUND');
      }
      if (req.body.workshopId && workshop._id.toString() !== req.body.workshopId) {
        throw new AppError(
          'Selected session does not belong to the specified workshop',
          400,
          'SESSION_WORKSHOP_MISMATCH'
        );
      }
      if (!isStaffAssignedToSession(req.user!, workshop, session)) {
        throw new AppError('You are not assigned to this workshop/session', 403, 'WORKSHOP_ACCESS_DENIED');
      }

      const now = new Date();
      if (now < session.checkInOpenAt || now > session.checkInCloseAt) {
        throw new AppError('Check-in window is not open for this session', 400, 'CHECKIN_WINDOW_CLOSED');
      }

      const tokenOrRef = req.body.ticketToken.trim();
      const registration = await RegistrationModel.findOne({
        workshopId: workshop._id,
        $or: [
          { ticketToken: tokenOrRef },
          { registrationRef: tokenOrRef.toUpperCase() },
        ],
      });
      if (!registration) {
        throw new AppError(
          'Invalid ticket token or registration reference for this workshop',
          404,
          'INVALID_TICKET'
        );
      }
      if (registration.status !== 'Confirmed') {
        throw new AppError('Cancelled registration ticket cannot be checked in', 400, 'TICKET_CANCELLED');
      }

      const existing = await AttendanceModel.findOne({
        sessionId: session._id,
        registrationId: registration._id,
      });
      if (existing) {
        sendSuccess(
          res,
          { attendance: existing, duplicate: true },
          'Student already marked for this session',
          200
        );
        return;
      }

      const attendance = await AttendanceModel.create({
        workshopId: workshop._id,
        sessionId: session._id,
        registrationId: registration._id,
        studentId: registration.studentId,
        status: 'Present',
        method: 'qr',
        markedBy: req.user!._id,
        markedAt: now,
      });

      await logAudit({
        actorId: req.user!._id,
        actorRole: req.user!.role,
        action: 'ATTENDANCE_QR_CHECKIN',
        entityType: 'Attendance',
        entityId: attendance._id,
        metadata: { sessionId: String(session._id), registrationId: String(registration._id) },
        ipAddress: req.ip,
      });

      sendSuccess(res, { attendance, duplicate: false }, 'Attendance marked via QR', 201);
    } catch (err) {
      next(err);
    }
  }
);

// STAFF/ADMIN: manual attendance marking
router.post(
  '/manual',
  requireAuth,
  requireCsrf,
  requireRoles('Administrator', 'Coordinator', 'Trainer'),
  validate(manualMarkSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const session = await SessionModel.findById(req.body.sessionId);
      if (!session || session.status === 'Cancelled') {
        throw new AppError('Session not found or cancelled', 404, 'SESSION_NOT_FOUND');
      }
      if (session.status === 'Finalized') {
        throw new AppError('Attendance for this session is already finalized', 400, 'SESSION_FINALIZED');
      }
      const workshop = await WorkshopModel.findById(session.workshopId);
      if (!workshop) {
        throw new AppError('Workshop not found', 404, 'WORKSHOP_NOT_FOUND');
      }
      if (!isStaffAssignedToSession(req.user!, workshop, session)) {
        throw new AppError('You are not assigned to this workshop/session', 403, 'WORKSHOP_ACCESS_DENIED');
      }

      const registration = await RegistrationModel.findOne({
        _id: req.body.registrationId,
        workshopId: workshop._id,
      });
      if (!registration || registration.status !== 'Confirmed') {
        throw new AppError('Confirmed registration not found for this workshop', 404, 'REGISTRATION_NOT_FOUND');
      }

      const existing = await AttendanceModel.findOne({
        sessionId: session._id,
        registrationId: registration._id,
      });
      if (existing) {
        throw new AppError(
          'Attendance already marked. Use the correction endpoint with a reason.',
          409,
          'DUPLICATE_ATTENDANCE'
        );
      }

      const attendance = await AttendanceModel.create({
        workshopId: workshop._id,
        sessionId: session._id,
        registrationId: registration._id,
        studentId: registration.studentId,
        status: req.body.status,
        method: 'manual',
        markedBy: req.user!._id,
        markedAt: new Date(),
      });

      await logAudit({
        actorId: req.user!._id,
        actorRole: req.user!.role,
        action: 'ATTENDANCE_MANUAL_MARKED',
        entityType: 'Attendance',
        entityId: attendance._id,
        metadata: { status: attendance.status, sessionId: String(session._id) },
        ipAddress: req.ip,
      });

      sendSuccess(res, { attendance }, 'Attendance marked successfully', 201);
    } catch (err) {
      next(err);
    }
  }
);

// ADMIN/COORDINATOR: correct attendance (reason mandatory; audited)
router.patch(
  '/:id/correct',
  requireAuth,
  requireCsrf,
  requireRoles('Administrator', 'Coordinator'),
  validate(correctAttendanceSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!Types.ObjectId.isValid(req.params.id)) {
        throw new AppError('Invalid attendance ID', 400, 'INVALID_ID');
      }
      const attendance = await AttendanceModel.findById(req.params.id);
      if (!attendance) {
        throw new AppError('Attendance record not found', 404, 'ATTENDANCE_NOT_FOUND');
      }
      const workshop = await WorkshopModel.findById(attendance.workshopId);
      if (!workshop) {
        throw new AppError('Workshop not found', 404, 'WORKSHOP_NOT_FOUND');
      }
      assertCanManageWorkshop(req.user!, workshop);

      const previousStatus = attendance.status;
      attendance.status = req.body.status;
      attendance.correctedReason = req.body.reason;
      attendance.correctedBy = req.user!._id;
      attendance.correctedAt = new Date();
      await attendance.save();

      await logAudit({
        actorId: req.user!._id,
        actorRole: req.user!.role,
        action: 'ATTENDANCE_CORRECTED',
        entityType: 'Attendance',
        entityId: attendance._id,
        reason: req.body.reason,
        metadata: { previousStatus, newStatus: attendance.status },
        ipAddress: req.ip,
      });

      sendSuccess(res, { attendance }, 'Attendance corrected successfully', 200);
    } catch (err) {
      next(err);
    }
  }
);

// ADMIN/COORDINATOR: finalize session attendance (marks all unmarked confirmed students as Absent)
router.post(
  '/sessions/:sessionId/finalize',
  requireAuth,
  requireCsrf,
  requireRoles('Administrator', 'Coordinator'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!Types.ObjectId.isValid(req.params.sessionId)) {
        throw new AppError('Invalid session ID', 400, 'INVALID_ID');
      }
      const session = await SessionModel.findById(req.params.sessionId);
      if (!session || session.status === 'Cancelled') {
        throw new AppError('Session not found or cancelled', 404, 'SESSION_NOT_FOUND');
      }
      if (session.status === 'Finalized') {
        throw new AppError('Session is already finalized', 400, 'ALREADY_FINALIZED');
      }

      const workshop = await WorkshopModel.findById(session.workshopId);
      if (!workshop) {
        throw new AppError('Workshop not found', 404, 'WORKSHOP_NOT_FOUND');
      }
      assertCanManageWorkshop(req.user!, workshop);

      const confirmedRegs = await RegistrationModel.find({
        workshopId: workshop._id,
        status: 'Confirmed',
      });
      const existingAttendance = await AttendanceModel.find({ sessionId: session._id }).select(
        'registrationId'
      );
      const markedSet = new Set(existingAttendance.map((a) => a.registrationId.toString()));

      const unmarkedDocs = confirmedRegs
        .filter((reg) => !markedSet.has(reg._id.toString()))
        .map((reg) => ({
          workshopId: workshop._id,
          sessionId: session._id,
          registrationId: reg._id,
          studentId: reg.studentId,
          status: 'Absent' as const,
          method: 'finalization' as const,
          markedBy: req.user!._id,
          markedAt: new Date(),
        }));

      if (unmarkedDocs.length > 0) {
        await AttendanceModel.insertMany(unmarkedDocs);
      }

      session.status = 'Finalized';
      session.finalizedAt = new Date();
      session.finalizedBy = req.user!._id;
      await session.save();

      await logAudit({
        actorId: req.user!._id,
        actorRole: req.user!.role,
        action: 'SESSION_ATTENDANCE_FINALIZED',
        entityType: 'Session',
        entityId: session._id,
        metadata: { autoMarkedAbsentCount: unmarkedDocs.length },
        ipAddress: req.ip,
      });

      // If this completes the last unfinalized session of a Completed workshop,
      // idempotently create PendingApproval certificate records for eligible students.
      const pendingSync = await syncPendingCertificatesForWorkshop(workshop._id, {
        actorId: req.user!._id,
        actorRole: req.user!.role,
        ipAddress: req.ip,
      });

      sendSuccess(
        res,
        {
          session,
          autoMarkedAbsentCount: unmarkedDocs.length,
          pendingCertificatesCreated: pendingSync.createdCount,
        },
        'Session attendance finalized',
        200
      );
    } catch (err) {
      next(err);
    }
  }
);

// STAFF/ADMIN: session roster with attendance status
router.get(
  '/sessions/:sessionId/roster',
  requireAuth,
  requireRoles('Administrator', 'Coordinator', 'Trainer'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!Types.ObjectId.isValid(req.params.sessionId)) {
        throw new AppError('Invalid session ID', 400, 'INVALID_ID');
      }
      const session = await SessionModel.findById(req.params.sessionId);
      if (!session) {
        throw new AppError('Session not found', 404, 'SESSION_NOT_FOUND');
      }
      const workshop = await WorkshopModel.findById(session.workshopId);
      if (!workshop) {
        throw new AppError('Workshop not found', 404, 'WORKSHOP_NOT_FOUND');
      }
      if (!isStaffAssignedToSession(req.user!, workshop, session)) {
        throw new AppError('You are not assigned to this workshop/session', 403, 'WORKSHOP_ACCESS_DENIED');
      }

      const [registrations, records] = await Promise.all([
        RegistrationModel.find({ workshopId: workshop._id, status: 'Confirmed' }).populate(
          'studentId',
          'name email institution department'
        ),
        AttendanceModel.find({ sessionId: session._id }),
      ]);
      const byReg = new Map(records.map((r) => [r.registrationId.toString(), r]));

      const roster = registrations.map((reg) => {
        const rec = byReg.get(reg._id.toString());
        return {
          registrationId: reg._id.toString(),
          registrationRef: reg.registrationRef,
          student: reg.studentId,
          status: rec ? rec.status : 'Not marked',
          attendanceId: rec ? rec._id.toString() : null,
          method: rec ? rec.method : null,
          markedAt: rec ? rec.markedAt : null,
        };
      });

      const summary = {
        totalConfirmed: roster.length,
        presentCount: roster.filter((r) => r.status === 'Present').length,
        absentCount: roster.filter((r) => r.status === 'Absent').length,
        excusedCount: roster.filter((r) => r.status === 'Excused').length,
        pendingCount: roster.filter((r) => r.status === 'Not marked').length,
      };

      sendSuccess(res, { session, roster, summary }, 'Session attendance roster retrieved', 200);
    } catch (err) {
      next(err);
    }
  }
);

// STUDENT: view own attendance & eligibility for a workshop
router.get(
  '/my/:workshopId',
  requireAuth,
  requireRoles('Student'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!Types.ObjectId.isValid(req.params.workshopId)) {
        throw new AppError('Invalid workshop ID', 400, 'INVALID_ID');
      }
      const eligibility = await calculateEligibility(req.params.workshopId, req.user!._id);
      const records = await AttendanceModel.find({
        workshopId: req.params.workshopId,
        studentId: req.user!._id,
      }).populate('sessionId', 'title startTime endTime status');
      sendSuccess(res, { eligibility, records }, 'Attendance and eligibility retrieved', 200);
    } catch (err) {
      next(err);
    }
  }
);

// ADMIN/COORDINATOR: check eligibility for a workshop
router.get(
  '/workshops/:workshopId/eligibility',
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

      const results = await Promise.all(
        registrations.map(async (reg) => {
          const student = reg.studentId as unknown as { _id: Types.ObjectId; name: string; email: string };
          const eligibility = await calculateEligibility(workshop._id, student._id);
          return {
            registrationId: reg._id.toString(),
            registrationRef: reg.registrationRef,
            student: { id: student._id.toString(), name: student.name, email: student.email },
            ...eligibility,
          };
        })
      );

      sendSuccess(res, { workshopId: workshop._id.toString(), students: results }, 'Eligibility calculated', 200);
    } catch (err) {
      next(err);
    }
  }
);

export const attendanceRouter = router;
