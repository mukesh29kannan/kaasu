import mongoose, { Schema, type Document, type Model } from 'mongoose';
import type { AccountType } from '@/types/finance';

export interface IAccount extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  name: string;
  type: AccountType;
  openingBalancePaise: number;
  currentBalancePaise: number;
  currency: 'INR';
  institution?: string;
  last4?: string;
  creditLimitPaise?: number | null;
  billingDay?: number | null;
  dueDay?: number | null;
  statement?: {
    statementDate: string;
    dueDate: string;
    remainingPaise: number;
    recordedAt: Date;
    balanceAtRecordingPaise: number;
  } | null;
  isDefault: boolean;
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const AccountSchema = new Schema<IAccount>(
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
      maxlength: 80,
    },
    type: {
      type: String,
      enum: ['bank', 'cash', 'upi', 'wallet', 'credit_card', 'investment'],
      required: true,
      default: 'bank',
    },
    openingBalancePaise: {
      type: Number,
      required: true,
      default: 0,
      validate: {
        validator: Number.isSafeInteger,
        message: 'openingBalancePaise must be a safe integer',
      },
    },
    currentBalancePaise: {
      type: Number,
      required: true,
      default: 0,
      validate: {
        validator: Number.isSafeInteger,
        message: 'currentBalancePaise must be a safe integer',
      },
    },
    currency: {
      type: String,
      enum: ['INR'],
      default: 'INR',
      required: true,
    },
    institution: {
      type: String,
      trim: true,
      maxlength: 80,
    },
    last4: {
      type: String,
      trim: true,
      maxlength: 4,
    },
    creditLimitPaise: {
      type: Number,
      default: null,
      validate: {
        validator: (v: number | null | undefined) =>
          v === null || v === undefined || (Number.isSafeInteger(v) && v >= 0),
        message: 'creditLimitPaise must be a non-negative safe integer',
      },
    },
    billingDay: {
      type: Number,
      default: null,
      validate: {
        validator: (v: number | null | undefined) =>
          v === null || v === undefined || (Number.isInteger(v) && v >= 1 && v <= 31),
        message: 'billingDay must be between 1 and 31',
      },
    },
    dueDay: {
      type: Number,
      default: null,
      validate: {
        validator: (v: number | null | undefined) =>
          v === null || v === undefined || (Number.isInteger(v) && v >= 1 && v <= 31),
        message: 'dueDay must be between 1 and 31',
      },
    },
    statement: {
      type: new Schema(
        {
          statementDate: { type: String, required: true },
          dueDate: { type: String, required: true },
          remainingPaise: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
          recordedAt: { type: Date, required: true },
          balanceAtRecordingPaise: { type: Number, required: true, validate: Number.isSafeInteger },
        },
        { _id: false },
      ),
      default: null,
    },
    isDefault: {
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

AccountSchema.index({ userId: 1, isArchived: 1 });
AccountSchema.index(
  { userId: 1, name: 1 },
  { unique: true, partialFilterExpression: { isArchived: false } },
);

export const AccountModel: Model<IAccount> =
  (mongoose.models.Account as Model<IAccount>) ||
  mongoose.model<IAccount>('Account', AccountSchema);
