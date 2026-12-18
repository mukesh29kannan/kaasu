import mongoose, { Schema, type Document, type Model } from 'mongoose';
import type { CategoryKind } from '@/types/finance';

export interface ICategory extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  name: string;
  kind: CategoryKind;
  color: string;
  icon: string;
  isSystem: boolean;
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const CategorySchema = new Schema<ICategory>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 60,
    },
    kind: {
      type: String,
      enum: ['expense', 'income'],
      required: true,
    },
    color: {
      type: String,
      default: '#D4AF6A',
      trim: true,
    },
    icon: {
      type: String,
      default: 'tag',
      trim: true,
    },
    isSystem: {
      type: Boolean,
      default: false,
    },
    isArchived: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true },
);

CategorySchema.index({ userId: 1, kind: 1, name: 1 }, { unique: true });
CategorySchema.index({ userId: 1, kind: 1, isArchived: 1 });

export const CategoryModel: Model<ICategory> =
  (mongoose.models.Category as Model<ICategory>) ||
  mongoose.model<ICategory>('Category', CategorySchema);
