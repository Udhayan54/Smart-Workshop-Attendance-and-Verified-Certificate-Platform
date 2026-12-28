import { Router, Request, Response, NextFunction } from 'express';
import { Types } from 'mongoose';
import { z } from 'zod';
import { env } from '../../config/env';
import { AppError } from '../../common/errors/AppError';
import { requireAuth, requireCsrf, requireRoles } from '../../common/middleware/auth.middleware';
import { hashToken } from '../../common/utils/crypto';
import { validate } from '../../common/middleware/validate';
import { logAudit } from '../../common/utils/audit';
import { sendSuccess } from '../../common/utils/response';
import { SessionAuthModel } from '../auth/sessionAuth.model';
import { UserModel } from '../users/user.model';
import { CategoryModel } from './category.model';

const router = Router();

const createCategorySchema = z.object({
  body: z.object({
    name: z.string().trim().min(2).max(100),
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must contain lowercase letters, numbers, and hyphens'),
    description: z.string().trim().max(500).optional().default(''),
    isActive: z.boolean().optional().default(true),
  }),
});

const updateCategorySchema = z.object({
  body: z.object({
    name: z.string().trim().min(2).max(100).optional(),
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      .optional(),
    description: z.string().trim().max(500).optional(),
    isActive: z.boolean().optional(),
  }),
});

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    let includeInactive = false;
    if (req.query.includeInactive === 'true') {
      const rawSessionId = req.cookies?.[env.SESSION_NAME];
      if (typeof rawSessionId === 'string' && rawSessionId.length > 0) {
        const session = await SessionAuthModel.findOne({
          tokenHash: hashToken(rawSessionId),
          revokedAt: null,
          expiresAt: { $gt: new Date() },
        });
        if (session) {
          const user = await UserModel.findById(session.userId);
          if (user && user.status === 'active' && user.role === 'Administrator') {
            includeInactive = true;
          }
        }
      }
      if (!includeInactive) {
        throw new AppError('Administrator access required to view inactive categories', 403, 'FORBIDDEN');
      }
    }
    const filter = includeInactive ? {} : { isActive: true };
    const categories = await CategoryModel.find(filter).sort({ name: 1 });
    sendSuccess(res, { categories }, 'Categories retrieved successfully', 200);
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const key = req.params.id;
    const category = Types.ObjectId.isValid(key)
      ? await CategoryModel.findById(key)
      : await CategoryModel.findOne({ slug: key.toLowerCase() });
    if (!category) {
      throw new AppError('Category not found', 404, 'CATEGORY_NOT_FOUND');
    }
    sendSuccess(res, { category }, 'Category retrieved successfully', 200);
  } catch (err) {
    next(err);
  }
});

router.post(
  '/',
  requireAuth,
  requireCsrf,
  requireRoles('Administrator'),
  validate(createCategorySchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const existing = await CategoryModel.findOne({ slug: req.body.slug }).lean();
      if (existing) {
        throw new AppError('Category slug already exists', 409, 'SLUG_EXISTS');
      }
      const category = await CategoryModel.create(req.body);
      await logAudit({
        actorId: req.user!._id,
        actorRole: req.user!.role,
        action: 'CATEGORY_CREATED',
        entityType: 'Category',
        entityId: category._id,
        metadata: { name: category.name, slug: category.slug },
        ipAddress: req.ip,
      });
      sendSuccess(res, { category }, 'Category created successfully', 201);
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/:id',
  requireAuth,
  requireCsrf,
  requireRoles('Administrator'),
  validate(updateCategorySchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!Types.ObjectId.isValid(req.params.id)) {
        throw new AppError('Invalid category ID', 400, 'INVALID_ID');
      }
      if (req.body.slug) {
        const dup = await CategoryModel.findOne({
          slug: req.body.slug,
          _id: { $ne: req.params.id },
        }).lean();
        if (dup) {
          throw new AppError('Category slug already exists', 409, 'SLUG_EXISTS');
        }
      }
      const category = await CategoryModel.findByIdAndUpdate(
        req.params.id,
        { $set: req.body },
        { new: true, runValidators: true }
      );
      if (!category) {
        throw new AppError('Category not found', 404, 'CATEGORY_NOT_FOUND');
      }
      await logAudit({
        actorId: req.user!._id,
        actorRole: req.user!.role,
        action: 'CATEGORY_UPDATED',
        entityType: 'Category',
        entityId: category._id,
        metadata: req.body,
        ipAddress: req.ip,
      });
      sendSuccess(res, { category }, 'Category updated successfully', 200);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:id/archive',
  requireAuth,
  requireCsrf,
  requireRoles('Administrator'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!Types.ObjectId.isValid(req.params.id)) {
        throw new AppError('Invalid category ID', 400, 'INVALID_ID');
      }
      const category = await CategoryModel.findByIdAndUpdate(
        req.params.id,
        { $set: { isActive: false } },
        { new: true }
      );
      if (!category) {
        throw new AppError('Category not found', 404, 'CATEGORY_NOT_FOUND');
      }
      await logAudit({
        actorId: req.user!._id,
        actorRole: req.user!.role,
        action: 'CATEGORY_ARCHIVED',
        entityType: 'Category',
        entityId: category._id,
        ipAddress: req.ip,
      });
      sendSuccess(res, { category }, 'Category archived successfully', 200);
    } catch (err) {
      next(err);
    }
  }
);

export const categoriesRouter = router;
