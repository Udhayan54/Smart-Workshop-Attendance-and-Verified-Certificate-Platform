import { Schema, model, Document, Types } from 'mongoose';

export const NOTIFICATION_TYPES = [
  'registration_confirmed',
  'schedule_or_venue_change',
  'workshop_reminder',
  'workshop_cancelled',
  'certificate_issued',
  'certificate_revoked',
  'support_reply',
] as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export interface INotification extends Document {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  eventKey: string;
  type: NotificationType;
  title: string;
  message: string;
  metadata: Record<string, unknown>;
  isRead: boolean;
  readAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const notificationSchema = new Schema<INotification>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    eventKey: { type: String, required: true, trim: true },
    type: { type: String, enum: NOTIFICATION_TYPES, required: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    message: { type: String, required: true, trim: true, maxlength: 1000 },
    metadata: { type: Schema.Types.Mixed, default: {} },
    isRead: { type: Boolean, default: false, index: true },
    readAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: 'notifications',
    toJSON: {
      transform(_doc, ret) {
        const { _id, __v, ...rest } = ret;
        void __v;
        return { id: String(_id), ...rest };
      },
    },
  }
);

// Prevent duplicate notifications per user/event.
notificationSchema.index({ userId: 1, eventKey: 1 }, { unique: true });

export const NotificationModel = model<INotification>('Notification', notificationSchema);
