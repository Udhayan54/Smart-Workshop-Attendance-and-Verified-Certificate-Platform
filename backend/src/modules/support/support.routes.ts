import crypto from 'crypto';
import { Router, Request, Response, NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import { Types } from 'mongoose';
import { z } from 'zod';
import { AppError } from '../../common/errors/AppError';
import { requireAuth, requireCsrf, requireRoles } from '../../common/middleware/auth.middleware';
import { validate } from '../../common/middleware/validate';
import { AuditLogModel, logAudit } from '../../common/utils/audit';
import { sendSuccess } from '../../common/utils/response';
import { ContentModel } from './content.model';
import { NotificationModel } from './notification.model';
import { notifyUser } from './notification.service';
import { getOrCreateSettings } from './settings.model';
import { TicketModel } from './ticket.model';
import { ContactMessageModel } from '../contact/contactMessage.model';

const router = Router();

const contactLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: { code: 'RATE_LIMITED', message: 'Too many contact messages. Please try again later.' },
  },
});

const contactSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2).max(120),
    email: z.string().trim().toLowerCase().email().max(254),
    subject: z.string().trim().min(3).max(200),
    message: z.string().trim().min(10).max(5000),
    website: z.string().optional().default(''), // honeypot anti-spam field
  }),
});

const createTicketSchema = z.object({
  body: z.object({
    subject: z.string().trim().min(3).max(200),
    message: z.string().trim().min(5).max(5000),
  }),
});

const replySchema = z.object({
  body: z.object({
    message: z.string().trim().min(1).max(4000),
  }),
});

const assignSchema = z.object({
  body: z.object({
    assignedTo: z.string().refine((v) => Types.ObjectId.isValid(v), 'Invalid user ID'),
  }),
});

const contentSchema = z.object({
  body: z.object({
    key: z.string().trim().toLowerCase().regex(/^[a-z0-9-]+$/),
    title: z.string().trim().min(2).max(200),
    body: z.string().min(1).max(20000),
    isPublished: z.boolean().optional().default(true),
  }),
});

const settingsSchema = z.object({
  body: z.object({
    defaultEligibilityPercentage: z.coerce.number().min(1).max(100).optional(),
    cancellationPolicyText: z.string().trim().max(2000).optional(),
    defaultCancellationHoursBefore: z.coerce.number().min(0).max(720).optional(),
    certificateTemplate: z
      .object({
        issuerName: z.string().trim().max(150).optional(),
        heading: z.string().trim().max(150).optional(),
        footerText: z.string().trim().max(300).optional(),
        signatoryTitle: z.string().trim().max(120).optional(),
      })
      .optional(),
    notificationSettings: z
      .object({
        emailEnabled: z.boolean().optional(),
        remindersEnabled: z.boolean().optional(),
      })
      .optional(),
  }),
});

