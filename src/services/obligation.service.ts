import { changeAccountBalance } from './balance.service';
import { dbAll } from '@/lib/db/mongoose';
import mongoose from 'mongoose';
import { ObligationModel } from '@/models/Obligation';
import { RepaymentModel } from '@/models/Repayment';
import { PersonModel } from '@/models/Person';
import { AccountModel } from '@/models/Account';
import { TransactionModel } from '@/models/Transaction';
import { connectDB, withDbTransaction } from '@/lib/db/mongoose';
import { AppError, ConflictError, NotFoundError } from '@/lib/db/errors';
import { parseRupeesToPaise } from '@/lib/money/paise';
import { applyRepaymentCalculation, computeObligationStatus } from '@/lib/money/accounting';
import { parseDateInputIST } from '@/lib/utils/date';
import { recordAuditLog } from './audit.service';
import type {
  ObligationDirection,
  ObligationDTO,
  ObligationStatus,
  RepaymentDTO,
} from '@/types/finance';

export async function listObligations(
  userId: string,
  filters: {
    direction?: ObligationDirection;
    personId?: string;
    status?: ObligationStatus;
  } = {},
): Promise<ObligationDTO[]> {
  await connectDB();
  const userObjId = new mongoose.Types.ObjectId(userId);
  const query: Record<string, unknown> = { userId: userObjId };
  if (filters.direction) query.direction = filters.direction;
  if (filters.personId && mongoose.isValidObjectId(filters.personId)) {
    query.personId = new mongoose.Types.ObjectId(filters.personId);
  }

  const [docs, people, accounts] = await dbAll([
    () => ObligationModel.find(query).sort({ date: -1, createdAt: -1 }).lean(),
    () => PersonModel.find({ userId: userObjId }).select('name phone email').lean(),
    () => AccountModel.find({ userId: userObjId }).select('name').lean(),
  ]);

  const personMap = new Map(
    people.map((p) => [
      p._id.toString(),
      { name: p.name, phone: p.phone || undefined, email: p.email || undefined },
    ]),
  );
  const accMap = new Map(accounts.map((a) => [a._id.toString(), a.name]));
  const now = new Date();

  const serialized: ObligationDTO[] = docs.map((d) => {
    const personMeta = personMap.get(d.personId.toString());
    return {
      id: d._id.toString(),
      direction: d.direction,
      personId: d.personId.toString(),
      personName: personMeta?.name,
      personPhone: personMeta?.phone,
      personEmail: personMeta?.email,
      accountId: d.accountId.toString(),
      accountName: accMap.get(d.accountId.toString()),
      originalAmountPaise: d.originalAmountPaise,
      repaidAmountPaise: d.repaidAmountPaise,
      remainingAmountPaise: d.remainingAmountPaise,
      date: d.date.toISOString(),
      expectedRepaymentDate: d.expectedRepaymentDate?.toISOString(),
      status: computeObligationStatus(
        d.originalAmountPaise,
        d.repaidAmountPaise,
        d.expectedRepaymentDate,
        now,
      ),
      notes: d.notes,
      transactionId: d.transactionId?.toString(),
      createdAt: d.createdAt.toISOString(),
      updatedAt: d.updatedAt.toISOString(),
    };
  });

  if (filters.status) {
    return serialized.filter((item) => item.status === filters.status);
  }
  return serialized;
}

export async function listRepayments(
  userId: string,
  filters: { obligationId?: string; personId?: string } = {},
): Promise<RepaymentDTO[]> {
  await connectDB();
  const userObjId = new mongoose.Types.ObjectId(userId);
  const query: Record<string, unknown> = { userId: userObjId };
  if (filters.obligationId && mongoose.isValidObjectId(filters.obligationId)) {
    query.obligationId = new mongoose.Types.ObjectId(filters.obligationId);
  }
  if (filters.personId && mongoose.isValidObjectId(filters.personId)) {
    query.personId = new mongoose.Types.ObjectId(filters.personId);
  }

  const [docs, people, accounts] = await dbAll([
    () => RepaymentModel.find(query).sort({ date: -1, createdAt: -1 }).lean(),
    () => PersonModel.find({ userId: userObjId }).select('name').lean(),
    () => AccountModel.find({ userId: userObjId }).select('name').lean(),
  ]);

  const personMap = new Map(people.map((p) => [p._id.toString(), p.name]));
  const accMap = new Map(accounts.map((a) => [a._id.toString(), a.name]));

  return docs.map((d) => ({
    id: d._id.toString(),
    obligationId: d.obligationId.toString(),
    direction: d.direction,
    personId: d.personId.toString(),
    personName: personMap.get(d.personId.toString()),
    accountId: d.accountId.toString(),
    accountName: accMap.get(d.accountId.toString()),
    amountPaise: d.amountPaise,
    date: d.date.toISOString(),
    notes: d.notes,
    transactionId: d.transactionId.toString(),
    createdAt: d.createdAt.toISOString(),
  }));
}

