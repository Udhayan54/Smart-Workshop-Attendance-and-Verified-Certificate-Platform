import { Schema, model, Document, Types } from 'mongoose';

export const USER_ROLES = [
  'Student',
  'Trainer',
  'Coordinator',
  'Administrator',
] as const;

export type UserRole = (typeof USER_ROLES)[number];

export const USER_STATUSES = ['active', 'inactive', 'suspended'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export interface IUser extends Document {
  _id: Types.ObjectId;
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  phone: string;
  institution: string;
  department: string;
  status: UserStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  phone: string;
  institution: string;
  department: string;
  status: UserStatus;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [100, 'Name must be at most 100 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      trim: true,
      lowercase: true,
      maxlength: [254, 'Email must be at most 254 characters'],
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please provide a valid email address'],
    },
    passwordHash: {
      type: String,
      required: [true, 'Password hash is required'],
      select: false,
    },
    role: {
      type: String,
      enum: USER_ROLES,
      default: 'Student',
      required: true,
    },
    phone: {
      type: String,
      trim: true,
      default: '',
      maxlength: [30, 'Phone number must be at most 30 characters'],
    },
    institution: {
      type: String,
      trim: true,
      default: '',
      maxlength: [150, 'Institution must be at most 150 characters'],
    },
    department: {
      type: String,
      trim: true,
      default: '',
      maxlength: [120, 'Department must be at most 120 characters'],
    },
    status: {
      type: String,
      enum: USER_STATUSES,
      default: 'active',
      required: true,
    },
  },
  {
    timestamps: true,
    collection: 'users',
    toJSON: {
      transform(_doc, ret) {
        const { _id, __v, passwordHash, ...rest } = ret;
        void __v;
        void passwordHash;
        return {
          id: String(_id),
          ...rest,
        };
      },
    },
  }
);

userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ role: 1, status: 1 });

export function toPublicUser(user: IUser): PublicUser {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    phone: user.phone,
    institution: user.institution,
    department: user.department,
    status: user.status,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export const UserModel = model<IUser>('User', userSchema);