function genTicketRef(): string {
  return `TKT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

// PUBLIC: contact form with honeypot spam protection & rate limit
router.post('/contact', contactLimiter, validate(contactSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    // Reject obvious bot submissions silently via honeypot
    if (req.body.website && req.body.website.trim().length > 0) {
      sendSuccess(res, { received: true }, 'Message received', 200);
      return;
    }
    const ticket = await TicketModel.create({
      reference: genTicketRef(),
      type: 'contact',
      userId: null,
      name: req.body.name,
      email: req.body.email,
      subject: req.body.subject,
      message: req.body.message,
      status: 'Open',
    });
    // Mirror into contactMessages collection for Admin CRM consistency
    await ContactMessageModel.updateOne(
      { reference: ticket.reference },
      {
        $setOnInsert: {
          reference: ticket.reference,
          name: req.body.name,
          email: req.body.email,
          phone: typeof req.body.phone === 'string' ? req.body.phone : '',
          subject: req.body.subject,
          message: req.body.message,
          status: 'OPEN',
        },
      },
      { upsert: true }
    );
    sendSuccess(res, { reference: ticket.reference }, 'Thank you for contacting us. We will respond shortly.', 201);
  } catch (err) {
    next(err);
  }
});

// STUDENT/AUTHENTICATED: create support ticket
router.post(
  '/tickets',
  requireAuth,
  requireCsrf,
  validate(createTicketSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ticket = await TicketModel.create({
        reference: genTicketRef(),
        type: 'support',
        userId: req.user!._id,
        name: req.user!.name,
        email: req.user!.email,
        subject: req.body.subject,
        message: req.body.message,
        status: 'Open',
      });
      sendSuccess(res, { ticket }, 'Support ticket created', 201);
    } catch (err) {
      next(err);
    }
  }
);

// List tickets (Student sees only own; Admin/Coordinator see all)
router.get('/tickets', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const filter: Record<string, unknown> = {};
    if (req.user!.role === 'Student' || req.user!.role === 'Trainer') {
      filter.userId = req.user!._id;
    } else if (typeof req.query.status === 'string') {
      filter.status = req.query.status;
    }
    const tickets = await TicketModel.find(filter).sort({ createdAt: -1 });
    sendSuccess(res, { tickets }, 'Tickets retrieved', 200);
  } catch (err) {
    next(err);
  }
});

// Reply to ticket
router.post(
  '/tickets/:id/reply',
  requireAuth,
  requireCsrf,
  validate(replySchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!Types.ObjectId.isValid(req.params.id)) {
        throw new AppError('Invalid ticket ID', 400, 'INVALID_ID');
      }
      const ticket = await TicketModel.findById(req.params.id);
      if (!ticket) throw new AppError('Ticket not found', 404, 'TICKET_NOT_FOUND');

      const isOwner = ticket.userId && ticket.userId.toString() === req.user!._id.toString();
      const isStaff = req.user!.role === 'Administrator' || req.user!.role === 'Coordinator';
      if (!isOwner && !isStaff) {
        throw new AppError('Forbidden', 403, 'FORBIDDEN');
      }

      ticket.replies.push({
        authorId: req.user!._id,
        authorName: req.user!.name,
        authorRole: req.user!.role,
        message: req.body.message,
        createdAt: new Date(),
      });
      if (isStaff && ticket.status === 'Open') {
        ticket.status = 'InProgress';
      }
      await ticket.save();

      if (isStaff && ticket.userId) {
        await notifyUser({
          userId: ticket.userId,
          eventKey: `support_reply:${ticket._id.toString()}:${ticket.replies.length}`,
          type: 'support_reply',
          title: 'New Support Reply',
          message: `You received a reply on ticket ${ticket.reference}: "${ticket.subject}".`,
          metadata: { ticketId: ticket._id.toString() },
        });
      }

      sendSuccess(res, { ticket }, 'Reply added to ticket', 200);
    } catch (err) {
      next(err);
    }
  }
);

// Assign ticket (Admin/Coordinator)
router.patch(
  '/tickets/:id/assign',
  requireAuth,
  requireCsrf,
  requireRoles('Administrator', 'Coordinator'),
  validate(assignSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!Types.ObjectId.isValid(req.params.id)) {
        throw new AppError('Invalid ticket ID', 400, 'INVALID_ID');
      }
      const ticket = await TicketModel.findByIdAndUpdate(
        req.params.id,
        { $set: { assignedTo: new Types.ObjectId(req.body.assignedTo), status: 'InProgress' } },
        { new: true }
      );
      if (!ticket) throw new AppError('Ticket not found', 404, 'TICKET_NOT_FOUND');
      await logAudit({
        actorId: req.user!._id,
        actorRole: req.user!.role,
        action: 'TICKET_ASSIGNED',
        entityType: 'Ticket',
        entityId: ticket._id,
        metadata: { assignedTo: req.body.assignedTo },
        ipAddress: req.ip,
      });
      sendSuccess(res, { ticket }, 'Ticket assigned', 200);
    } catch (err) {
      next(err);
    }
  }
);

// Resolve or reopen ticket
for (const action of ['resolve', 'reopen'] as const) {
  router.post(
    `/tickets/:id/${action}`,
    requireAuth,
    requireCsrf,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        if (!Types.ObjectId.isValid(req.params.id)) {
          throw new AppError('Invalid ticket ID', 400, 'INVALID_ID');
        }
        const ticket = await TicketModel.findById(req.params.id);
        if (!ticket) throw new AppError('Ticket not found', 404, 'TICKET_NOT_FOUND');

        const isOwner = ticket.userId && ticket.userId.toString() === req.user!._id.toString();
        const isStaff = req.user!.role === 'Administrator' || req.user!.role === 'Coordinator';
        if (!isOwner && !isStaff) {
          throw new AppError('Forbidden', 403, 'FORBIDDEN');
        }

        ticket.status = action === 'resolve' ? 'Resolved' : 'Reopened';
        ticket.resolvedAt = action === 'resolve' ? new Date() : null;
        await ticket.save();

        await logAudit({
          actorId: req.user!._id,
          actorRole: req.user!.role,
          action: action === 'resolve' ? 'TICKET_RESOLVED' : 'TICKET_REOPENED',
          entityType: 'Ticket',
          entityId: ticket._id,
          ipAddress: req.ip,
        });

        sendSuccess(res, { ticket }, `Ticket ${ticket.status.toLowerCase()}`, 200);
      } catch (err) {
        next(err);
      }
    }
  );
}

// IN-APP NOTIFICATIONS
router.get('/notifications', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const notifications = await NotificationModel.find({ userId: req.user!._id })
      .sort({ createdAt: -1 })
      .limit(50);
    sendSuccess(res, { notifications }, 'Notifications retrieved', 200);
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/notifications/:id/read',
  requireAuth,
  requireCsrf,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!Types.ObjectId.isValid(req.params.id)) {
        throw new AppError('Invalid notification ID', 400, 'INVALID_ID');
      }
      const notification = await NotificationModel.findOneAndUpdate(
        { _id: req.params.id, userId: req.user!._id },
        { $set: { isRead: true, readAt: new Date() } },
        { new: true }
      );
      if (!notification) throw new AppError('Notification not found', 404, 'NOTIFICATION_NOT_FOUND');
      sendSuccess(res, { notification }, 'Notification marked as read', 200);
    } catch (err) {
      next(err);
    }
  }
);

// CONTENT (public read, admin manage)
router.get('/content/:key', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const content = await ContentModel.findOne({
      key: req.params.key.toLowerCase(),
      isPublished: true,
    });
    if (!content) throw new AppError('Content not found', 404, 'CONTENT_NOT_FOUND');
    sendSuccess(res, { content }, 'Content retrieved', 200);
  } catch (err) {
    next(err);
  }
});

router.put(
  '/content',
  requireAuth,
  requireCsrf,
  requireRoles('Administrator'),
  validate(contentSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const content = await ContentModel.findOneAndUpdate(
        { key: req.body.key },
        { $set: { ...req.body, updatedBy: req.user!._id } },
        { new: true, upsert: true, runValidators: true }
      );
      await logAudit({
        actorId: req.user!._id,
        actorRole: req.user!.role,
        action: 'CONTENT_UPSERTED',
        entityType: 'Content',
        entityId: content._id,
        metadata: { key: content.key },
        ipAddress: req.ip,
      });
      sendSuccess(res, { content }, 'Content saved', 200);
    } catch (err) {
      next(err);
    }
  }
);

// SETTINGS (Admin read/update)
router.get(
  '/settings',
  requireAuth,
  requireRoles('Administrator'),
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const settings = await getOrCreateSettings();
      sendSuccess(res, { settings }, 'Settings retrieved', 200);
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/settings',
  requireAuth,
  requireCsrf,
  requireRoles('Administrator'),
  validate(settingsSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const settings = await getOrCreateSettings();
      if (req.body.defaultEligibilityPercentage !== undefined) {
        settings.defaultEligibilityPercentage = req.body.defaultEligibilityPercentage;
      }
      if (req.body.cancellationPolicyText !== undefined) {
        settings.cancellationPolicyText = req.body.cancellationPolicyText;
      }
      if (req.body.defaultCancellationHoursBefore !== undefined) {
        settings.defaultCancellationHoursBefore = req.body.defaultCancellationHoursBefore;
      }
      if (req.body.certificateTemplate) {
        Object.assign(settings.certificateTemplate, req.body.certificateTemplate);
      }
      if (req.body.notificationSettings) {
        Object.assign(settings.notificationSettings, req.body.notificationSettings);
      }
      settings.updatedBy = req.user!._id;
      await settings.save();

      await logAudit({
        actorId: req.user!._id,
        actorRole: req.user!.role,
        action: 'SETTINGS_UPDATED',
        entityType: 'Settings',
        entityId: settings._id,
        ipAddress: req.ip,
      });

      sendSuccess(res, { settings }, 'Settings updated', 200);
    } catch (err) {
      next(err);
    }
  }
);

// AUDIT LOGS (read-only searchable, Admin only)
router.get(
  '/audit-logs',
  requireAuth,
  requireRoles('Administrator'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const filter: Record<string, unknown> = {};
      if (typeof req.query.action === 'string' && req.query.action.trim()) {
        filter.action = req.query.action.trim();
      }
      if (typeof req.query.entityType === 'string' && req.query.entityType.trim()) {
        filter.entityType = req.query.entityType.trim();
      }
      if (typeof req.query.entityId === 'string' && req.query.entityId.trim()) {
        filter.entityId = req.query.entityId.trim();
      }
      const limit = Math.min(200, Math.max(1, Number(req.query.limit ?? 50)));
      const logs = await AuditLogModel.find(filter)
        .populate('actorId', 'name email role')
        .sort({ createdAt: -1 })
        .limit(limit);
      sendSuccess(res, { logs }, 'Audit logs retrieved', 200);
    } catch (err) {
      next(err);
    }
  }
);

export const supportRouter = router;
