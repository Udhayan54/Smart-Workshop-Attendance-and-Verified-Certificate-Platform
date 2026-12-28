import bcrypt from 'bcryptjs';
import { Router, Request, Response, NextFunction } from 'express';
import { Types } from 'mongoose';
import { z } from 'zod';
import { AppError } from '../../common/errors/AppError';
import {
  requireAuth,
  requireCsrf,
  requireRoles,
  requireSelfOrRoles,
} from '../../common/middleware/auth.middleware';
import { validate } from '../../common/middleware/validate';
import { logAudit } from '../../common/utils/audit';
import { sendSuccess } from '../../common/utils/response';
import { toPublicUser, USER_STATUSES, UserModel } from './user.model';

const router = Router();

const updateProfileSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2).max(100).optional(),
    phone: z.string().trim().max(30).optional(),
    institution: z.string().trim().max(150).optional(),
    department: z.string().trim().max(120).optional(),
  }),
});

router.get('/me', requireAuth, (req: Request, res: Response) => {
  sendSuccess(res, { user: toPublicUser(req.user!) }, 'Profile retrieved', 200);
});

router.patch(
  '/me',
  requireAuth,
  requireCsrf,
  validate(updateProfileSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const updates: Record<string, string> = {};
      if (req.body.name !== undefined) updates.name = req.body.name;
      if (req.body.phone !== undefined) updates.phone = req.body.phone;
      if (req.body.institution !== undefined) updates.institution = req.body.institution;
      if (req.body.department !== undefined) updates.department = req.body.department;

      const updated = await UserModel.findByIdAndUpdate(
        req.user!._id,
        { $set: updates },
        { new: true, runValidators: true }
      );

      if (!updated) {
        throw new AppError('User not found', 404, 'USER_NOT_FOUND');
      }

      sendSuccess(res, { user: toPublicUser(updated) }, 'Profile updated successfully', 200);
    } catch (err) {
      next(err);
    }
  }
);

const createStaffSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2).max(100),
    email: z.string().trim().toLowerCase().email().max(254),
    password: z
      .string()
      .min(8)
      .max(128)
      .regex(/[A-Za-z]/, 'Password must contain at least one letter')
      .regex(/[0-9]/, 'Password must contain at least one number'),
    role: z.enum(['Trainer', 'Coordinator', 'Administrator']),
    phone: z.string().trim().max(30).optional().default(''),
    institution: z.string().trim().max(150).optional().default(''),
    department: z.string().trim().max(120).optional().default(''),
  }),
});

const updateStatusSchema = z.object({
  body: z.object({
    status: z.enum(USER_STATUSES),
  }),
});

router.post(
  '/staff',
  requireAuth,
  requireCsrf,
  requireRoles('Administrator'),
  validate(createStaffSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const existing = await UserModel.findOne({ email: req.body.email }).lean();
      if (existing) {
        throw new AppError('An account with this email already exists', 409, 'EMAIL_EXISTS');
      }
      const passwordHash = await bcrypt.hash(req.body.password, 12);
      const user = await UserModel.create({
        name: req.body.name,
        email: req.body.email,
        passwordHash,
        role: req.body.role,
        phone: req.body.phone,
        institution: req.body.institution,
        department: req.body.department,
        status: 'active',
      });
      await logAudit({
        actorId: req.user!._id,
        actorRole: req.user!.role,
        action: 'STAFF_CREATED',
        entityType: 'User',
        entityId: user._id,
        metadata: { email: user.email, role: user.role },
        ipAddress: req.ip,
      });
      sendSuccess(res, { user: toPublicUser(user) }, 'Staff account created', 201);
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/:id/status',
  requireAuth,
  requireCsrf,
  requireRoles('Administrator'),
  validate(updateStatusSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!Types.ObjectId.isValid(req.params.id)) {
        throw new AppError('Invalid user ID', 400, 'INVALID_ID');
      }
      const user = await UserModel.findByIdAndUpdate(
        req.params.id,
        { $set: { status: req.body.status } },
        { new: true, runValidators: true }
      );
      if (!user) {
        throw new AppError('User not found', 404, 'USER_NOT_FOUND');
      }
      await logAudit({
        actorId: req.user!._id,
        actorRole: req.user!.role,
        action: 'USER_STATUS_UPDATED',
        entityType: 'User',
        entityId: user._id,
        metadata: { status: user.status },
        ipAddress: req.ip,
      });
      sendSuccess(res, { user: toPublicUser(user) }, 'User status updated', 200);
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/',
  requireAuth,
  requireRoles('Administrator'),
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const users = await UserModel.find().sort({ createdAt: -1 });
      sendSuccess(
        res,
        { users: users.map(toPublicUser) },
        'Users retrieved successfully',
        200
      );
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/:id',
  requireAuth,
  requireSelfOrRoles('id', 'Administrator'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!Types.ObjectId.isValid(req.params.id)) {
        throw new AppError('Invalid user ID', 400, 'INVALID_ID');
      }

      const user = await UserModel.findById(req.params.id);
      if (!user) {
        throw new AppError('User not found', 404, 'USER_NOT_FOUND');
      }

      sendSuccess(res, { user: toPublicUser(user) }, 'User retrieved successfully', 200);
    } catch (err) {
      next(err);
    }
  }
);

export const usersRouter = router;
