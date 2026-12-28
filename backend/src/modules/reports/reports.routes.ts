import { Router, Request, Response, NextFunction } from 'express';
import { Types } from 'mongoose';
import { AppError } from '../../common/errors/AppError';
import { requireAuth, requireRoles } from '../../common/middleware/auth.middleware';
import { toCsv } from '../../common/utils/csv';
import { sendSuccess } from '../../common/utils/response';
import { AttendanceModel } from '../attendance/attendance.model';
import { CertificateModel } from '../certificates/certificate.model';
import { RegistrationModel } from '../registrations/registration.model';
import { TicketModel } from '../support/ticket.model';
import { UserModel } from '../users/user.model';
import { assertCanManageWorkshop } from '../workshops/workshop.helpers';
import { WorkshopModel } from '../workshops/workshop.model';

const router = Router();

async function getScopedWorkshopIds(req: Request): Promise<Types.ObjectId[] | null> {
  const filter: Record<string, unknown> = {};
  if (req.user!.role === 'Coordinator') {
    filter.coordinatorIds = req.user!._id;
  }
  if (typeof req.query.workshopId === 'string') {
    if (!Types.ObjectId.isValid(req.query.workshopId)) {
      throw new AppError('Invalid workshop ID', 400, 'INVALID_ID');
    }
    const workshop = await WorkshopModel.findById(req.query.workshopId);
    if (!workshop) {
      throw new AppError('Workshop not found', 404, 'WORKSHOP_NOT_FOUND');
    }
    assertCanManageWorkshop(req.user!, workshop);
    filter._id = workshop._id;
  }
  if (typeof req.query.categoryId === 'string') {
    if (!Types.ObjectId.isValid(req.query.categoryId)) {
      throw new AppError('Invalid category ID', 400, 'INVALID_ID');
    }
    filter.categoryId = new Types.ObjectId(req.query.categoryId);
  }
  if (Object.keys(filter).length === 0) {
    return null;
  }
  const workshops = await WorkshopModel.find(filter).select('_id');
  return workshops.map((w) => w._id);
}

function buildDateFilter(req: Request): Record<string, Date> | null {
  const range: Record<string, Date> = {};
  if (typeof req.query.from === 'string' && !Number.isNaN(Date.parse(req.query.from))) {
    range.$gte = new Date(req.query.from);
  }
  if (typeof req.query.to === 'string' && !Number.isNaN(Date.parse(req.query.to))) {
    range.$lte = new Date(req.query.to);
  }
  return Object.keys(range).length > 0 ? range : null;
}

// Dashboard summary derived from actual MongoDB records
router.get(
  '/dashboard',
  requireAuth,
  requireRoles('Administrator', 'Coordinator'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const workshopFilter: Record<string, unknown> =
        req.user!.role === 'Coordinator' ? { coordinatorIds: req.user!._id } : {};
      const scopedWorkshops = await WorkshopModel.find(workshopFilter).select('_id status');
      const workshopIds = scopedWorkshops.map((w) => w._id);
      const regFilter = req.user!.role === 'Coordinator' ? { workshopId: { $in: workshopIds } } : {};

      const [
        totalStudents,
        confirmedRegistrations,
        cancelledRegistrations,
        presentCount,
        issuedCertificates,
        revokedCertificates,
        openTickets,
      ] = await Promise.all([
        UserModel.countDocuments({ role: 'Student', status: 'active' }),
        RegistrationModel.countDocuments({ ...regFilter, status: 'Confirmed' }),
        RegistrationModel.countDocuments({ ...regFilter, status: 'Cancelled' }),
        AttendanceModel.countDocuments({ ...regFilter, status: 'Present' }),
        CertificateModel.countDocuments({ ...regFilter, status: 'Issued' }),
        CertificateModel.countDocuments({ ...regFilter, status: 'Revoked' }),
        TicketModel.countDocuments({ status: { $in: ['Open', 'InProgress', 'Reopened'] } }),
      ]);

      const workshopsByStatus = scopedWorkshops.reduce<Record<string, number>>((acc, w) => {
        acc[w.status] = (acc[w.status] ?? 0) + 1;
        return acc;
      }, {});

      sendSuccess(
        res,
        {
          totalWorkshops: scopedWorkshops.length,
          workshopsByStatus,
          totalStudents,
          confirmedRegistrations,
          cancelledRegistrations,
          presentAttendanceRecords: presentCount,
          issuedCertificates,
          revokedCertificates,
          openTickets,
        },
        'Dashboard summary retrieved',
        200
      );
    } catch (err) {
      next(err);
    }
  }
);

