import mongoose, { Schema, type Document, type Model } from 'mongoose';
import type { ObligationDirection } from '@/types/finance';

export interface IRepayment extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  obligationId: mongoose.Types.ObjectId;
  direction: ObligationDirection;
  personId: mongoose.Types.ObjectId;
  accountId: mongoose.Types.ObjectId;
  amountPaise: number;
  date: Date;
  notes?: string;
  transactionId: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const RepaymentSchema = new Schema<IRepayment>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    obligationId: {
      type: Schema.Types.ObjectId,
      ref: 'Obligation',
      required: true,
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
    amountPaise: {
      type: Number,
      required: true,
      validate: {
        validator: (v: number) => Number.isSafeInteger(v) && v > 0,
        message: 'amountPaise must be a positive integer',
      },
    },
    date: {
      type: Date,
      required: true,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 1000,
    },
    transactionId: {
      type: Schema.Types.ObjectId,
      ref: 'Transaction',
      required: true,
    },
  },
  { timestamps: true },
);

RepaymentSchema.index({ userId: 1, obligationId: 1, date: -1 });
RepaymentSchema.index({ userId: 1, personId: 1, date: -1 });

export const RepaymentModel: Model<IRepayment> =
  (mongoose.models.Repayment as Model<IRepayment>) ||
  mongoose.model<IRepayment>('Repayment', RepaymentSchema);
