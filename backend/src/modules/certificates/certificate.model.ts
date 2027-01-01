import { Schema, model, Document, Types } from 'mongoose';

export const CERTIFICATE_STATUSES = [
  'PendingApproval',
  'Issued',
  'Failed',
  'Rejected',
  'Revoked',
] as const;
export type CertificateStatus = (typeof CERTIFICATE_STATUSES)[number];

export interface ICertificate extends Document {
  _id: Types.ObjectId;
  certificateId: string;
  verificationToken: string;
  workshopId: Types.ObjectId;
  registrationId: Types.ObjectId;
  studentId: Types.ObjectId;
  studentNameSnapshot: string;
  workshopTitleSnapshot: string;
  attendancePercentageSnapshot: number;
  consentToDisplayName: boolean;
  status: CertificateStatus;
  pdfFile: string;
  issuedAt: Date | null;
  issuedBy: Types.ObjectId | null;
  submittedBy: Types.ObjectId | null;
  submittedAt: Date | null;
  revokedAt: Date | null;
  revokedBy: Types.ObjectId | null;
  revokeReason: string;
  generationAttempts: number;
  lastError: string;
  createdAt: Date;
  updatedAt: Date;
}

const certificateSchema = new Schema<ICertificate>(
  {
    certificateId: { type: String, required: true, trim: true },
    verificationToken: { type: String, required: true, trim: true },
    workshopId: { type: Schema.Types.ObjectId, ref: 'Workshop', required: true, index: true },
    registrationId: { type: Schema.Types.ObjectId, ref: 'Registration', required: true },
    studentId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    studentNameSnapshot: { type: String, required: true, trim: true },
    workshopTitleSnapshot: { type: String, required: true, trim: true },
    attendancePercentageSnapshot: { type: Number, required: true },
    consentToDisplayName: { type: Boolean, default: false },
    status: {
      type: String,
      enum: CERTIFICATE_STATUSES,
      default: 'Issued',
      required: true,
      index: true,
    },
    pdfFile: { type: String, default: '' },
    issuedAt: { type: Date, default: null },
    issuedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    submittedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    submittedAt: { type: Date, default: null },
    revokedAt: { type: Date, default: null },
    revokedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    revokeReason: { type: String, default: '', maxlength: 500 },
    generationAttempts: { type: Number, default: 0 },
    lastError: { type: String, default: '', maxlength: 500 },
  },
  {
    timestamps: true,
    collection: 'certificates',
    toJSON: {
      transform(_doc, ret) {
        const { _id, __v, ...rest } = ret;
        void __v;
        return { id: String(_id), ...rest };
      },
    },
  }
);

certificateSchema.index({ certificateId: 1 }, { unique: true });
certificateSchema.index({ verificationToken: 1 }, { unique: true });
// Prevent duplicate certificates for the same registration.
certificateSchema.index({ registrationId: 1 }, { unique: true });

export const CertificateModel = model<ICertificate>('Certificate', certificateSchema);
