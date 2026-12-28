import { Schema, model, Document, Types } from 'mongoose';

export const SESSION_STATUSES = [
  'Scheduled',
  'Ongoing',
  'Finalized',
  'Cancelled',
] as const;
export type SessionStatus = (typeof SESSION_STATUSES)[number];

export interface ISession extends Document {
  _id: Types.ObjectId;
  workshopId: Types.ObjectId;
  title: string;
  description: string;
  trainerId: Types.ObjectId | null;
  startTime: Date;
  endTime: Date;
  checkInOpenAt: Date;
  checkInCloseAt: Date;
  status: SessionStatus;
  finalizedAt: Date | null;
  finalizedBy: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const sessionSchema = new Schema<ISession>(
  {
    workshopId: {
      type: Schema.Types.ObjectId,
      ref: 'Workshop',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 160,
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: 2000,
    },
    trainerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    startTime: {
      type: Date,
      required: true,
    },
    endTime: {
      type: Date,
      required: true,
    },
    checkInOpenAt: {
      type: Date,
      required: true,
    },
    checkInCloseAt: {
      type: Date,
      required: true,
    },
    status: {
      type: String,
      enum: SESSION_STATUSES,
      default: 'Scheduled',
      required: true,
    },
    finalizedAt: { type: Date, default: null },
    finalizedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  {
    timestamps: true,
    collection: 'sessions',
    toJSON: {
      transform(_doc, ret) {
        const { _id, __v, ...rest } = ret;
        void __v;
        return { id: String(_id), ...rest };
      },
    },
  }
);

sessionSchema.index({ workshopId: 1, startTime: 1 });
sessionSchema.index({ trainerId: 1 });

export const SessionModel = model<ISession>('Session', sessionSchema);
