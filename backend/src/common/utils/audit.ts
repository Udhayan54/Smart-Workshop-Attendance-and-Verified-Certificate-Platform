import { Schema, model, Document, Types } from 'mongoose';
import { logger } from '../../config/logger';

export interface IAuditLog extends Document {
  _id: Types.ObjectId;
  actorId: Types.ObjectId | null;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  reason: string;
  metadata: Record<string, unknown>;
  ipAddress: string;
  createdAt: Date;
}

const auditLogSchema = new Schema<IAuditLog>(
  {
    actorId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    actorRole: {
      type: String,
      default: 'System',
      trim: true,
    },
    action: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    entityType: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    entityId: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    reason: {
      type: String,
      default: '',
      maxlength: 1000,
    },
    metadata: {
      type: Schema.Types.Mixed,
      default: {},
    },
    ipAddress: {
      type: String,
      default: '',
      maxlength: 100,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    collection: 'auditLogs',
    toJSON: {
      transform(_doc, ret) {
        const { _id, __v, ...rest } = ret;
        void __v;
        return { id: String(_id), ...rest };
      },
    },
  }
);

auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ entityType: 1, entityId: 1, createdAt: -1 });

// Audit logs are strictly append-only: block all save updates, mutations, and deletes at schema level.
const blockModify = function () {
  throw new Error('Audit logs are immutable and cannot be modified');
};
const blockDelete = function () {
  throw new Error('Audit logs are immutable and cannot be deleted');
};

auditLogSchema.pre('save', function (next) {
  if (!this.isNew) {
    next(new Error('Audit logs are immutable and cannot be modified'));
    return;
  }
  next();
});
auditLogSchema.pre('updateOne', blockModify);
auditLogSchema.pre('updateMany', blockModify);
auditLogSchema.pre('replaceOne', blockModify);
auditLogSchema.pre('findOneAndUpdate', blockModify);
auditLogSchema.pre('findOneAndReplace', blockModify);
auditLogSchema.pre('deleteOne', { document: true, query: true }, blockDelete);
auditLogSchema.pre('deleteMany', blockDelete);
auditLogSchema.pre('findOneAndDelete', blockDelete);

export const AuditLogModel = model<IAuditLog>('AuditLog', auditLogSchema);

export interface AuditEntryInput {
  actorId?: string | Types.ObjectId | null;
  actorRole?: string;
  action: string;
  entityType: string;
  entityId: string | Types.ObjectId;
  reason?: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
}

export async function logAudit(input: AuditEntryInput): Promise<void> {
  try {
    await AuditLogModel.create({
      actorId: input.actorId ? new Types.ObjectId(String(input.actorId)) : null,
      actorRole: input.actorRole ?? 'System',
      action: input.action,
      entityType: input.entityType,
      entityId: String(input.entityId),
      reason: input.reason ?? '',
      metadata: input.metadata ?? {},
      ipAddress: input.ipAddress ?? '',
    });
  } catch (err) {
    logger.error({ err, action: input.action }, 'Failed to write audit log');
  }
}
