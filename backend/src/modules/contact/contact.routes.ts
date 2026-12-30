import crypto from 'crypto';
import { Router, Request, Response, NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import { Types } from 'mongoose';
import { z } from 'zod';
import { AppError } from '../../common/errors/AppError';
import { requireAuth, requireCsrf, requireRoles } from '../../common/middleware/auth.middleware';
import { validate } from '../../common/middleware/validate';
import { logAudit } from '../../common/utils/audit';
import { sendSuccess } from '../../common/utils/response';
import {
  CONTACT_MESSAGE_STATUSES,
  ContactMessageModel,
} from './contactMessage.model';

export const contactPublicRouter = Router();
export const adminContactRouter = Router();

const contactLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many contact messages. Please try again later.',
    },
  },
});

export const submitContactSchema = z.object({
  body: z.object({
    name: z.string({ required_error: 'Name is required' }).trim().min(2, 'Name must be at least 2 characters').max(120),
    email: z.string({ required_error: 'Email is required' }).trim().toLowerCase().email('Please provide a valid email address').max(254),
    phone: z.string().trim().max(30).optional().default(''),
    subject: z.string({ required_error: 'Subject is required' }).trim().min(3, 'Subject must be at least 3 characters').max(200),
    message: z.string({ required_error: 'Message is required' }).trim().min(10, 'Message must be at least 10 characters').max(5000),
    website: z.string().optional().default(''), // honeypot anti-spam
  }),
});

const updateStatusSchema = z.object({
  body: z.object({
    status: z.enum(CONTACT_MESSAGE_STATUSES),
  }),
});

export function generateContactReference(): string {
  return `MSG-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

async function createUniqueContactMessage(input: {
  name: string;
  email: string;
  phone?: string;
  subject: string;
  message: string;
}) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const reference = generateContactReference();
    try {
      return await ContactMessageModel.create({
        reference,
        name: input.name,
        email: input.email,
        phone: input.phone ?? '',
        subject: input.subject,
        message: input.message,
        status: 'OPEN',
      });
    } catch (err) {
      const mongoErr = err as { code?: number };
      if (mongoErr?.code === 11000 && attempt < 2) {
        continue;
      }
      throw err;
    }
  }
  throw new AppError('Could not generate a unique reference number', 500, 'REFERENCE_ERROR');
}

// PUBLIC: POST /api/v1/contact
contactPublicRouter.post(
  '/',
  contactLimiter,
  validate(submitContactSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      // Silently reject bots filling the hidden honeypot field
      if (req.body.website && req.body.website.trim().length > 0) {
        sendSuccess(res, { received: true }, 'Message received', 200);
        return;
      }

      const saved = await createUniqueContactMessage({
        name: req.body.name,
        email: req.body.email,
        phone: req.body.phone,
        subject: req.body.subject,
        message: req.body.message,
      });

      sendSuccess(
        res,
        {
          id: saved._id.toString(),
          reference: saved.reference,
          status: saved.status,
          createdAt: saved.createdAt,
        },
        'Thank you for contacting us. Your message has been saved.',
        201
      );
    } catch (err) {
      next(err);
    }
  }
);

// ADMIN/COORDINATOR: GET /api/v1/admin/contact-messages
adminContactRouter.get(
  '/',
  requireAuth,
  requireRoles('Administrator', 'Coordinator'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const filter: Record<string, unknown> = {};
      if (
        typeof req.query.status === 'string' &&
        CONTACT_MESSAGE_STATUSES.includes(req.query.status as (typeof CONTACT_MESSAGE_STATUSES)[number])
      ) {
        filter.status = req.query.status;
      }
      if (typeof req.query.search === 'string' && req.query.search.trim()) {
        const escaped = req.query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const regex = { $regex: escaped, $options: 'i' };
        filter.$or = [
          { reference: regex },
          { name: regex },
          { email: regex },
          { subject: regex },
          { message: regex },
        ];
      }

      const page = Math.max(1, Number(req.query.page ?? 1) || 1);
      const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 20) || 20));

      const [messages, total] = await Promise.all([
        ContactMessageModel.find(filter)
          .sort({ createdAt: -1 })
          .skip((page - 1) * limit)
          .limit(limit),
        ContactMessageModel.countDocuments(filter),
      ]);

      sendSuccess(
        res,
        { messages },
        'Contact messages retrieved successfully',
        200,
        { page, limit, total }
      );
    } catch (err) {
      next(err);
    }
  }
);

// ADMIN/COORDINATOR: GET /api/v1/admin/contact-messages/:id
adminContactRouter.get(
  '/:id',
  requireAuth,
  requireRoles('Administrator', 'Coordinator'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!Types.ObjectId.isValid(req.params.id)) {
        throw new AppError('Invalid contact message ID', 400, 'INVALID_ID');
      }
      const message = await ContactMessageModel.findById(req.params.id);
      if (!message) {
        throw new AppError('Contact message not found', 404, 'CONTACT_MESSAGE_NOT_FOUND');
      }
      sendSuccess(res, { message }, 'Contact message retrieved successfully', 200);
    } catch (err) {
      next(err);
    }
  }
);

// ADMIN/COORDINATOR: PATCH /api/v1/admin/contact-messages/:id
adminContactRouter.patch(
  '/:id',
  requireAuth,
  requireCsrf,
  requireRoles('Administrator', 'Coordinator'),
  validate(updateStatusSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!Types.ObjectId.isValid(req.params.id)) {
        throw new AppError('Invalid contact message ID', 400, 'INVALID_ID');
      }
      const existing = await ContactMessageModel.findById(req.params.id);
      if (!existing) {
        throw new AppError('Contact message not found', 404, 'CONTACT_MESSAGE_NOT_FOUND');
      }

      const previousStatus = existing.status;
      existing.status = req.body.status;
      existing.updatedBy = req.user!._id;
      await existing.save();

      await logAudit({
        actorId: req.user!._id,
        actorRole: req.user!.role,
        action: 'CONTACT_MESSAGE_STATUS_UPDATED',
        entityType: 'ContactMessage',
        entityId: existing._id,
        metadata: { reference: existing.reference, previousStatus, newStatus: existing.status },
        ipAddress: req.ip,
      });

      sendSuccess(res, { message: existing }, 'Contact message status updated', 200);
    } catch (err) {
      next(err);
    }
  }
);
