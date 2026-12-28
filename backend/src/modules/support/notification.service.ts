import { Types } from 'mongoose';
import { logger } from '../../config/logger';
import { NotificationModel, NotificationType } from './notification.model';

export interface NotifyUserInput {
  userId: string | Types.ObjectId;
  eventKey: string;
  type: NotificationType;
  title: string;
  message: string;
  metadata?: Record<string, unknown>;
}

export async function notifyUser(input: NotifyUserInput): Promise<void> {
  try {
    await NotificationModel.updateOne(
      { userId: new Types.ObjectId(String(input.userId)), eventKey: input.eventKey },
      {
        $setOnInsert: {
          userId: new Types.ObjectId(String(input.userId)),
          eventKey: input.eventKey,
          type: input.type,
          title: input.title,
          message: input.message,
          metadata: input.metadata ?? {},
          isRead: false,
          readAt: null,
        },
      },
      { upsert: true }
    );
  } catch (err) {
    logger.error({ err, eventKey: input.eventKey }, 'Failed to create notification');
  }
}
