import { Router, Request, Response, NextFunction } from 'express';
import { Types } from 'mongoose';
import { z } from 'zod';
import { AppError } from '../../common/errors/AppError';
import { requireAuth, requireCsrf, requireRoles } from '../../common/middleware/auth.middleware';
import { validate } from '../../common/middleware/validate';
import { logAudit } from '../../common/utils/audit';
import { sendSuccess } from '../../common/utils/response';
import { assertCanManageWorkshop, isStaffAssignedToWorkshop } from '../workshops/workshop.helpers';
import { WorkshopModel } from '../workshops/workshop.model';
import { UserModel } from '../users/user.model';
import { SESSION_STATUSES, SessionModel } from './session.model';

const router = Router();

const createSessionSchema = z.object({
  body: z.object({
    workshopId: z.string().refine((v) => Types.ObjectId.isValid(v), 'Invalid workshop ID'),
    title: z.string().trim().min(2).max(160),
    description: z.string().trim().max(2000).optional().default(''),
    trainerId: z
      .string()
      .refine((v) => Types.ObjectId.isValid(v), 'Invalid trainer ID')
      .nullable()
      .optional(),
    startTime: z.string().datetime(),
    endTime: z.string().datetime(),
    checkInOpenAt: z.string().datetime().optional(),
    checkInCloseAt: z.string().datetime().optional(),
  }),
});

const updateSessionSchema = z.object({
  body: z.object({
    title: z.string().trim().min(2).max(160).optional(),
    description: z.string().trim().max(2000).optional(),
    trainerId: z
      .string()
      .refine((v) => Types.ObjectId.isValid(v))
      .nullable()
      .optional(),
    startTime: z.string().datetime().optional(),
    endTime: z.string().datetime().optional(),
    checkInOpenAt: z.string().datetime().optional(),
    checkInCloseAt: z.string().datetime().optional(),
    status: z.enum(SESSION_STATUSES).optional(),
  }),
});

