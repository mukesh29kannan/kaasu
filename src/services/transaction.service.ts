import { changeAccountBalance } from './balance.service';
import { dbAll } from '@/lib/db/mongoose';
import mongoose from 'mongoose';
import { TransactionModel } from '@/models/Transaction';
import { AccountModel } from '@/models/Account';
import { CategoryModel } from '@/models/Category';
import { PersonModel } from '@/models/Person';
import { LoanModel } from '@/models/Loan';
import { connectDB, withDbTransaction } from '@/lib/db/mongoose';
import { AppError, ConflictError, NotFoundError } from '@/lib/db/errors';
import { parseRupeesToPaise } from '@/lib/money/paise';
import { getPrimaryAccountCashDelta } from '@/lib/money/accounting';
import { getDayBoundsInTz, parseDateInputIST } from '@/lib/utils/date';
import { recordAuditLog } from './audit.service';
import type { TransactionDTO, TransactionType } from '@/types/finance';

export interface ListTransactionsFilter {
  search?: string;
  type?: TransactionType;
  categoryId?: string;
  accountId?: string;
  personId?: string;
  loanId?: string;
  startDate?: string;
  endDate?: string;
  sortBy?: 'date' | 'amountPaise' | 'createdAt';
  sortOrder?: 'asc' | 'desc';
  page?: number;
  limit?: number;
  includeReversed?: boolean;
}

