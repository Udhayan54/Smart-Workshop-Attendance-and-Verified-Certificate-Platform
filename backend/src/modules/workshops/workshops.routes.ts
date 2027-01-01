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
import { resolveSafeFilePath, workshopImageUpload } from '../../common/utils/storage';
import { CategoryModel } from '../categories/category.model';
import { syncPendingCertificatesForWorkshop } from '../certificates/certificate.helpers';
import { SessionModel } from '../sessions/session.model';
import { UserModel } from '../users/user.model';
import { assertCanManageWorkshop, isStaffAssignedToWorkshop } from './workshop.helpers';
import { WORKSHOP_MODES, WorkshopModel } from './workshop.model';

const router = Router();

const createWorkshopSchema = z.object({
  body: z.object({
    categoryId: z.string().refine((v) => Types.ObjectId.isValid(v), 'Invalid category ID'),
    title: z.string().trim().min(3).max(160),
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must be URL-friendly'),
    description: z.string().trim().min(10).max(5000),
    agenda: z.array(z.string().trim().max(300)).optional().default([]),
    outcomes: z.array(z.string().trim().max(300)).optional().default([]),
    prerequisites: z.array(z.string().trim().max(300)).optional().default([]),
    trainerIds: z.array(z.string().refine((v) => Types.ObjectId.isValid(v))).optional().default([]),
    coordinatorIds: z.array(z.string().refine((v) => Types.ObjectId.isValid(v))).optional().default([]),
    mode: z.enum(WORKSHOP_MODES).default('offline'),
    venue: z.string().trim().max(300).optional().default(''),
    onlineMeetingLink: z.string().trim().max(500).optional().default(''),
    timezone: z.string().trim().optional().default('Asia/Kolkata'),
    capacity: z.coerce.number().int().min(1).max(10000),
    registrationFee: z.coerce.number().min(0).max(1000000).optional().default(0),
    registrationOpenAt: z.string().datetime().nullable().optional(),
    registrationCloseAt: z.string().datetime().nullable().optional(),
    cancellationCutoffAt: z.string().datetime().nullable().optional(),
    eligibilityPercentage: z.coerce.number().min(1).max(100).optional().default(75),
  }),
});

const updateWorkshopSchema = z.object({
  body: createWorkshopSchema.shape.body
    .omit({ trainerIds: true, coordinatorIds: true })
    .partial(),
});

const assignStaffSchema = z.object({
  body: z.object({
    trainerIds: z.array(z.string().refine((v) => Types.ObjectId.isValid(v))).optional(),
    coordinatorIds: z.array(z.string().refine((v) => Types.ObjectId.isValid(v))).optional(),
  }),
});

// PUBLIC: list only Published workshops (never Draft/Cancelled/Archived; no meeting link)
router.get('/public', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const filter: Record<string, unknown> = { status: 'Published' };
    if (typeof req.query.categoryId === 'string' && Types.ObjectId.isValid(req.query.categoryId)) {
      filter.categoryId = req.query.categoryId;
    }
    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      const escaped = req.query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.title = { $regex: escaped, $options: 'i' };
    }
    const page = Math.max(1, Number(req.query.page ?? 1));
    const limit = Math.min(50, Math.max(1, Number(req.query.limit ?? 20)));

    const [workshops, total] = await Promise.all([
      WorkshopModel.find(filter)
        .populate('categoryId', 'name slug')
        .sort({ registrationOpenAt: 1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      WorkshopModel.countDocuments(filter),
    ]);

    sendSuccess(
      res,
      { workshops },
      'Published workshops retrieved',
      200,
      { page, limit, total }
    );
  } catch (err) {
    next(err);
  }
});

// PUBLIC: single Published workshop detail with non-cancelled sessions (no onlineMeetingLink)
router.get('/public/:idOrSlug', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const key = req.params.idOrSlug;
    const query = Types.ObjectId.isValid(key)
      ? { _id: key, status: 'Published' }
      : { slug: key.toLowerCase(), status: 'Published' };
    const workshop = await WorkshopModel.findOne(query)
      .populate('categoryId', 'name slug')
      .populate('trainerIds', 'name institution department');
    if (!workshop) {
      throw new AppError('Published workshop not found', 404, 'WORKSHOP_NOT_FOUND');
    }
    const sessions = await SessionModel.find({
      workshopId: workshop._id,
      status: { $ne: 'Cancelled' },
    }).sort({ startTime: 1 });

    sendSuccess(res, { workshop, sessions }, 'Published workshop retrieved', 200);
  } catch (err) {
    next(err);
  }
});