export interface CreateObligationInput {
  direction: ObligationDirection;
  personId: string;
  accountId: string;
  amountRupees: string;
  date: string;
  expectedRepaymentDate?: string | null;
  notes?: string;
}

/**
 * Records a new lending or borrowing record atomically with its cash transaction
 * and account balance update.
 *
 * - Lent:     Cash decreases, Receivables increase, Expenses unchanged.
 * - Borrowed: Cash increases, Payables increase, Income unchanged.
 */
export async function createObligation(
  userId: string,
  input: CreateObligationInput,
): Promise<ObligationDTO> {
  const userObjId = new mongoose.Types.ObjectId(userId);
  const amountPaise = parseRupeesToPaise(input.amountRupees);
  const txDate = parseDateInputIST(input.date);
  const dueDate = input.expectedRepaymentDate
    ? parseDateInputIST(input.expectedRepaymentDate)
    : null;

  const createdId = await withDbTransaction(async (session) => {
    const [person, account] = await dbAll([
      () =>
        PersonModel.findOne({
          _id: new mongoose.Types.ObjectId(input.personId),
          userId: userObjId,
          isArchived: false,
        }).session(session),
      () =>
        AccountModel.findOne({
          _id: new mongoose.Types.ObjectId(input.accountId),
          userId: userObjId,
          isArchived: false,
        }).session(session),
    ]);

    if (!person) throw new NotFoundError('Selected person was not found');
    if (!account) throw new NotFoundError('Selected account was not found');

    const initialStatus = computeObligationStatus(amountPaise, 0, dueDate);

    const [obligation] = await ObligationModel.create(
      [
        {
          userId: userObjId,
          direction: input.direction,
          personId: person._id,
          accountId: account._id,
          originalAmountPaise: amountPaise,
          repaidAmountPaise: 0,
          remainingAmountPaise: amountPaise,
          date: txDate,
          expectedRepaymentDate: dueDate,
          status: initialStatus,
          notes: input.notes?.trim() || undefined,
        },
      ],
      { session },
    );

    if (!obligation) throw new AppError('Failed to create record', 500);

    const txType = input.direction === 'lent' ? 'money_lent' : 'money_borrowed';
    const cashDelta = input.direction === 'lent' ? -amountPaise : amountPaise;

    const [tx] = await TransactionModel.create(
      [
        {
          userId: userObjId,
          type: txType,
          amountPaise,
          date: txDate,
          accountId: account._id,
          personId: person._id,
          obligationId: obligation._id,
          description:
            input.direction === 'lent' ? `Lent to ${person.name}` : `Borrowed from ${person.name}`,
          notes: input.notes?.trim() || undefined,
          isReversed: false,
        },
      ],
      { session },
    );

    if (!tx) throw new AppError('Failed to record cash transaction', 500);

    obligation.transactionId = tx._id;
    await obligation.save({ session });

    await changeAccountBalance(userId, account._id, cashDelta, session);

    await recordAuditLog({
      userId: userObjId,
      action: input.direction === 'lent' ? 'MONEY_LENT' : 'MONEY_BORROWED',
      entityType: 'Obligation',
      entityId: obligation._id,
      metadata: {
        personId: person._id.toString(),
        amountPaise,
        accountId: account._id.toString(),
      },
      session,
    });

    return obligation._id.toString();
  });

  const all = await listObligations(userId, { direction: input.direction });
  const found = all.find((o) => o.id === createdId);
  if (!found) throw new NotFoundError('Created obligation not found');
  return found;
}

export interface RecordRepaymentInput {
  obligationId: string;
  accountId: string;
  amountRupees: string;
  date: string;
  notes?: string;
}

/**
 * Records a partial or full repayment against a specific lending/borrowing obligation.
 *
 * Concurrency safety:
 * Uses MongoDB snapshot ACID transaction + atomic conditional guard
 * (`remainingAmountPaise: { $gte: amountPaise }`) so concurrent requests can NEVER overpay.
 */