export interface PaginatedTransactions {
  items: TransactionDTO[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

async function hydrateTransactions(
  userId: string,
  docs: Array<{
    _id: mongoose.Types.ObjectId;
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
    description: string;
    notes?: string;
    isReversed: boolean;
    reversedByTransactionId?: mongoose.Types.ObjectId | null;
    reversesTransactionId?: mongoose.Types.ObjectId | null;
    createdAt: Date;
    updatedAt: Date;
  }>,
): Promise<TransactionDTO[]> {
  if (docs.length === 0) return [];
  const userObjId = new mongoose.Types.ObjectId(userId);

  const [accounts, categories, people, loans] = await dbAll([
    () => AccountModel.find({ userId: userObjId }).select('name').lean(),
    () => CategoryModel.find({ userId: userObjId }).select('name color').lean(),
    () => PersonModel.find({ userId: userObjId }).select('name').lean(),
    () => LoanModel.find({ userId: userObjId }).select('name').lean(),
  ]);

  const accMap = new Map(accounts.map((a) => [a._id.toString(), a.name]));
  const catMap = new Map(
    categories.map((c) => [c._id.toString(), { name: c.name, color: c.color }]),
  );
  const personMap = new Map(people.map((p) => [p._id.toString(), p.name]));
  const loanMap = new Map(loans.map((l) => [l._id.toString(), l.name]));

  return docs.map((d) => {
    const cat = d.categoryId ? catMap.get(d.categoryId.toString()) : undefined;
    return {
      id: d._id.toString(),
      type: d.type,
      amountPaise: d.amountPaise,
      date: d.date.toISOString(),
      accountId: d.accountId.toString(),
      accountName: accMap.get(d.accountId.toString()),
      toAccountId: d.toAccountId?.toString(),
      toAccountName: d.toAccountId ? accMap.get(d.toAccountId.toString()) : undefined,
      categoryId: d.categoryId?.toString(),
      categoryName: cat?.name,
      categoryColor: cat?.color,
      personId: d.personId?.toString(),
      personName: d.personId ? personMap.get(d.personId.toString()) : undefined,
      obligationId: d.obligationId?.toString(),
      loanId: d.loanId?.toString(),
      loanName: d.loanId ? loanMap.get(d.loanId.toString()) : undefined,
      installmentId: d.installmentId?.toString(),
      principalComponentPaise: d.principalComponentPaise ?? null,
      interestComponentPaise: d.interestComponentPaise ?? null,
      description: d.description,
      notes: d.notes,
      isReversed: d.isReversed,
      reversedByTransactionId: d.reversedByTransactionId?.toString(),
      reversesTransactionId: d.reversesTransactionId?.toString(),
      createdAt: d.createdAt.toISOString(),
      updatedAt: d.updatedAt.toISOString(),
    };
  });
}

export async function listTransactions(
  userId: string,
  filter: ListTransactionsFilter = {},
): Promise<PaginatedTransactions> {
  await connectDB();
  const userObjId = new mongoose.Types.ObjectId(userId);
  const query: Record<string, unknown> = { userId: userObjId };

  if (filter.type) query.type = filter.type;
  if (filter.categoryId && mongoose.isValidObjectId(filter.categoryId)) {
    query.categoryId = new mongoose.Types.ObjectId(filter.categoryId);
  }
  if (filter.accountId && mongoose.isValidObjectId(filter.accountId)) {
    const accId = new mongoose.Types.ObjectId(filter.accountId);
    query.$or = [{ accountId: accId }, { toAccountId: accId }];
  }
  if (filter.personId && mongoose.isValidObjectId(filter.personId)) {
    query.personId = new mongoose.Types.ObjectId(filter.personId);
  }
  if (filter.loanId && mongoose.isValidObjectId(filter.loanId)) {
    query.loanId = new mongoose.Types.ObjectId(filter.loanId);
  }
  if (filter.startDate || filter.endDate) {
    const dateRange: Record<string, Date> = {};
    if (filter.startDate) {
      dateRange.$gte = getDayBoundsInTz(parseDateInputIST(filter.startDate)).start;
    }
    if (filter.endDate) {
      dateRange.$lte = getDayBoundsInTz(parseDateInputIST(filter.endDate)).end;
    }
    query.date = dateRange;
  }
  if (filter.search?.trim()) {
    const escaped = filter.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'i');
    query.$and = [
      ...(Array.isArray(query.$and) ? query.$and : []),
      { $or: [{ description: regex }, { notes: regex }] },
    ];
  }
  if (filter.includeReversed === false) {
    query.isReversed = false;
  }

  const page = Math.max(1, filter.page ?? 1);
  const limit = Math.min(100, Math.max(1, filter.limit ?? 25));
  const sortField = filter.sortBy ?? 'date';
  const sortDir = filter.sortOrder === 'asc' ? 1 : -1;

  const [docs, total] = await dbAll([
    () =>
      TransactionModel.find(query)
        .sort({ [sortField]: sortDir, createdAt: sortDir, _id: sortDir })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
    () => TransactionModel.countDocuments(query),
  ]);

  const items = await hydrateTransactions(userId, docs);
  return {
    items,
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}

export async function getTransactionById(
  userId: string,
  transactionId: string,
): Promise<TransactionDTO> {
  await connectDB();
  if (!mongoose.isValidObjectId(transactionId)) {
    throw new NotFoundError('Transaction not found');
  }
  const doc = await TransactionModel.findOne({
    _id: new mongoose.Types.ObjectId(transactionId),
    userId: new mongoose.Types.ObjectId(userId),
  }).lean();

  if (!doc) {
    throw new NotFoundError('Transaction not found');
  }

  const hydrated = await hydrateTransactions(userId, [doc]);
  const first = hydrated[0];
  if (!first) throw new NotFoundError('Transaction not found');
  return first;
}

export interface CreateStandaloneTransactionInput {
  type: 'expense' | 'income' | 'transfer' | 'adjustment';
  amountRupees: string;
  date: string;
  accountId: string;
  toAccountId?: string | null;
  categoryId?: string | null;
  description: string;
  notes?: string;
}

export async function createStandaloneTransaction(
  userId: string,
  input: CreateStandaloneTransactionInput,
): Promise<TransactionDTO> {
  const userObjId = new mongoose.Types.ObjectId(userId);
  const amountPaise = parseRupeesToPaise(input.amountRupees, {
    allowNegative: input.type === 'adjustment',
    allowZero: false,
  });
  const txDate = parseDateInputIST(input.date);

  const txId = await withDbTransaction(async (session) => {
    const account = await AccountModel.findOne({
      _id: new mongoose.Types.ObjectId(input.accountId),
      userId: userObjId,
      isArchived: false,
    }).session(session);
    if (!account) {
      throw new NotFoundError('Selected account was not found');
    }

    let toAccountObjId: mongoose.Types.ObjectId | null = null;
    if (input.type === 'transfer') {
      if (!input.toAccountId || input.toAccountId === input.accountId) {
        throw new AppError('Transfer requires a distinct destination account', 400);
      }
      const destAccount = await AccountModel.findOne({
        _id: new mongoose.Types.ObjectId(input.toAccountId),
        userId: userObjId,
        isArchived: false,
      }).session(session);
      if (!destAccount) {
        throw new NotFoundError('Destination account was not found');
      }
      toAccountObjId = destAccount._id;

      // Debit source, credit destination atomically
      await changeAccountBalance(userId, account._id, -amountPaise, session);
      await changeAccountBalance(userId, destAccount._id, amountPaise, session);
    } else {
      const delta = getPrimaryAccountCashDelta({ type: input.type, amountPaise });
      await changeAccountBalance(userId, account._id, delta, session);
    }

    let categoryObjId: mongoose.Types.ObjectId | null = null;
    if (input.categoryId) {
      const cat = await CategoryModel.findOne({
        _id: new mongoose.Types.ObjectId(input.categoryId),
        userId: userObjId,
        isArchived: false,
      }).session(session);
      if (!cat) {
        throw new NotFoundError('Selected category was not found');
      }
      categoryObjId = cat._id;
    }

    const [created] = await TransactionModel.create(
      [
        {
          userId: userObjId,
          type: input.type,
          amountPaise,
          date: txDate,
          accountId: account._id,
          toAccountId: toAccountObjId,
          categoryId: categoryObjId,
          description: input.description.trim(),
          notes: input.notes?.trim() || undefined,
          isReversed: false,
        },
      ],
      { session },
    );

    if (!created) {
      throw new AppError('Failed to record transaction', 500);
    }

    await recordAuditLog({
      userId: userObjId,
      action: 'TRANSACTION_CREATED',
      entityType: 'Transaction',
      entityId: created._id,
      metadata: {
        type: created.type,
        amountPaise: created.amountPaise,
        accountId: created.accountId.toString(),
      },
      session,
    });

    return created._id.toString();
  });

  return getTransactionById(userId, txId);
}

async function apply_updateTransactionMetadata(
  userId: string,
  transactionId: string,
  input: {
    description?: string;
    notes?: string;
    categoryId?: string | null;
    date?: string;
  },
): Promise<TransactionDTO> {
  await connectDB();
  if (!mongoose.isValidObjectId(transactionId)) {
    throw new NotFoundError('Transaction not found');
  }
  const userObjId = new mongoose.Types.ObjectId(userId);
  const existing = await TransactionModel.findOne({
    _id: new mongoose.Types.ObjectId(transactionId),
    userId: userObjId,
  });
  if (!existing) {
    throw new NotFoundError('Transaction not found');
  }

  if (input.description !== undefined) existing.description = input.description.trim();
  if (input.notes !== undefined) existing.notes = input.notes.trim() || undefined;
  if (input.date !== undefined) existing.date = parseDateInputIST(input.date);
  if (input.categoryId !== undefined) {
    if (input.categoryId === null) {
      existing.categoryId = null;
    } else {
      const cat = await CategoryModel.findOne({
        _id: new mongoose.Types.ObjectId(input.categoryId),
        userId: userObjId,
      });
      if (!cat) throw new NotFoundError('Category not found');
      existing.categoryId = cat._id;
    }
  }

  await existing.save();

  await recordAuditLog({
    userId: userObjId,
    action: 'TRANSACTION_UPDATED',
    entityType: 'Transaction',
    entityId: existing._id,
    metadata: { updatedFields: Object.keys(input) },
  });

  return getTransactionById(userId, transactionId);
}

/**
 * Reverses a standalone financial transaction safely instead of destructively deleting it.
 * Linked lending/borrowing/repayment/EMI entries cannot be arbitrarily reversed here so
 * ledgers never drift out of sync.
 */
export async function reverseTransaction(
  userId: string,
  transactionId: string,
): Promise<{ reversed: TransactionDTO; counterEntry: TransactionDTO }> {
  if (!mongoose.isValidObjectId(transactionId)) {
    throw new NotFoundError('Transaction not found');
  }
  const userObjId = new mongoose.Types.ObjectId(userId);
  const txObjId = new mongoose.Types.ObjectId(transactionId);

  const counterId = await withDbTransaction(async (session) => {
    const original = await TransactionModel.findOne({
      _id: txObjId,
      userId: userObjId,
    }).session(session);

    if (!original) {
      throw new NotFoundError('Transaction not found');
    }

    if (original.reversesTransactionId) {
      throw new ConflictError(
        'Reversal entries cannot be reversed. Record a new transaction instead.',
      );
    }

    if (original.isReversed) {
      throw new ConflictError('This transaction has already been reversed.');
    }

    if (
      original.obligationId ||
      original.loanId ||
      original.installmentId ||
      !['expense', 'income', 'transfer', 'adjustment'].includes(original.type)
    ) {
      throw new AppError(
        'Linked lending, borrowing, repayment, or EMI transactions cannot be directly reversed to preserve ledger integrity.',
        400,
        'LINKED_LEDGER_ENTRY',
      );
    }

    // Reverse cash balance impact on account(s)
    if (original.type === 'transfer' && original.toAccountId) {
      await changeAccountBalance(userId, original.accountId, original.amountPaise, session);
      await changeAccountBalance(userId, original.toAccountId, -original.amountPaise, session);
    } else {
      const originalDelta = getPrimaryAccountCashDelta({
        type: original.type,
        amountPaise: original.amountPaise,
      });
      await changeAccountBalance(userId, original.accountId, -originalDelta, session);
    }

    const originalDelta = getPrimaryAccountCashDelta({
      type: original.type,
      amountPaise: original.amountPaise,
    });

    const [counter] = await TransactionModel.create(
      [
        {
          userId: userObjId,
          type: original.type === 'transfer' ? 'transfer' : 'adjustment',
          amountPaise: original.type === 'transfer' ? original.amountPaise : -originalDelta,
          date: new Date(),
          accountId:
            original.type === 'transfer' && original.toAccountId
              ? original.toAccountId
              : original.accountId,
          toAccountId: original.type === 'transfer' ? original.accountId : null,
          description: `Reversal: ${original.description}`,
          notes: `Audited reversal of transaction ${original._id.toString()}`,
          isReversed: false,
          reversesTransactionId: original._id,
        },
      ],
      { session },
    );

    if (!counter) {
      throw new AppError('Failed to create reversal entry', 500);
    }

    const updatedOriginal = await TransactionModel.findOneAndUpdate(
      { _id: original._id, userId: userObjId, isReversed: false },
      { $set: { isReversed: true, reversedByTransactionId: counter._id } },
      { session, new: true },
    );
    if (!updatedOriginal) {
      throw new ConflictError('Transaction was concurrently reversed.');
    }

    await recordAuditLog({
      userId: userObjId,
      action: 'TRANSACTION_REVERSED',
      entityType: 'Transaction',
      entityId: original._id,
      metadata: {
        counterTransactionId: counter._id.toString(),
        amountPaise: original.amountPaise,
      },
      session,
    });

    return counter._id.toString();
  });

  const [reversed, counterEntry] = await dbAll([
    () => getTransactionById(userId, transactionId),
    () => getTransactionById(userId, counterId),
  ]);

  return { reversed, counterEntry };
}

export async function updateTransactionMetadata(
  ...args: Parameters<typeof apply_updateTransactionMetadata>
): Promise<Awaited<ReturnType<typeof apply_updateTransactionMetadata>>> {
  return withDbTransaction(() => apply_updateTransactionMetadata(...args));
}
