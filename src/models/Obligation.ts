import mongoose, { Schema, type Document, type Model } from 'mongoose';
import type { ObligationDirection, ObligationStatus } from '@/types/finance';

export interface IObligation extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  direction: ObligationDirection;
  personId: mongoose.Types.ObjectId;
  accountId: mongoose.Types.ObjectId;
  originalAmountPaise: number;
  repaidAmountPaise: number;
  remainingAmountPaise: number;
  date: Date;
  expectedRepaymentDate?: Date | null;
  status: ObligationStatus;
  notes?: string;
  transactionId?: mongoose.Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const ObligationSchema = new Schema<IObligation>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    direction: {
      type: String,
      enum: ['lent', 'borrowed'],
      required: true,
    },
    personId: {
      type: Schema.Types.ObjectId,
      ref: 'Person',
      required: true,
    },
    accountId: {
      type: Schema.Types.ObjectId,
      ref: 'Account',
      required: true,
    },
    originalAmountPaise: {
      type: Number,
      required: true,
      validate: {
        validator: (v: number) => Number.isSafeInteger(v) && v > 0,
        message: 'originalAmountPaise must be a positive integer',
      },
    },
    repaidAmountPaise: {
      type: Number,
      required: true,
      default: 0,
      validate: {
        validator: (v: number) => Number.isSafeInteger(v) && v >= 0,
        message: 'repaidAmountPaise must be a non-negative integer',
      },
    },
    remainingAmountPaise: {
      type: Number,
      required: true,
      validate: {
        validator: (v: number) => Number.isSafeInteger(v) && v >= 0,
        message: 'remainingAmountPaise must be a non-negative integer',
      },
    },
    date: {
      type: Date,
      required: true,
    },
    expectedRepaymentDate: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: ['active', 'partially_repaid', 'settled', 'overdue'],
      required: true,
      default: 'active',
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 1000,
    },
    transactionId: {
      type: Schema.Types.ObjectId,
      ref: 'Transaction',
      default: null,
    },
  },
  { timestamps: true },
);

ObligationSchema.index({ userId: 1, direction: 1, status: 1, date: -1 });
ObligationSchema.index({ userId: 1, personId: 1, direction: 1, date: -1 });
ObligationSchema.index({ userId: 1, expectedRepaymentDate: 1 });

export const ObligationModel: Model<IObligation> =
  (mongoose.models.Obligation as Model<IObligation>) ||
  mongoose.model<IObligation>('Obligation', ObligationSchema);