// STAFF/ADMIN: list workshops (Coordinator/Trainer see only assigned workshops)
router.get(
  '/',
  requireAuth,
  requireRoles('Administrator', 'Coordinator', 'Trainer'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const filter: Record<string, unknown> = {};
      if (req.user!.role === 'Coordinator') {
        filter.coordinatorIds = req.user!._id;
      } else if (req.user!.role === 'Trainer') {
        filter.trainerIds = req.user!._id;
      }
      if (typeof req.query.status === 'string') {
        filter.status = req.query.status;
      }
      if (typeof req.query.categoryId === 'string' && Types.ObjectId.isValid(req.query.categoryId)) {
        filter.categoryId = req.query.categoryId;
      }

      const workshops = await WorkshopModel.find(filter)
        .select('+onlineMeetingLink')
        .populate('categoryId', 'name slug')
        .sort({ createdAt: -1 });
      sendSuccess(res, { workshops }, 'Workshops retrieved', 200);
    } catch (err) {
      next(err);
    }
  }
);

// STAFF/ADMIN: get single workshop
router.get(
  '/:id',
  requireAuth,
  requireRoles('Administrator', 'Coordinator', 'Trainer'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!Types.ObjectId.isValid(req.params.id)) {
        throw new AppError('Invalid workshop ID', 400, 'INVALID_ID');
      }
      const workshop = await WorkshopModel.findById(req.params.id)
        .select('+onlineMeetingLink')
        .populate('categoryId', 'name slug')
        .populate('trainerIds', 'name email role')
        .populate('coordinatorIds', 'name email role');
      if (!workshop) {
        throw new AppError('Workshop not found', 404, 'WORKSHOP_NOT_FOUND');
      }
      if (!isStaffAssignedToWorkshop(req.user!, workshop)) {
        throw new AppError('You are not assigned to this workshop', 403, 'WORKSHOP_ACCESS_DENIED');
      }
      const sessions = await SessionModel.find({ workshopId: workshop._id }).sort({ startTime: 1 });
      sendSuccess(res, { workshop, sessions }, 'Workshop retrieved', 200);
    } catch (err) {
      next(err);
    }
  }
);

// ADMIN: create draft workshop
router.post(
  '/',
  requireAuth,
  requireCsrf,
  requireRoles('Administrator'),
  validate(createWorkshopSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const category = await CategoryModel.findById(req.body.categoryId);
      if (!category) {
        throw new AppError('Category not found', 404, 'CATEGORY_NOT_FOUND');
      }
      const dupSlug = await WorkshopModel.findOne({ slug: req.body.slug }).lean();
      if (dupSlug) {
        throw new AppError('Workshop slug already exists', 409, 'SLUG_EXISTS');
      }

      const workshop = await WorkshopModel.create({
        ...req.body,
        status: 'Draft',
        reservedCount: 0,
        createdBy: req.user!._id,
        registrationOpenAt: req.body.registrationOpenAt ? new Date(req.body.registrationOpenAt) : null,
        registrationCloseAt: req.body.registrationCloseAt ? new Date(req.body.registrationCloseAt) : null,
        cancellationCutoffAt: req.body.cancellationCutoffAt ? new Date(req.body.cancellationCutoffAt) : null,
      });

      await logAudit({
        actorId: req.user!._id,
        actorRole: req.user!.role,
        action: 'WORKSHOP_CREATED',
        entityType: 'Workshop',
        entityId: workshop._id,
        metadata: { title: workshop.title, slug: workshop.slug },
        ipAddress: req.ip,
      });

      sendSuccess(res, { workshop }, 'Workshop draft created', 201);
    } catch (err) {
      next(err);
    }
  }
);

