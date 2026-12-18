import mongoose, { Schema, type Document, type Model } from 'mongoose';
import type { ThemePreference } from '@/types/finance';

export interface IUserSettings extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  theme: ThemePreference;
  currency: 'INR';
  locale: 'en-IN';
  timezone: string;
  defaultAccountId?: mongoose.Types.ObjectId | null;
  showPaise: boolean;
  monthlyBudgetPaise?: number | null;
  createdAt: Date;
  updatedAt: Date;
}

const UserSettingsSchema = new Schema<IUserSettings>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    theme: {
      type: String,
      enum: ['dark', 'light', 'system'],
      default: 'dark',
    },
    currency: {
      type: String,
      enum: ['INR'],
      default: 'INR',
    },
    locale: {
      type: String,
      enum: ['en-IN'],
      default: 'en-IN',
    },
    timezone: {
      type: String,
      default: 'Asia/Kolkata',
    },
    defaultAccountId: {
      type: Schema.Types.ObjectId,
      ref: 'Account',
      default: null,
    },
    showPaise: {
      type: Boolean,
      default: true,
    },
    monthlyBudgetPaise: {
      type: Number,
      default: null,
      validate: {
        validator: (v: number | null | undefined) =>
          v === null || v === undefined || (Number.isSafeInteger(v) && v >= 0),
        message: 'monthlyBudgetPaise must be a non-negative integer',
      },
    },
  },
  { timestamps: true },
);

export const UserSettingsModel: Model<IUserSettings> =
  (mongoose.models.UserSettings as Model<IUserSettings>) ||
  mongoose.model<IUserSettings>('UserSettings', UserSettingsSchema);
