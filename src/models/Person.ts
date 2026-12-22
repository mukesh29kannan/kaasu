import mongoose, { Schema, type Document, type Model } from 'mongoose';

export interface IPerson extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  name: string;
  phone?: string;
  email?: string;
  description?: string;
  notes?: string;
  lastRemindedAt?: number;
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const PersonSchema = new Schema<IPerson>(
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
      maxlength: 100,
    },
    phone: {
      type: String,
      trim: true,
      maxlength: 25,
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      maxlength: 160,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 200,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 1000,
    },
    lastRemindedAt: { type: Number, default: 0 },
    isArchived: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true },
);

PersonSchema.index({ userId: 1, name: 1 });
PersonSchema.index({ userId: 1, isArchived: 1 });

export const PersonModel: Model<IPerson> =
  (mongoose.models.Person as Model<IPerson>) || mongoose.model<IPerson>('Person', PersonSchema);