export async function recordRepayment(
  userId: string,
  input: RecordRepaymentInput,
): Promise<{ repayment: RepaymentDTO; obligation: ObligationDTO }> {
  const userObjId = new mongoose.Types.ObjectId(userId);
  const obligationObjId = new mongoose.Types.ObjectId(input.obligationId);
  const accountObjId = new mongoose.Types.ObjectId(input.accountId);
  const amountPaise = parseRupeesToPaise(input.amountRupees);
  const payDate = parseDateInputIST(input.date);

  const resultIds = await withDbTransaction(async (session) => {
    const [obligation, account] = await dbAll([
      () => ObligationModel.findOne({ _id: obligationObjId, userId: userObjId }).session(session),
      () =>
        AccountModel.findOne({
          _id: accountObjId,
          userId: userObjId,
          isArchived: false,
        }).session(session),
    ]);

    if (!obligation) throw new NotFoundError('Lending/borrowing record was not found');
    if (!account) throw new NotFoundError('Selected account was not found');

    const person = await PersonModel.findOne({
      _id: obligation.personId,
      userId: userObjId,
    }).session(session);
    const personName = person?.name ?? 'Unknown';

    let calc;
    try {
      calc = applyRepaymentCalculation(
        obligation.originalAmountPaise,
        obligation.repaidAmountPaise,
        amountPaise,
        obligation.expectedRepaymentDate,
      );
    } catch (err) {
      throw new ConflictError(
        err instanceof Error ? err.message : 'Repayment exceeds remaining balance',
      );
    }

    // Atomic conditional update to prevent concurrent overpayment
    const updatedOb = await ObligationModel.findOneAndUpdate(
      {
        _id: obligation._id,
        userId: userObjId,
        remainingAmountPaise: { $gte: amountPaise },
      },
      {
        $set: {
          repaidAmountPaise: calc.newRepaidPaise,
          remainingAmountPaise: calc.newRemainingPaise,
          status: calc.newStatus,
        },
      },
      { session, new: true },
    );

    if (!updatedOb) {
      throw new ConflictError(
        'Repayment could not be applied because the remaining balance changed concurrently.',
      );
    }

    const txType = obligation.direction === 'lent' ? 'repayment_received' : 'repayment_paid';
    const cashDelta = obligation.direction === 'lent' ? amountPaise : -amountPaise;

    const [tx] = await TransactionModel.create(
      [
        {
          userId: userObjId,
          type: txType,
          amountPaise,
          date: payDate,
          accountId: account._id,
          personId: obligation.personId,
          obligationId: obligation._id,
          description:
            obligation.direction === 'lent'
              ? `Repayment received from ${personName}`
              : `Repayment paid to ${personName}`,
          notes: input.notes?.trim() || undefined,
          isReversed: false,
        },
      ],
      { session },
    );

    if (!tx) throw new AppError('Failed to create repayment transaction', 500);

    const [repayment] = await RepaymentModel.create(
      [
        {
          userId: userObjId,
          obligationId: obligation._id,
          direction: obligation.direction,
          personId: obligation.personId,
          accountId: account._id,
          amountPaise,
          date: payDate,
          notes: input.notes?.trim() || undefined,
          transactionId: tx._id,
        },
      ],
      { session },
    );

    if (!repayment) throw new AppError('Failed to create repayment record', 500);

    await changeAccountBalance(userId, account._id, cashDelta, session);

    await recordAuditLog({
      userId: userObjId,
      action: obligation.direction === 'lent' ? 'REPAYMENT_RECEIVED' : 'REPAYMENT_PAID',
      entityType: 'Repayment',
      entityId: repayment._id,
      metadata: {
        obligationId: obligation._id.toString(),
        amountPaise,
        remainingAfterPaise: calc.newRemainingPaise,
      },
      session,
    });

    return {
      repaymentId: repayment._id.toString(),
      obligationId: obligation._id.toString(),
      direction: obligation.direction,
    };
  });

  const [obligations, repayments] = await dbAll([
    () => listObligations(userId, { direction: resultIds.direction }),
    () => listRepayments(userId, { obligationId: resultIds.obligationId }),
  ]);

  const obligation = obligations.find((o) => o.id === resultIds.obligationId);
  const repayment = repayments.find((r) => r.id === resultIds.repaymentId);
  if (!obligation || !repayment) {
    throw new AppError('Failed to load saved repayment', 500);
  }
  return { repayment, obligation };
}
