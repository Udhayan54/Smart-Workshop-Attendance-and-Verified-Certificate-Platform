import { Schema, model, Document, Types } from 'mongoose';

export const WORKSHOP_MODES = ['offline', 'online', 'hybrid'] as const;
export type WorkshopMode = (typeof WORKSHOP_MODES)[number];

export const WORKSHOP_STATUSES = [
  'Draft',
  'Published',
  'Completed',
  'Cancelled',
  'Archived',
] as const;
export type WorkshopStatus = (typeof WORKSHOP_STATUSES)[number];

export interface IWorkshop extends Document {
  _id: Types.ObjectId;
  categoryId: Types.ObjectId;
  title: string;
  slug: string;
  description: string;
  agenda: string[];
  outcomes: string[];
  prerequisites: string[];
  trainerIds: Types.ObjectId[];
  coordinatorIds: Types.ObjectId[];
  imageFile: string;
  mode: WorkshopMode;
  venue: string;
  onlineMeetingLink: string;
  timezone: string;
  capacity: number;
  reservedCount: number;
  registrationFee: number;
  registrationOpenAt: Date | null;
  registrationCloseAt: Date | null;
  cancellationCutoffAt: Date | null;
  eligibilityPercentage: number;
  status: WorkshopStatus;
  createdBy: Types.ObjectId;
  publishedAt: Date | null;
  completedAt: Date | null;
  cancelledAt: Date | null;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const workshopSchema = new Schema<IWorkshop>(
  {
    categoryId: {
      type: Schema.Types.ObjectId,
      ref: 'Category',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 160,
    },
    slug: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 180,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 5000,
    },
    agenda: {
      type: [String],
      default: [],
    },
    outcomes: {
      type: [String],
      default: [],
    },
    prerequisites: {
      type: [String],
      default: [],
    },
    trainerIds: {
      type: [{ type: Schema.Types.ObjectId, ref: 'User' }],
      default: [],
    },
    coordinatorIds: {
      type: [{ type: Schema.Types.ObjectId, ref: 'User' }],
      default: [],
    },
    imageFile: {
      type: String,
      default: '',
      maxlength: 255,
    },
    mode: {
      type: String,
      enum: WORKSHOP_MODES,
      default: 'offline',
      required: true,
    },
    venue: {
      type: String,
      trim: true,
      default: '',
      maxlength: 300,
    },
    onlineMeetingLink: {
      type: String,
      trim: true,
      default: '',
      maxlength: 500,
      select: false, // Never expose meeting links publicly by default
    },
    timezone: {
      type: String,
      default: 'Asia/Kolkata',
      trim: true,
    },
    capacity: {
      type: Number,
      required: true,
      min: [1, 'Capacity must be at least 1'],
      max: [10000, 'Capacity exceeds limit'],
    },
    reservedCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    registrationFee: {
      type: Number,
      default: 0,
      min: [0, 'Registration fee cannot be negative'],
    },
    registrationOpenAt: {
      type: Date,
      default: null,
    },
    registrationCloseAt: {
      type: Date,
      default: null,
    },
    cancellationCutoffAt: {
      type: Date,
      default: null,
    },
    eligibilityPercentage: {
      type: Number,
      default: 75,
      min: 1,
      max: 100,
    },
    status: {
      type: String,
      enum: WORKSHOP_STATUSES,
      default: 'Draft',
      required: true,
      index: true,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    publishedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    cancelledAt: { type: Date, default: null },
    archivedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: 'workshops',
    toJSON: {
      transform(_doc, ret) {
        const { _id, __v, ...rest } = ret;
        void __v;
        return {
          id: String(_id),
          availableSeats: Math.max(0, Number(rest.capacity ?? 0) - Number(rest.reservedCount ?? 0)),
          ...rest,
        };
      },
    },
  }
);

workshopSchema.index({ slug: 1 }, { unique: true });
workshopSchema.index({ status: 1, categoryId: 1 });
workshopSchema.index({ coordinatorIds: 1 });
workshopSchema.index({ trainerIds: 1 });

export const WorkshopModel = model<IWorkshop>('Workshop', workshopSchema);
