import mongoose, { Schema, type Document, type Model } from 'mongoose';
import type { TransactionType } from '@/types/finance';

export interface ITransaction extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  type: TransactionType;
  amountPaise: number;
  date: Date;
  accountId: mongoose.Types.ObjectId;
  toAccountId?: mongoose.Types.ObjectId | null;
  categoryId?: mongoose.Types.ObjectId | null;
  personId?: mongoose.Types.ObjectId | null;
  obligationId?: mongoose.Types.ObjectId | null;
  loanId?: mongoose.Types.ObjectId | null;
  installmentId?: mongoose.Types.ObjectId | null;
  principalComponentPaise?: number | null;
  interestComponentPaise?: number | null;
  importFingerprint?: string;
  description: string;
  notes?: string;
  isReversed: boolean;
  reversedByTransactionId?: mongoose.Types.ObjectId | null;
  reversesTransactionId?: mongoose.Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const TransactionSchema = new Schema<ITransaction>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: [
        'expense',
        'income',
        'transfer',
        'money_lent',
        'money_borrowed',
        'repayment_received',
        'repayment_paid',
        'emi_payment',
        'adjustment',
      ],
      required: true,
    },
    amountPaise: {
      type: Number,
      required: true,
      validate: {
        validator: function (this: ITransaction, v: number) {
          if (!Number.isSafeInteger(v)) return false;
          if (this.type === 'adjustment') return v !== 0;
          return v > 0;
        },
        message: 'amountPaise must be a valid non-zero safe integer (positive except adjustments)',
      },
    },
    date: {
      type: Date,
      required: true,
    },
    accountId: {
      type: Schema.Types.ObjectId,
      ref: 'Account',
      required: true,
    },
    toAccountId: {
      type: Schema.Types.ObjectId,
      ref: 'Account',
      default: null,
    },
    categoryId: {
      type: Schema.Types.ObjectId,
      ref: 'Category',
      default: null,
    },
    personId: {
      type: Schema.Types.ObjectId,
      ref: 'Person',
      default: null,
    },
    obligationId: {
      type: Schema.Types.ObjectId,
      ref: 'Obligation',
      default: null,
    },
    loanId: {
      type: Schema.Types.ObjectId,
      ref: 'Loan',
      default: null,
    },
    installmentId: {
      type: Schema.Types.ObjectId,
      ref: 'LoanInstallment',
      default: null,
    },
    principalComponentPaise: {
      type: Number,
      default: null,
    },
    interestComponentPaise: {
      type: Number,
      default: null,
    },
    importFingerprint: { type: String, maxlength: 64 },
    description: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 200,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 1000,
    },
    isReversed: {
      type: Boolean,
      default: false,
    },
    reversedByTransactionId: {
      type: Schema.Types.ObjectId,
      ref: 'Transaction',
      default: null,
    },
    reversesTransactionId: {
      type: Schema.Types.ObjectId,
      ref: 'Transaction',
      default: null,
    },
  },
  { timestamps: true },
);

TransactionSchema.index({ userId: 1, importFingerprint: 1 }, { unique: true, partialFilterExpression: { importFingerprint: { $type: 'string' } } });
TransactionSchema.index({ userId: 1, date: -1, createdAt: -1 });
TransactionSchema.index({ userId: 1, type: 1, date: -1 });
TransactionSchema.index({ userId: 1, categoryId: 1, date: -1 });
TransactionSchema.index({ userId: 1, accountId: 1, date: -1 });
TransactionSchema.index({ userId: 1, personId: 1, date: -1 });
TransactionSchema.index({ userId: 1, loanId: 1, date: -1 });

export const TransactionModel: Model<ITransaction> =
  (mongoose.models.Transaction as Model<ITransaction>) ||
  mongoose.model<ITransaction>('Transaction', TransactionSchema);