// ADMIN / assigned COORDINATOR: update workshop
router.patch(
  '/:id',
  requireAuth,
  requireCsrf,
  requireRoles('Administrator', 'Coordinator'),
  validate(updateWorkshopSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!Types.ObjectId.isValid(req.params.id)) {
        throw new AppError('Invalid workshop ID', 400, 'INVALID_ID');
      }
      const workshop = await WorkshopModel.findById(req.params.id);
      if (!workshop) {
        throw new AppError('Workshop not found', 404, 'WORKSHOP_NOT_FOUND');
      }
      assertCanManageWorkshop(req.user!, workshop);

      if (
        req.body.eligibilityPercentage !== undefined &&
        workshop.status !== 'Draft'
      ) {
        throw new AppError(
          'Eligibility percentage can only be changed while workshop is in Draft status',
          400,
          'ELIGIBILITY_LOCKED'
        );
      }

      if (req.body.capacity !== undefined && req.body.capacity < workshop.reservedCount) {
        throw new AppError(
          'Capacity cannot be less than already reserved seats',
          400,
          'INVALID_CAPACITY'
        );
      }

      if (req.body.slug && req.body.slug !== workshop.slug) {
        const dup = await WorkshopModel.findOne({ slug: req.body.slug, _id: { $ne: workshop._id } }).lean();
        if (dup) {
          throw new AppError('Workshop slug already exists', 409, 'SLUG_EXISTS');
        }
      }

      Object.assign(workshop, req.body);
      if (req.body.registrationOpenAt !== undefined) {
        workshop.registrationOpenAt = req.body.registrationOpenAt ? new Date(req.body.registrationOpenAt) : null;
      }
      if (req.body.registrationCloseAt !== undefined) {
        workshop.registrationCloseAt = req.body.registrationCloseAt ? new Date(req.body.registrationCloseAt) : null;
      }
      if (req.body.cancellationCutoffAt !== undefined) {
        workshop.cancellationCutoffAt = req.body.cancellationCutoffAt ? new Date(req.body.cancellationCutoffAt) : null;
      }
      await workshop.save();

      await logAudit({
        actorId: req.user!._id,
        actorRole: req.user!.role,
        action: 'WORKSHOP_UPDATED',
        entityType: 'Workshop',
        entityId: workshop._id,
        metadata: { updatedFields: Object.keys(req.body) },
        ipAddress: req.ip,
      });

      sendSuccess(res, { workshop }, 'Workshop updated successfully', 200);
    } catch (err) {
      next(err);
    }
  }
);

// ADMIN: assign coordinators/trainers
router.patch(
  '/:id/staff',
  requireAuth,
  requireCsrf,
  requireRoles('Administrator'),
  validate(assignStaffSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!Types.ObjectId.isValid(req.params.id)) {
        throw new AppError('Invalid workshop ID', 400, 'INVALID_ID');
      }
      const workshop = await WorkshopModel.findById(req.params.id);
      if (!workshop) {
        throw new AppError('Workshop not found', 404, 'WORKSHOP_NOT_FOUND');
      }

      if (req.body.coordinatorIds) {
        const coords = await UserModel.find({
          _id: { $in: req.body.coordinatorIds },
          role: 'Coordinator',
          status: 'active',
        });
        if (coords.length !== req.body.coordinatorIds.length) {
          throw new AppError('One or more coordinatorIds are invalid or inactive', 400, 'INVALID_STAFF');
        }
        workshop.coordinatorIds = coords.map((u) => u._id);
      }

      if (req.body.trainerIds) {
        const trainers = await UserModel.find({
          _id: { $in: req.body.trainerIds },
          role: 'Trainer',
          status: 'active',
        });
        if (trainers.length !== req.body.trainerIds.length) {
          throw new AppError('One or more trainerIds are invalid or inactive', 400, 'INVALID_STAFF');
        }
        workshop.trainerIds = trainers.map((u) => u._id);
      }

      await workshop.save();
      await logAudit({
        actorId: req.user!._id,
        actorRole: req.user!.role,
        action: 'WORKSHOP_STAFF_ASSIGNED',
        entityType: 'Workshop',
        entityId: workshop._id,
        metadata: {
          coordinatorIds: workshop.coordinatorIds.map(String),
          trainerIds: workshop.trainerIds.map(String),
        },
        ipAddress: req.ip,
      });

      sendSuccess(res, { workshop }, 'Staff assigned successfully', 200);
    } catch (err) {
      next(err);
    }
  }
);

// ADMIN / assigned COORDINATOR: upload workshop banner image safely
router.post(
  '/:id/image',
  requireAuth,
  requireCsrf,
  requireRoles('Administrator', 'Coordinator'),
  workshopImageUpload.single('image'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!Types.ObjectId.isValid(req.params.id)) {
        throw new AppError('Invalid workshop ID', 400, 'INVALID_ID');
      }
      if (!req.file) {
        throw new AppError('Image file is required', 400, 'FILE_REQUIRED');
      }
      const workshop = await WorkshopModel.findById(req.params.id);
      if (!workshop) {
        fs.unlink(req.file.path, () => {});
        throw new AppError('Workshop not found', 404, 'WORKSHOP_NOT_FOUND');
      }
      assertCanManageWorkshop(req.user!, workshop);

      workshop.imageFile = req.file.filename;
      await workshop.save();

      await logAudit({
        actorId: req.user!._id,
        actorRole: req.user!.role,
        action: 'WORKSHOP_IMAGE_UPLOADED',
        entityType: 'Workshop',
        entityId: workshop._id,
        metadata: { fileName: req.file.filename, size: req.file.size },
        ipAddress: req.ip,
      });

      sendSuccess(res, { imageFile: req.file.filename, workshop }, 'Workshop image uploaded', 200);
    } catch (err) {
      next(err);
    }
  }
);

