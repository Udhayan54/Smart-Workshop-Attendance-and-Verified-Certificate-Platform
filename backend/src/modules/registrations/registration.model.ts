import { Schema, model, Document, Types } from 'mongoose';

export const REGISTRATION_STATUSES = ['Confirmed', 'Cancelled'] as const;
export type RegistrationStatus = (typeof REGISTRATION_STATUSES)[number];

export const EMAIL_STATUSES = ['pending', 'sent', 'failed'] as const;
export type EmailStatus = (typeof EMAIL_STATUSES)[number];

export interface IRegistration extends Document {
  _id: Types.ObjectId;
  workshopId: Types.ObjectId;
  studentId: Types.ObjectId;
  registrationRef: string;
  ticketToken: string;
  status: RegistrationStatus;
  seatReleased: boolean;
  cancelledAt: Date | null;
  cancelReason: string;
  cancelledBy: Types.ObjectId | null;
  emailStatus: EmailStatus;
  emailAttempts: number;
  emailLastError: string;
  emailSentAt: Date | null;
  certificateConsent: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const registrationSchema = new Schema<IRegistration>(
  {
    workshopId: {
      type: Schema.Types.ObjectId,
      ref: 'Workshop',
      required: true,
      index: true,
    },
    studentId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    registrationRef: {
      type: String,
      required: true,
      trim: true,
    },
    ticketToken: {
      type: String,
      required: true,
      trim: true,
    },
    status: {
      type: String,
      enum: REGISTRATION_STATUSES,
      default: 'Confirmed',
      required: true,
      index: true,
    },
    seatReleased: {
      type: Boolean,
      default: false,
    },
    cancelledAt: { type: Date, default: null },
    cancelReason: { type: String, default: '', maxlength: 500 },
    cancelledBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    emailStatus: {
      type: String,
      enum: EMAIL_STATUSES,
      default: 'pending',
    },
    emailAttempts: {
      type: Number,
      default: 0,
      min: 0,
    },
    emailLastError: {
      type: String,
      default: '',
      maxlength: 500,
    },
    emailSentAt: { type: Date, default: null },
    certificateConsent: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
    collection: 'registrations',
    toJSON: {
      transform(_doc, ret) {
        const { _id, __v, ...rest } = ret;
        void __v;
        return { id: String(_id), ...rest };
      },
    },
  }
);

registrationSchema.index({ registrationRef: 1 }, { unique: true });
registrationSchema.index({ ticketToken: 1 }, { unique: true });
// Only one active (Confirmed) registration per student per workshop; allows re-registration after cancellation.
registrationSchema.index(
  { workshopId: 1, studentId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: 'Confirmed' },
  }
);

export const RegistrationModel = model<IRegistration>('Registration', registrationSchema);
