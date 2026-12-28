import { Schema, model, Document, Types } from 'mongoose';

export interface ICategory extends Document {
  _id: Types.ObjectId;
  name: string;
  slug: string;
  description: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const categorySchema = new Schema<ICategory>(
  {
    name: {
      type: String,
      required: [true, 'Category name is required'],
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    slug: {
      type: String,
      required: [true, 'Category slug is required'],
      trim: true,
      lowercase: true,
      maxlength: 120,
      match: [/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must be URL-friendly lowercase letters, numbers, and hyphens'],
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: 500,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    collection: 'categories',
    toJSON: {
      transform(_doc, ret) {
        const { _id, __v, ...rest } = ret;
        void __v;
        return { id: String(_id), ...rest };
      },
    },
  }
);

categorySchema.index({ slug: 1 }, { unique: true });
categorySchema.index({ isActive: 1, name: 1 });

export const CategoryModel = model<ICategory>('Category', categorySchema);
