import { Schema, model, Document, Types } from 'mongoose';

export interface ISessionAuth extends Document {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  tokenHash: string;
  csrfTokenHash: string;
  userAgent: string;
  ipAddress: string;
  expiresAt: Date;
  lastActiveAt: Date;
  revokedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const sessionAuthSchema = new Schema<ISessionAuth>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    tokenHash: {
      type: String,
      required: true,
      select: false,
    },
    csrfTokenHash: {
      type: String,
      required: true,
      select: false,
    },
    userAgent: {
      type: String,
      default: '',
      maxlength: 512,
    },
    ipAddress: {
      type: String,
      default: '',
      maxlength: 100,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    lastActiveAt: {
      type: Date,
      default: () => new Date(),
    },
    revokedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    collection: 'sessionsAuth',
  }
);

sessionAuthSchema.index({ tokenHash: 1 }, { unique: true });
sessionAuthSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
sessionAuthSchema.index({ userId: 1, revokedAt: 1 });

export const SessionAuthModel = model<ISessionAuth>('SessionAuth', sessionAuthSchema);