// Protected/controlled image retrieval (only Published workshops publicly accessible)
router.get('/:id/image', async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!Types.ObjectId.isValid(req.params.id)) {
      throw new AppError('Invalid workshop ID', 400, 'INVALID_ID');
    }
    const workshop = await WorkshopModel.findById(req.params.id);
    if (!workshop || !workshop.imageFile) {
      throw new AppError('Workshop image not found', 404, 'IMAGE_NOT_FOUND');
    }
    if (workshop.status !== 'Published') {
      throw new AppError('Image is not publicly available', 403, 'FORBIDDEN');
    }
    const fullPath = resolveSafeFilePath(env.UPLOAD_DIR, workshop.imageFile);
    if (!fs.existsSync(fullPath)) {
      throw new AppError('Image file missing', 404, 'IMAGE_NOT_FOUND');
    }
    res.sendFile(fullPath);
  } catch (err) {
    next(err);
  }
});

// Lifecycle: publish (requires valid details + at least one non-cancelled session)
router.post(
  '/:id/publish',
  requireAuth,
  requireCsrf,
  requireRoles('Administrator'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!Types.ObjectId.isValid(req.params.id)) {
        throw new AppError('Invalid workshop ID', 400, 'INVALID_ID');
      }
      const workshop = await WorkshopModel.findById(req.params.id).select('+onlineMeetingLink');
      if (!workshop) {
        throw new AppError('Workshop not found', 404, 'WORKSHOP_NOT_FOUND');
      }
      if (workshop.status !== 'Draft') {
        throw new AppError('Only Draft workshops can be published', 400, 'INVALID_TRANSITION');
      }
      if ((workshop.mode === 'offline' || workshop.mode === 'hybrid') && !workshop.venue) {
        throw new AppError('Venue is required for offline or hybrid workshops', 400, 'VENUE_REQUIRED');
      }
      const sessionCount = await SessionModel.countDocuments({
        workshopId: workshop._id,
        status: { $ne: 'Cancelled' },
      });
      if (sessionCount < 1) {
        throw new AppError(
          'At least one session is required before publishing a workshop',
          400,
          'SESSION_REQUIRED'
        );
      }

      workshop.status = 'Published';
      workshop.publishedAt = new Date();
      await workshop.save();

      await logAudit({
        actorId: req.user!._id,
        actorRole: req.user!.role,
        action: 'WORKSHOP_PUBLISHED',
        entityType: 'Workshop',
        entityId: workshop._id,
        ipAddress: req.ip,
      });

      sendSuccess(res, { workshop }, 'Workshop published successfully', 200);
    } catch (err) {
      next(err);
    }
  }
);

// Lifecycle: complete, cancel, archive
for (const action of ['complete', 'cancel', 'archive'] as const) {
  const statusMap = {
    complete: { status: 'Completed', field: 'completedAt', audit: 'WORKSHOP_COMPLETED' },
    cancel: { status: 'Cancelled', field: 'cancelledAt', audit: 'WORKSHOP_CANCELLED' },
    archive: { status: 'Archived', field: 'archivedAt', audit: 'WORKSHOP_ARCHIVED' },
  } as const;

  router.post(
    `/:id/${action}`,
    requireAuth,
    requireCsrf,
    requireRoles('Administrator'),
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        if (!Types.ObjectId.isValid(req.params.id)) {
          throw new AppError('Invalid workshop ID', 400, 'INVALID_ID');
        }
        const workshop = await WorkshopModel.findById(req.params.id);
        if (!workshop) {
          throw new AppError('Workshop not found', 404, 'WORKSHOP_NOT_FOUND');
        }
        const cfg = statusMap[action];
        workshop.status = cfg.status;
        workshop[cfg.field] = new Date();
        await workshop.save();

        await logAudit({
          actorId: req.user!._id,
          actorRole: req.user!.role,
          action: cfg.audit,
          entityType: 'Workshop',
          entityId: workshop._id,
          reason: typeof req.body?.reason === 'string' ? req.body.reason : '',
          ipAddress: req.ip,
        });

        let pendingCertificatesCreated = 0;
        if (action === 'complete') {
          const pendingSync = await syncPendingCertificatesForWorkshop(workshop._id, {
            actorId: req.user!._id,
            actorRole: req.user!.role,
            ipAddress: req.ip,
          });
          pendingCertificatesCreated = pendingSync.createdCount;
        }

        sendSuccess(
          res,
          action === 'complete'
            ? { workshop, pendingCertificatesCreated }
            : { workshop },
          `Workshop ${cfg.status.toLowerCase()}`,
          200
        );
      } catch (err) {
        next(err);
      }
    }
  );
}

export const workshopsRouter = router;
