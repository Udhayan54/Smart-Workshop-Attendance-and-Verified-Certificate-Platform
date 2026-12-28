import { Schema, model, Document, Types } from 'mongoose';

export interface ISettings extends Document {
  _id: Types.ObjectId;
  key: string;
  defaultEligibilityPercentage: number;
  cancellationPolicyText: string;
  defaultCancellationHoursBefore: number;
  certificateTemplate: {
    issuerName: string;
    heading: string;
    footerText: string;
    signatoryTitle: string;
  };
  notificationSettings: {
    emailEnabled: boolean;
    remindersEnabled: boolean;
  };
  updatedBy: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const settingsSchema = new Schema<ISettings>(
  {
    key: { type: String, default: 'global', unique: true },
    defaultEligibilityPercentage: { type: Number, default: 75, min: 1, max: 100 },
    cancellationPolicyText: {
      type: String,
      default: 'Registrations may be cancelled before the workshop cancellation cutoff.',
      maxlength: 2000,
    },
    defaultCancellationHoursBefore: { type: Number, default: 24, min: 0, max: 720 },
    certificateTemplate: {
      issuerName: { type: String, default: 'Smart Workshop Platform', maxlength: 150 },
      heading: { type: String, default: 'Certificate of Participation', maxlength: 150 },
      footerText: {
        type: String,
        default: 'Verify this certificate using the embedded QR code or certificate ID.',
        maxlength: 300,
      },
      signatoryTitle: { type: String, default: 'Program Administrator', maxlength: 120 },
    },
    notificationSettings: {
      emailEnabled: { type: Boolean, default: true },
      remindersEnabled: { type: Boolean, default: true },
    },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  {
    timestamps: true,
    collection: 'settings',
    toJSON: {
      transform(_doc, ret) {
        const { _id, __v, ...rest } = ret;
        void __v;
        return { id: String(_id), ...rest };
      },
    },
  }
);

export const SettingsModel = model<ISettings>('Settings', settingsSchema);

export async function getOrCreateSettings(): Promise<ISettings> {
  const existing = await SettingsModel.findOne({ key: 'global' });
  if (existing) return existing;
  return SettingsModel.create({ key: 'global' });
}
