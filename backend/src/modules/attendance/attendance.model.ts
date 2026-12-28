import { Schema, model, Document, Types } from 'mongoose';

export const ATTENDANCE_STATUSES = ['Present', 'Absent', 'Excused'] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

export const ATTENDANCE_METHODS = ['qr', 'manual', 'finalization'] as const;
export type AttendanceMethod = (typeof ATTENDANCE_METHODS)[number];

export interface IAttendance extends Document {
  _id: Types.ObjectId;
  workshopId: Types.ObjectId;
  sessionId: Types.ObjectId;
  registrationId: Types.ObjectId;
  studentId: Types.ObjectId;
  status: AttendanceStatus;
  method: AttendanceMethod;
  markedBy: Types.ObjectId;
  markedAt: Date;
  correctedReason: string;
  correctedBy: Types.ObjectId | null;
  correctedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const attendanceSchema = new Schema<IAttendance>(
  {
    workshopId: {
      type: Schema.Types.ObjectId,
      ref: 'Workshop',
      required: true,
      index: true,
    },
    sessionId: {
      type: Schema.Types.ObjectId,
      ref: 'Session',
      required: true,
      index: true,
    },
    registrationId: {
      type: Schema.Types.ObjectId,
      ref: 'Registration',
      required: true,
      index: true,
    },
    studentId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ATTENDANCE_STATUSES,
      required: true,
    },
    method: {
      type: String,
      enum: ATTENDANCE_METHODS,
      required: true,
    },
    markedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    markedAt: {
      type: Date,
      default: () => new Date(),
    },
    correctedReason: { type: String, default: '', maxlength: 500 },
    correctedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    correctedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: 'attendance',
    toJSON: {
      transform(_doc, ret) {
        const { _id, __v, ...rest } = ret;
        void __v;
        return { id: String(_id), ...rest };
      },
    },
  }
);

// Prevent duplicate attendance records for the same registration in the same session.
attendanceSchema.index({ sessionId: 1, registrationId: 1 }, { unique: true });

export const AttendanceModel = model<IAttendance>('Attendance', attendanceSchema);
