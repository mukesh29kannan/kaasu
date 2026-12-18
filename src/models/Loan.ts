import mongoose, { Schema, type Document, type Model } from 'mongoose';
import type { InterestType, LoanStatus, LoanType } from '@/types/finance';

export interface ILoan extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  lender: string;
  name: string;
  loanType: LoanType;
  principalPaise: number;
  interestRatePercent?: number | null;
  interestType: InterestType;
  startDate: Date;
  tenureMonths?: number | null;
  emiAmountPaise?: number | null;
  emiDueDay?: number | null;
  firstEmiDate?: Date | null;
  outstandingPrincipalPaise?: number | null;
  totalPaidPaise: number;
  notes?: string;
  status: LoanStatus;
  scheduleAssumptionNote?: string;
  createdAt: Date;
  updatedAt: Date;
}

const LoanSchema = new Schema<ILoan>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    lender: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    loanType: {
      type: String,
      enum: ['personal', 'home', 'vehicle', 'education', 'credit_card_emi', 'other'],
      required: true,
      default: 'personal',
    },
    principalPaise: {
      type: Number,
      required: true,
      validate: {
        validator: (v: number) => Number.isSafeInteger(v) && v > 0,
        message: 'principalPaise must be a positive integer',
      },
    },
    interestRatePercent: {
      type: Number,
      default: null,
      min: 0,
      max: 100,
    },
    interestType: {
      type: String,
      enum: ['reducing', 'flat', 'unknown'],
      required: true,
      default: 'unknown',
    },
    startDate: {
      type: Date,
      required: true,
    },
    tenureMonths: {
      type: Number,
      default: null,
      validate: {
        validator: (v: number | null | undefined) =>
          v === null || v === undefined || (Number.isInteger(v) && v > 0 && v <= 600),
        message: 'tenureMonths must be between 1 and 600',
      },
    },
    emiAmountPaise: {
      type: Number,
      default: null,
      validate: {
        validator: (v: number | null | undefined) =>
          v === null || v === undefined || (Number.isSafeInteger(v) && v > 0),
        message: 'emiAmountPaise must be a positive integer',
      },
    },
    emiDueDay: {
      type: Number,
      default: null,
      min: 1,
      max: 31,
    },
    firstEmiDate: {
      type: Date,
      default: null,
    },
    outstandingPrincipalPaise: {
      type: Number,
      default: null,
      validate: {
        validator: (v: number | null | undefined) =>
          v === null || v === undefined || (Number.isSafeInteger(v) && v >= 0),
        message: 'outstandingPrincipalPaise must be a non-negative integer',
      },
    },
    totalPaidPaise: {
      type: Number,
      required: true,
      default: 0,
      validate: {
        validator: (v: number) => Number.isSafeInteger(v) && v >= 0,
        message: 'totalPaidPaise must be a non-negative integer',
      },
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 1000,
    },
    status: {
      type: String,
      enum: ['active', 'closed', 'defaulted'],
      required: true,
      default: 'active',
    },
    scheduleAssumptionNote: {
      type: String,
      trim: true,
      maxlength: 500,
    },
  },
  { timestamps: true },
);

LoanSchema.index({ userId: 1, status: 1, createdAt: -1 });

export const LoanModel: Model<ILoan> =
  (mongoose.models.Loan as Model<ILoan>) || mongoose.model<ILoan>('Loan', LoanSchema);
