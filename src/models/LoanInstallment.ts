import mongoose, { Schema, type Document, type Model } from 'mongoose';
import type { InstallmentStatus } from '@/types/finance';

export interface ILoanInstallment extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  loanId: mongoose.Types.ObjectId;
  installmentNumber: number;
  dueDate: Date;
  scheduledAmountPaise: number;
  principalComponentPaise?: number | null;
  interestComponentPaise?: number | null;
  paidAmountPaise: number;
  remainingAmountPaise: number;
  status: InstallmentStatus;
  paidAt?: Date | null;
  transactionIds: mongoose.Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

const LoanInstallmentSchema = new Schema<ILoanInstallment>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    loanId: {
      type: Schema.Types.ObjectId,
      ref: 'Loan',
      required: true,
    },
    installmentNumber: {
      type: Number,
      required: true,
      min: 1,
    },
    dueDate: {
      type: Date,
      required: true,
    },
    scheduledAmountPaise: {
      type: Number,
      required: true,
      validate: {
        validator: (v: number) => Number.isSafeInteger(v) && v > 0,
        message: 'scheduledAmountPaise must be a positive integer',
      },
    },
    principalComponentPaise: {
      type: Number,
      default: null,
      validate: {
        validator: (v: number | null | undefined) =>
          v === null || v === undefined || (Number.isSafeInteger(v) && v >= 0),
        message: 'principalComponentPaise must be a non-negative integer',
      },
    },
    interestComponentPaise: {
      type: Number,
      default: null,
      validate: {
        validator: (v: number | null | undefined) =>
          v === null || v === undefined || (Number.isSafeInteger(v) && v >= 0),
        message: 'interestComponentPaise must be a non-negative integer',
      },
    },
    paidAmountPaise: {
      type: Number,
      required: true,
      default: 0,
      validate: {
        validator: (v: number) => Number.isSafeInteger(v) && v >= 0,
        message: 'paidAmountPaise must be a non-negative integer',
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
    status: {
      type: String,
      enum: ['upcoming', 'due', 'overdue', 'partially_paid', 'paid'],
      required: true,
      default: 'upcoming',
    },
    paidAt: {
      type: Date,
      default: null,
    },
    transactionIds: {
      type: [Schema.Types.ObjectId],
      ref: 'Transaction',
      default: [],
    },
  },
  { timestamps: true },
);

// Prevent duplicate EMI installments per loan
LoanInstallmentSchema.index({ userId: 1, loanId: 1, installmentNumber: 1 }, { unique: true });
LoanInstallmentSchema.index({ userId: 1, dueDate: 1, status: 1 });

export const LoanInstallmentModel: Model<ILoanInstallment> =
  (mongoose.models.LoanInstallment as Model<ILoanInstallment>) ||
  mongoose.model<ILoanInstallment>('LoanInstallment', LoanInstallmentSchema);
