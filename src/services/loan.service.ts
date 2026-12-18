import { changeAccountBalance } from './balance.service';
import { dbAll } from '@/lib/db/mongoose';
import mongoose from 'mongoose';
import { LoanModel } from '@/models/Loan';
import { LoanInstallmentModel } from '@/models/LoanInstallment';
import { AccountModel } from '@/models/Account';
import { TransactionModel } from '@/models/Transaction';
import { connectDB, withDbTransaction } from '@/lib/db/mongoose';
import { AppError, ConflictError, NotFoundError } from '@/lib/db/errors';
import { addPaise, parseRupeesToPaise, subtractPaise } from '@/lib/money/paise';
import {
  applyInstallmentPaymentCalculation,
  computeInstallmentStatus,
  generateEmiSchedule,
} from '@/lib/money/loans';
import { parseDateInputIST, toZonedDate } from '@/lib/utils/date';
import { recordAuditLog } from './audit.service';
import { listTransactions } from './transaction.service';
import type {
  InterestType,
  LoanDTO,
  LoanInstallmentDTO,
  LoanType,
  TransactionDTO,
} from '@/types/finance';

function serializeLoan(doc: {
  _id: mongoose.Types.ObjectId;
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
  status: 'active' | 'closed' | 'defaulted';
  scheduleAssumptionNote?: string;
  createdAt: Date;
  updatedAt: Date;
}): LoanDTO {
  return {
    id: doc._id.toString(),
    lender: doc.lender,
    name: doc.name,
    loanType: doc.loanType,
    principalPaise: doc.principalPaise,
    interestRatePercent: doc.interestRatePercent ?? null,
    interestType: doc.interestType,
    startDate: doc.startDate.toISOString(),
    tenureMonths: doc.tenureMonths ?? null,
    emiAmountPaise: doc.emiAmountPaise ?? null,
    emiDueDay: doc.emiDueDay ?? null,
    firstEmiDate: doc.firstEmiDate?.toISOString() ?? null,
    outstandingPrincipalPaise: doc.outstandingPrincipalPaise ?? null,
    totalPaidPaise: doc.totalPaidPaise,
    notes: doc.notes,
    status: doc.status,
    scheduleAssumptionNote: doc.scheduleAssumptionNote,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

function serializeInstallment(
  doc: {
    _id: mongoose.Types.ObjectId;
    loanId: mongoose.Types.ObjectId;
    installmentNumber: number;
    dueDate: Date;
    scheduledAmountPaise: number;
    principalComponentPaise?: number | null;
    interestComponentPaise?: number | null;
    paidAmountPaise: number;
    remainingAmountPaise: number;
    paidAt?: Date | null;
  },
  now: Date,
  loanMeta?: { name: string; lender: string; status?: string },
): LoanInstallmentDTO {
  return {
    id: doc._id.toString(),
    loanId: doc.loanId.toString(),
    loanName: loanMeta?.name,
    lender: loanMeta?.lender,
    installmentNumber: doc.installmentNumber,
    dueDate: doc.dueDate.toISOString(),
    scheduledAmountPaise: doc.scheduledAmountPaise,
    principalComponentPaise: doc.principalComponentPaise ?? null,
    interestComponentPaise: doc.interestComponentPaise ?? null,
    paidAmountPaise: doc.paidAmountPaise,
    remainingAmountPaise: doc.remainingAmountPaise,
    // Always compute live status against current date — never auto-mark paid!
    status:
      loanMeta?.status === 'closed' && doc.paidAmountPaise < doc.scheduledAmountPaise
        ? 'cancelled'
        : computeInstallmentStatus(doc.scheduledAmountPaise, doc.paidAmountPaise, doc.dueDate, now),
    paidAt: doc.paidAt?.toISOString() ?? null,
  };
}

export interface LoansOverviewDTO {
  loans: LoanDTO[];
  summary: {
    activeLoanCount: number;
    monthlyEmiObligationPaise: number;
    upcomingCount: number;
    overdueCount: number;
    paidCount: number;
    totalKnownOutstandingPaise: number | null;
    hasUnknownPrincipal: boolean;
  };
  upcomingEmis: LoanInstallmentDTO[];
  overdueEmis: LoanInstallmentDTO[];
}

export async function listLoansWithOverview(
  userId: string,
  now: Date = new Date(),
): Promise<LoansOverviewDTO> {
  await connectDB();
  const userObjId = new mongoose.Types.ObjectId(userId);

  const [loanDocs, installmentDocs] = await dbAll([
    () => LoanModel.find({ userId: userObjId }).sort({ status: 1, createdAt: -1 }).lean(),
    () => LoanInstallmentModel.find({ userId: userObjId }).sort({ dueDate: 1 }).lean(),
  ]);

  const loans = loanDocs.map((l) => serializeLoan(l));
  const loanMap = new Map(
    loans.map((l) => [l.id, { name: l.name, lender: l.lender, status: l.status }]),
  );

  const installments = installmentDocs.map((inst) =>
    serializeInstallment(inst, now, loanMap.get(inst.loanId.toString())),
  );

  const activeLoans = loans.filter((l) => l.status === 'active');
  let monthlyEmiObligationPaise = 0;
  let knownPrincipalSum = 0;
  let hasKnownPrincipal = false;
  let hasUnknownPrincipal = false;

  for (const l of activeLoans) {
    if (typeof l.emiAmountPaise === 'number' && l.emiAmountPaise > 0) {
      monthlyEmiObligationPaise = addPaise(monthlyEmiObligationPaise, l.emiAmountPaise);
    }
    if (typeof l.outstandingPrincipalPaise === 'number') {
      knownPrincipalSum = addPaise(knownPrincipalSum, l.outstandingPrincipalPaise);
      hasKnownPrincipal = true;
    } else {
      hasUnknownPrincipal = true;
    }
  }

  const overdueEmis = installments.filter((i) => i.status === 'overdue');
  const upcomingEmis = installments
    .filter((i) => i.status === 'due' || i.status === 'upcoming' || i.status === 'partially_paid')
    .slice(0, 12);
  const paidCount = installments.filter((i) => i.status === 'paid').length;

  return {
    loans,
    summary: {
      activeLoanCount: activeLoans.length,
      monthlyEmiObligationPaise,
      upcomingCount: upcomingEmis.length,
      overdueCount: overdueEmis.length,
      paidCount,
      totalKnownOutstandingPaise: hasKnownPrincipal ? knownPrincipalSum : null,
      hasUnknownPrincipal,
    },
    upcomingEmis,
    overdueEmis,
  };
}

export interface LoanDetailDTO {
  loan: LoanDTO;
  installments: LoanInstallmentDTO[];
  payments: TransactionDTO[];
  paymentTotal: number;
}

export async function getLoanDetail(
  userId: string,
  loanId: string,
  now: Date = new Date(),
): Promise<LoanDetailDTO> {
  await connectDB();
  if (!mongoose.isValidObjectId(loanId)) {
    throw new NotFoundError('Loan not found');
  }
  const userObjId = new mongoose.Types.ObjectId(userId);
  const loanObjId = new mongoose.Types.ObjectId(loanId);

  const loanDoc = await LoanModel.findOne({ _id: loanObjId, userId: userObjId }).lean();
  if (!loanDoc) throw new NotFoundError('Loan not found');

  const [installmentDocs, txPage] = await dbAll([
    () =>
      LoanInstallmentModel.find({ userId: userObjId, loanId: loanObjId })
        .sort({ installmentNumber: 1 })
        .lean(),
    () => listTransactions(userId, { loanId, limit: 100 }),
  ]);

  const loan = serializeLoan(loanDoc);
  const installments = installmentDocs.map((i) =>
    serializeInstallment(i, now, { name: loan.name, lender: loan.lender, status: loan.status }),
  );

  return {
    loan,
    installments,
    payments: txPage.items,
    paymentTotal: txPage.total,
  };
}

export interface CreateLoanInput {
  lender: string;
  name: string;
  loanType: LoanType;
  principalRupees: string;
  interestRatePercent?: number | null;
  interestType: InterestType;
  startDate: string;
  tenureMonths?: number | null;
  emiAmountRupees?: string | null;
  emiDueDay?: number | null;
  firstEmiDate?: string | null;
  outstandingPrincipalRupees?: string | null;
  notes?: string;
}

export async function createLoan(userId: string, input: CreateLoanInput): Promise<LoanDetailDTO> {
  const userObjId = new mongoose.Types.ObjectId(userId);
  const principalPaise = parseRupeesToPaise(input.principalRupees);
  const emiInputPaise = input.emiAmountRupees ? parseRupeesToPaise(input.emiAmountRupees) : null;
  const startDate = parseDateInputIST(input.startDate);
  const firstEmiDate = input.firstEmiDate ? parseDateInputIST(input.firstEmiDate) : null;

  const schedule = generateEmiSchedule({
    principalPaise,
    interestRatePercent: input.interestRatePercent ?? null,
    interestType: input.interestType,
    tenureMonths: input.tenureMonths ?? null,
    emiAmountPaise: emiInputPaise,
    firstEmiDate,
  });

  // Track outstandingPrincipalPaise ONLY if user explicitly provided it OR full amortization is known
  let outstandingPrincipalPaise: number | null = null;
  if (input.outstandingPrincipalRupees) {
    outstandingPrincipalPaise = parseRupeesToPaise(input.outstandingPrincipalRupees, {
      allowZero: true,
    });
  } else if (input.interestType !== 'unknown' && typeof input.interestRatePercent === 'number') {
    outstandingPrincipalPaise = principalPaise;
  }

  const now = new Date();
  const createdLoanId = await withDbTransaction(async (session) => {
    const [loan] = await LoanModel.create(
      [
        {
          userId: userObjId,
          lender: input.lender.trim(),
          name: input.name.trim(),
          loanType: input.loanType,
          principalPaise,
          interestRatePercent: input.interestRatePercent ?? null,
          interestType: input.interestType,
          startDate,
          tenureMonths: input.tenureMonths ?? null,
          emiAmountPaise: schedule.emiAmountPaise ?? emiInputPaise,
          emiDueDay: input.emiDueDay ?? (firstEmiDate ? toZonedDate(firstEmiDate).getDate() : null),
          firstEmiDate,
          outstandingPrincipalPaise,
          totalPaidPaise: 0,
          notes: input.notes?.trim() || undefined,
          status: 'active',
          scheduleAssumptionNote: schedule.assumptionNote,
        },
      ],
      { session },
    );

    if (!loan) throw new AppError('Failed to create loan', 500);

    if (schedule.canGenerateSchedule && schedule.installments.length > 0) {
      const installmentDocs = schedule.installments.map((inst) => ({
        userId: userObjId,
        loanId: loan._id,
        installmentNumber: inst.installmentNumber,
        dueDate: inst.dueDate,
        scheduledAmountPaise: inst.scheduledAmountPaise,
        principalComponentPaise: inst.principalComponentPaise,
        interestComponentPaise: inst.interestComponentPaise,
        paidAmountPaise: 0,
        remainingAmountPaise: inst.scheduledAmountPaise,
        status: computeInstallmentStatus(inst.scheduledAmountPaise, 0, inst.dueDate, now),
        paidAt: null,
        transactionIds: [],
      }));

      await LoanInstallmentModel.insertMany(installmentDocs, { session });
    }

    await recordAuditLog({
      userId: userObjId,
      action: 'LOAN_CREATED',
      entityType: 'Loan',
      entityId: loan._id,
      metadata: {
        name: loan.name,
        lender: loan.lender,
        principalPaise,
        installmentCount: schedule.installments.length,
      },
      session,
    });

    return loan._id.toString();
  });

  return getLoanDetail(userId, createdLoanId);
}

export interface RecordEmiPaymentInput {
  installmentId?: string | null;
  accountId: string;
  amountRupees: string;
  date: string;
  principalComponentRupees?: string | null;
  interestComponentRupees?: string | null;
  isPrepayment?: boolean;
  notes?: string;
}

/**
 * Records a scheduled EMI installment payment (full or partial) or loan prepayment.
 *
 * Financial Rules enforced:
 * - Atomic conditional update prevents duplicate / overpayment on installments.
 * - Debits account cash balance.
 * - Never guesses principal/interest split if unavailable.
 */
export async function recordEmiPayment(
  userId: string,
  loanId: string,
  input: RecordEmiPaymentInput,
): Promise<LoanDetailDTO> {
  if (!mongoose.isValidObjectId(loanId)) {
    throw new NotFoundError('Loan not found');
  }
  const userObjId = new mongoose.Types.ObjectId(userId);
  const loanObjId = new mongoose.Types.ObjectId(loanId);
  const accountObjId = new mongoose.Types.ObjectId(input.accountId);
  const amountPaise = parseRupeesToPaise(input.amountRupees);
  const payDate = parseDateInputIST(input.date);

  let explicitPrincipal: number | null = input.principalComponentRupees
    ? parseRupeesToPaise(input.principalComponentRupees, { allowZero: true })
    : null;
  let explicitInterest: number | null = input.interestComponentRupees
    ? parseRupeesToPaise(input.interestComponentRupees, { allowZero: true })
    : null;

  if (
    explicitPrincipal !== null &&
    explicitInterest !== null &&
    addPaise(explicitPrincipal, explicitInterest) !== amountPaise
  ) {
    throw new AppError(
      'Principal component + Interest component must equal the payment amount.',
      400,
      'INVALID_COMPONENT_SPLIT',
    );
  }

  const suppliedPrincipal = explicitPrincipal;
  const suppliedInterest = explicitInterest;
  await withDbTransaction(async (session) => {
    explicitPrincipal = suppliedPrincipal;
    explicitInterest = suppliedInterest;
    const [loan, account] = await dbAll([
      () => LoanModel.findOne({ _id: loanObjId, userId: userObjId }).session(session),
      () =>
        AccountModel.findOne({
          _id: accountObjId,
          userId: userObjId,
          isArchived: false,
        }).session(session),
    ]);

    if (!loan) throw new NotFoundError('Loan was not found');
    if (!account) throw new NotFoundError('Selected account was not found');
    if (loan.status === 'closed')
      throw new ConflictError('This loan is closed. No further payments can be recorded.');
    if (input.isPrepayment && input.installmentId)
      throw new AppError('Choose either an installment payment or a prepayment.');

    function validateSplit() {
      if (explicitPrincipal !== null && explicitInterest === null)
        explicitInterest = amountPaise - explicitPrincipal;
      if (explicitInterest !== null && explicitPrincipal === null)
        explicitPrincipal = amountPaise - explicitInterest;
      if (
        (explicitPrincipal !== null && explicitPrincipal < 0) ||
        (explicitInterest !== null && explicitInterest < 0) ||
        (explicitPrincipal !== null &&
          explicitInterest !== null &&
          addPaise(explicitPrincipal, explicitInterest) !== amountPaise)
      )
        throw new AppError(
          'Principal and interest must be non-negative and add up to the payment.',
        );
      if (
        typeof loan!.outstandingPrincipalPaise === 'number' &&
        explicitPrincipal !== null &&
        explicitPrincipal > loan!.outstandingPrincipalPaise
      )
        throw new ConflictError('Principal payment exceeds the tracked outstanding principal.');
    }

    let installmentObjId: mongoose.Types.ObjectId | null = null;
    let installmentLabel = input.isPrepayment ? 'Loan Prepayment' : 'EMI Payment';

    if (input.installmentId) {
      const inst = await LoanInstallmentModel.findOne({
        _id: new mongoose.Types.ObjectId(input.installmentId),
        loanId: loan._id,
        userId: userObjId,
      }).session(session);

      if (!inst) throw new NotFoundError('EMI installment was not found');

      let calc;
      try {
        calc = applyInstallmentPaymentCalculation(
          inst.scheduledAmountPaise,
          inst.paidAmountPaise,
          amountPaise,
          inst.dueDate,
        );
      } catch (err) {
        throw new ConflictError(err instanceof Error ? err.message : 'Installment payment invalid');
      }

      // Known schedules allocate partial payments to remaining interest first.
      // Earlier unknown splits stay unknown until the user supplies a lender split.
      if (
        explicitPrincipal === null &&
        explicitInterest === null &&
        typeof inst.principalComponentPaise === 'number' &&
        typeof inst.interestComponentPaise === 'number'
      ) {
        const previous = await TransactionModel.find({
          userId: userObjId,
          installmentId: inst._id,
          isReversed: false,
        })
          .select('principalComponentPaise interestComponentPaise')
          .session(session)
          .lean();
        if (
          previous.every(
            (tx) =>
              typeof tx.principalComponentPaise === 'number' &&
              typeof tx.interestComponentPaise === 'number',
          )
        ) {
          const paidInterest = previous.reduce(
            (sum, tx) => addPaise(sum, tx.interestComponentPaise ?? 0),
            0,
          );
          explicitInterest = Math.min(
            amountPaise,
            Math.max(0, inst.interestComponentPaise - paidInterest),
          );
          explicitPrincipal = amountPaise - explicitInterest;
        }
      }
      validateSplit();

      const [tx] = await TransactionModel.create(
        [
          {
            userId: userObjId,
            type: 'emi_payment',
            amountPaise,
            date: payDate,
            accountId: account._id,
            loanId: loan._id,
            installmentId: inst._id,
            principalComponentPaise: explicitPrincipal,
            interestComponentPaise: explicitInterest,
            description: `${loan.name} — EMI #${inst.installmentNumber}`,
            notes: input.notes?.trim() || undefined,
            isReversed: false,
          },
        ],
        { session },
      );

      if (!tx) throw new AppError('Failed to create EMI transaction', 500);

      // Atomic conditional update to prevent concurrent double-payment
      const updatedInst = await LoanInstallmentModel.findOneAndUpdate(
        {
          _id: inst._id,
          userId: userObjId,
          remainingAmountPaise: { $gte: amountPaise },
        },
        {
          $set: {
            paidAmountPaise: calc.newPaidPaise,
            remainingAmountPaise: calc.newRemainingPaise,
            status: calc.newStatus,
            paidAt: calc.newStatus === 'paid' ? payDate : inst.paidAt,
          },
          $push: { transactionIds: tx._id },
        },
        { session, new: true },
      );

      if (!updatedInst) {
        throw new ConflictError(
          'EMI installment was concurrently updated. Refresh and verify before retrying.',
        );
      }

      installmentObjId = inst._id;
      installmentLabel = `EMI #${inst.installmentNumber}`;
    } else {
      // Prepayment or unscheduled loan payment
      if (input.isPrepayment && explicitPrincipal === null && explicitInterest === null) {
        // Explicit prepayment applies to principal only if user marked it prepayment and principal is tracked
        if (typeof loan.outstandingPrincipalPaise === 'number') {
          explicitPrincipal = amountPaise;
          explicitInterest = 0;
        }
      }

      validateSplit();
      await TransactionModel.create(
        [
          {
            userId: userObjId,
            type: 'emi_payment',
            amountPaise,
            date: payDate,
            accountId: account._id,
            loanId: loan._id,
            principalComponentPaise: explicitPrincipal,
            interestComponentPaise: explicitInterest,
            description: `${loan.name} — ${installmentLabel}`,
            notes: input.notes?.trim() || undefined,
            isReversed: false,
          },
        ],
        { session },
      );
    }

    // Debit cash account
    await changeAccountBalance(userId, account._id, -amountPaise, session);

    // Update Loan totalPaidPaise and (ONLY if known) outstandingPrincipalPaise
    const loanUpdates: Record<string, unknown> = {
      totalPaidPaise: addPaise(loan.totalPaidPaise, amountPaise),
    };
    if (
      typeof loan.outstandingPrincipalPaise === 'number' &&
      typeof explicitPrincipal === 'number'
    ) {
      const nextOutstanding = Math.max(
        0,
        subtractPaise(loan.outstandingPrincipalPaise, explicitPrincipal),
      );
      loanUpdates.outstandingPrincipalPaise = nextOutstanding;
      if (nextOutstanding === 0) {
        loanUpdates.status = 'closed';
      }
    } else if (installmentObjId) {
      // Check if all scheduled installments are now paid
      const remainingUnpaid = await LoanInstallmentModel.countDocuments({
        loanId: loan._id,
        userId: userObjId,
        remainingAmountPaise: { $gt: 0 },
      }).session(session);
      if (remainingUnpaid === 0) {
        loanUpdates.status = 'closed';
      }
    }

    await LoanModel.updateOne(
      { _id: loan._id, userId: userObjId },
      { $set: loanUpdates },
      { session },
    );

    await recordAuditLog({
      userId: userObjId,
      action: input.isPrepayment ? 'LOAN_PREPAYMENT' : 'EMI_PAYMENT_RECORDED',
      entityType: 'Loan',
      entityId: loan._id,
      metadata: {
        installmentId: installmentObjId?.toString(),
        amountPaise,
        principalComponentPaise: explicitPrincipal,
        interestComponentPaise: explicitInterest,
      },
      session,
    });
  });

  return getLoanDetail(userId, loanId);
}

export async function updateLoanMetadata(
  userId: string,
  loanId: string,
  input: { name?: string; lender?: string; notes?: string },
): Promise<LoanDetailDTO> {
  if (!mongoose.isValidObjectId(loanId)) throw new NotFoundError('Loan not found');
  return withDbTransaction(async (session) => {
    const loan = await LoanModel.findOne({ _id: loanId, userId }).session(session);
    if (!loan) throw new NotFoundError('Loan not found');
    if (input.name !== undefined) loan.name = input.name;
    if (input.lender !== undefined) loan.lender = input.lender;
    if (input.notes !== undefined) loan.notes = input.notes;
    await loan.save({ session });
    await recordAuditLog({
      userId,
      action: 'LOAN_UPDATED',
      entityType: 'Loan',
      entityId: loan._id,
      session,
    });
    return getLoanDetail(userId, loanId);
  });
}