// Registration report (JSON or CSV)
router.get(
  '/registrations',
  requireAuth,
  requireRoles('Administrator', 'Coordinator'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const workshopIds = await getScopedWorkshopIds(req);
      const filter: Record<string, unknown> = {};
      if (workshopIds !== null) filter.workshopId = { $in: workshopIds };
      const dateRange = buildDateFilter(req);
      if (dateRange) filter.createdAt = dateRange;

      const records = await RegistrationModel.find(filter)
        .populate('studentId', 'name email institution')
        .populate('workshopId', 'title categoryId status')
        .sort({ createdAt: -1 });

      if (req.query.format === 'csv') {
        const csv = toCsv(
          ['RegistrationRef', 'Workshop', 'StudentName', 'StudentEmail', 'Status', 'EmailStatus', 'CreatedAt'],
          records.map((r) => {
            const s = r.studentId as unknown as { name?: string; email?: string };
            const w = r.workshopId as unknown as { title?: string };
            return {
              RegistrationRef: r.registrationRef,
              Workshop: w?.title ?? '',
              StudentName: s?.name ?? '',
              StudentEmail: s?.email ?? '',
              Status: r.status,
              EmailStatus: r.emailStatus,
              CreatedAt: r.createdAt.toISOString(),
            };
          })
        );
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="registrations-report.csv"');
        res.status(200).send(csv);
        return;
      }

      sendSuccess(res, { total: records.length, registrations: records }, 'Registration report generated', 200);
    } catch (err) {
      next(err);
    }
  }
);

// Attendance report (JSON or CSV)
router.get(
  '/attendance',
  requireAuth,
  requireRoles('Administrator', 'Coordinator'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const workshopIds = await getScopedWorkshopIds(req);
      const filter: Record<string, unknown> = {};
      if (workshopIds !== null) filter.workshopId = { $in: workshopIds };
      const dateRange = buildDateFilter(req);
      if (dateRange) filter.markedAt = dateRange;

      const records = await AttendanceModel.find(filter)
        .populate('studentId', 'name email')
        .populate('workshopId', 'title')
        .populate('sessionId', 'title startTime')
        .sort({ markedAt: -1 });

      if (req.query.format === 'csv') {
        const csv = toCsv(
          ['Workshop', 'Session', 'StudentName', 'StudentEmail', 'Status', 'Method', 'MarkedAt'],
          records.map((r) => {
            const s = r.studentId as unknown as { name?: string; email?: string };
            const w = r.workshopId as unknown as { title?: string };
            const sess = r.sessionId as unknown as { title?: string };
            return {
              Workshop: w?.title ?? '',
              Session: sess?.title ?? '',
              StudentName: s?.name ?? '',
              StudentEmail: s?.email ?? '',
              Status: r.status,
              Method: r.method,
              MarkedAt: r.markedAt.toISOString(),
            };
          })
        );
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="attendance-report.csv"');
        res.status(200).send(csv);
        return;
      }

      sendSuccess(res, { total: records.length, attendance: records }, 'Attendance report generated', 200);
    } catch (err) {
      next(err);
    }
  }
);

// Certificate report (JSON or CSV)
router.get(
  '/certificates',
  requireAuth,
  requireRoles('Administrator', 'Coordinator'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const workshopIds = await getScopedWorkshopIds(req);
      const filter: Record<string, unknown> = {};
      if (workshopIds !== null) filter.workshopId = { $in: workshopIds };
      const dateRange = buildDateFilter(req);
      if (dateRange) filter.createdAt = dateRange;

      const records = await CertificateModel.find(filter).sort({ createdAt: -1 });

      if (req.query.format === 'csv') {
        const csv = toCsv(
          ['CertificateId', 'Workshop', 'ParticipantName', 'AttendancePercentage', 'Status', 'IssuedAt', 'RevokeReason'],
          records.map((c) => ({
            CertificateId: c.certificateId,
            Workshop: c.workshopTitleSnapshot,
            ParticipantName: c.studentNameSnapshot,
            AttendancePercentage: c.attendancePercentageSnapshot,
            Status: c.status,
            IssuedAt: c.issuedAt ? c.issuedAt.toISOString() : '',
            RevokeReason: c.revokeReason,
          }))
        );
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="certificates-report.csv"');
        res.status(200).send(csv);
        return;
      }

      sendSuccess(res, { total: records.length, certificates: records }, 'Certificate report generated', 200);
    } catch (err) {
      next(err);
    }
  }
);

export const reportsRouter = router;