router.get(
  '/',
  requireAuth,
  requireRoles('Administrator', 'Coordinator', 'Trainer'),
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
        if (!isStaffAssignedToWorkshop(req.user!, workshop)) {
          throw new AppError('You are not assigned to this workshop', 403, 'WORKSHOP_ACCESS_DENIED');
        }
        filter.workshopId = workshop._id;
      } else if (req.user!.role === 'Trainer') {
        const assignedWorkshops = await WorkshopModel.find({
          trainerIds: req.user!._id,
        }).select('_id');
        filter.$or = [
          { trainerId: req.user!._id },
          { trainerId: null, workshopId: { $in: assignedWorkshops.map((w) => w._id) } },
        ];
      } else if (req.user!.role === 'Coordinator') {
        const assignedWorkshops = await WorkshopModel.find({
          coordinatorIds: req.user!._id,
        }).select('_id');
        filter.workshopId = { $in: assignedWorkshops.map((w) => w._id) };
      }

      const sessions = await SessionModel.find(filter).sort({ startTime: 1 });
      sendSuccess(res, { sessions }, 'Sessions retrieved', 200);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/',
  requireAuth,
  requireCsrf,
  requireRoles('Administrator', 'Coordinator'),
  validate(createSessionSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const workshop = await WorkshopModel.findById(req.body.workshopId);
      if (!workshop) {
        throw new AppError('Workshop not found', 404, 'WORKSHOP_NOT_FOUND');
      }
      assertCanManageWorkshop(req.user!, workshop);

      const startTime = new Date(req.body.startTime);
      const endTime = new Date(req.body.endTime);
      if (endTime <= startTime) {
        throw new AppError('endTime must be after startTime', 400, 'INVALID_DATES');
      }
      const checkInOpenAt = req.body.checkInOpenAt
        ? new Date(req.body.checkInOpenAt)
        : new Date(startTime.getTime() - 30 * 60_000);
      const checkInCloseAt = req.body.checkInCloseAt
        ? new Date(req.body.checkInCloseAt)
        : new Date(endTime.getTime() + 15 * 60_000);
      if (checkInCloseAt <= checkInOpenAt) {
        throw new AppError('checkInCloseAt must be after checkInOpenAt', 400, 'INVALID_CHECKIN_WINDOW');
      }

      if (req.body.trainerId) {
        const trainerUser = await UserModel.findOne({
          _id: req.body.trainerId,
          role: 'Trainer',
          status: 'active',
        }).select('_id');
        if (!trainerUser) {
          throw new AppError('Invalid or inactive trainerId', 400, 'INVALID_TRAINER');
        }
      }

      const session = await SessionModel.create({
        workshopId: workshop._id,
        title: req.body.title,
        description: req.body.description ?? '',
        trainerId: req.body.trainerId ?? null,
        startTime,
        endTime,
        checkInOpenAt,
        checkInCloseAt,
        status: 'Scheduled',
      });

      await logAudit({
        actorId: req.user!._id,
        actorRole: req.user!.role,
        action: 'SESSION_CREATED',
        entityType: 'Session',
        entityId: session._id,
        metadata: { workshopId: String(workshop._id), title: session.title },
        ipAddress: req.ip,
      });

      sendSuccess(res, { session }, 'Session created successfully', 201);
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/:id',
  requireAuth,
  requireCsrf,
  requireRoles('Administrator', 'Coordinator'),
  validate(updateSessionSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!Types.ObjectId.isValid(req.params.id)) {
        throw new AppError('Invalid session ID', 400, 'INVALID_ID');
      }
      const session = await SessionModel.findById(req.params.id);
      if (!session) {
        throw new AppError('Session not found', 404, 'SESSION_NOT_FOUND');
      }
      const workshop = await WorkshopModel.findById(session.workshopId);
      if (!workshop) {
        throw new AppError('Workshop not found', 404, 'WORKSHOP_NOT_FOUND');
      }
      assertCanManageWorkshop(req.user!, workshop);

      if (session.status === 'Finalized') {
        throw new AppError('Finalized sessions cannot be modified', 400, 'SESSION_FINALIZED');
      }

      if (req.body.title !== undefined) session.title = req.body.title;
      if (req.body.description !== undefined) session.description = req.body.description;
      if (req.body.trainerId !== undefined) {
        if (req.body.trainerId) {
          const trainerUser = await UserModel.findOne({
            _id: req.body.trainerId,
            role: 'Trainer',
            status: 'active',
          }).select('_id');
          if (!trainerUser) {
            throw new AppError('Invalid or inactive trainerId', 400, 'INVALID_TRAINER');
          }
          session.trainerId = new Types.ObjectId(req.body.trainerId);
        } else {
          session.trainerId = null;
        }
      }
      if (req.body.startTime !== undefined) session.startTime = new Date(req.body.startTime);
      if (req.body.endTime !== undefined) session.endTime = new Date(req.body.endTime);
      if (req.body.checkInOpenAt !== undefined) session.checkInOpenAt = new Date(req.body.checkInOpenAt);
      if (req.body.checkInCloseAt !== undefined) session.checkInCloseAt = new Date(req.body.checkInCloseAt);
      if (req.body.status !== undefined && req.body.status !== 'Finalized') {
        session.status = req.body.status;
      }

      if (session.endTime <= session.startTime) {
        throw new AppError('endTime must be after startTime', 400, 'INVALID_DATES');
      }
      await session.save();

      await logAudit({
        actorId: req.user!._id,
        actorRole: req.user!.role,
        action: 'SESSION_UPDATED',
        entityType: 'Session',
        entityId: session._id,
        metadata: { updatedFields: Object.keys(req.body) },
        ipAddress: req.ip,
      });

      sendSuccess(res, { session }, 'Session updated successfully', 200);
    } catch (err) {
      next(err);
    }
  }
);

export const sessionsRouter = router;
