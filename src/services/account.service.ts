import { UserSettingsModel } from '@/models/UserSettings';
import mongoose from 'mongoose';
import { AccountModel, type IAccount } from '@/models/Account';
import { connectDB, withDbTransaction } from '@/lib/db/mongoose';
import { AppError, NotFoundError } from '@/lib/db/errors';
import { parseRupeesToPaise } from '@/lib/money/paise';
import { recordAuditLog } from './audit.service';
import type { AccountDTO, AccountType } from '@/types/finance';

export function serializeAccount(
  doc: IAccount | (Record<string, unknown> & { _id: mongoose.Types.ObjectId }),
): AccountDTO {
  const d = doc as unknown as {
    _id: mongoose.Types.ObjectId;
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
    statement?: IAccount['statement'];
    isDefault: boolean;
    isArchived: boolean;
    createdAt: Date;
    updatedAt: Date;
  };
  return {
    id: d._id.toString(),
    name: d.name,
    type: d.type,
    openingBalancePaise: d.openingBalancePaise,
    currentBalancePaise: d.currentBalancePaise,
    currency: d.currency,
    institution: d.institution,
    last4: d.last4,
    creditLimitPaise: d.creditLimitPaise ?? null,
    billingDay: d.billingDay ?? null,
    dueDay: d.dueDay ?? null,
    statement: d.statement
      ? {
          statementDate: d.statement.statementDate,
          dueDate: d.statement.dueDate,
          remainingPaise: d.statement.remainingPaise,
          recordedAt: d.statement.recordedAt.toISOString(),
          balanceAtRecordingPaise: d.statement.balanceAtRecordingPaise,
        }
      : null,
    isDefault: d.isDefault,
    isArchived: d.isArchived,
    createdAt: d.createdAt.toISOString(),
    updatedAt: d.updatedAt.toISOString(),
  };
}

export async function listAccounts(userId: string, includeArchived = false): Promise<AccountDTO[]> {
  await connectDB();
  const filter: Record<string, unknown> = {
    userId: new mongoose.Types.ObjectId(userId),
  };
  if (!includeArchived) {
    filter.isArchived = false;
  }
  const docs = await AccountModel.find(filter).sort({ isDefault: -1, createdAt: 1 }).lean();
  return docs.map((doc) => serializeAccount(doc));
}

export async function getAccountById(userId: string, accountId: string): Promise<AccountDTO> {
  await connectDB();
  if (!mongoose.isValidObjectId(accountId)) {
    throw new NotFoundError('Account not found');
  }
  const doc = await AccountModel.findOne({
    _id: new mongoose.Types.ObjectId(accountId),
    userId: new mongoose.Types.ObjectId(userId),
  }).lean();
  if (!doc) {
    throw new NotFoundError('Account not found');
  }
  return serializeAccount(doc);
}

export interface CreateAccountInput {
  name: string;
  type: AccountType;
  openingBalanceRupees: string;
  institution?: string;
  last4?: string;
  creditLimitRupees?: string | null;
  billingDay?: number | null;
  dueDay?: number | null;
  isDefault?: boolean;
}

export async function createAccount(
  userId: string,
  input: CreateAccountInput,
): Promise<AccountDTO> {
  const openingPaise = parseRupeesToPaise(input.openingBalanceRupees, {
    allowNegative: true,
    allowZero: true,
  });
  const creditLimitPaise =
    input.type === 'credit_card' && input.creditLimitRupees
      ? parseRupeesToPaise(input.creditLimitRupees, { allowNegative: false, allowZero: true })
      : null;
  const billingDay = input.type === 'credit_card' ? (input.billingDay ?? null) : null;
  const dueDay = input.type === 'credit_card' ? (input.dueDay ?? null) : null;
  const userObjId = new mongoose.Types.ObjectId(userId);

  return withDbTransaction(async (session) => {
    const existingCount = await AccountModel.countDocuments({
      userId: userObjId,
      isArchived: false,
    }).session(session);

    const makeDefault = Boolean(input.isDefault) || existingCount === 0;
    if (makeDefault) {
      await AccountModel.updateMany(
        { userId: userObjId, isDefault: true },
        { $set: { isDefault: false } },
        { session },
      );
    }

    const [created] = await AccountModel.create(
      [
        {
          userId: userObjId,
          name: input.name.trim(),
          type: input.type,
          openingBalancePaise: openingPaise,
          currentBalancePaise: openingPaise,
          currency: 'INR',
          institution: input.institution?.trim() || undefined,
          last4: input.last4?.trim() || undefined,
          creditLimitPaise,
          billingDay,
          dueDay,
          isDefault: makeDefault,
          isArchived: false,
        },
      ],
      { session },
    );

    if (!created) {
      throw new AppError('Failed to create account', 500, 'CREATE_FAILED');
    }

    await recordAuditLog({
      userId: userObjId,
      action: 'ACCOUNT_CREATED',
      entityType: 'Account',
      entityId: created._id,
      metadata: {
        name: created.name,
        type: created.type,
        openingBalancePaise: created.openingBalancePaise,
      },
      session,
    });

    if (makeDefault)
      await UserSettingsModel.updateOne(
        { userId: userObjId },
        { $set: { defaultAccountId: created._id } },
        { session },
      );
    return serializeAccount(created);
  });
}

export interface UpdateAccountInput {
  name?: string;
  type?: AccountType;
  institution?: string;
  last4?: string;
  creditLimitRupees?: string | null;
  billingDay?: number | null;
  dueDay?: number | null;
  isDefault?: boolean;
  isArchived?: boolean;
  statement?: { statementDate: string; dueDate: string; remainingRupees: string } | null;
}

export async function updateAccount(
  userId: string,
  accountId: string,
  input: UpdateAccountInput,
): Promise<AccountDTO> {
  if (!mongoose.isValidObjectId(accountId)) {
    throw new NotFoundError('Account not found');
  }
  const userObjId = new mongoose.Types.ObjectId(userId);
  const accObjId = new mongoose.Types.ObjectId(accountId);

  return withDbTransaction(async (session) => {
    const existing = await AccountModel.findOne({
      _id: accObjId,
      userId: userObjId,
    }).session(session);

    if (!existing) {
      throw new NotFoundError('Account not found');
    }

    if (input.isDefault === true && (input.isArchived ?? existing.isArchived)) {
      throw new AppError('An archived account cannot be the default account.', 400);
    }

    if (input.isArchived === true && !existing.isArchived) {
      if (existing.currentBalancePaise !== 0)
        throw new AppError(
          'Move the remaining balance to another account before archiving.',
          400,
          'ACCOUNT_HAS_BALANCE',
        );
      const otherActive = await AccountModel.countDocuments({
        userId: userObjId,
        isArchived: false,
        _id: { $ne: accObjId },
      }).session(session);
      if (otherActive === 0) {
        throw new AppError(
          'Cannot archive your only active account. Create another account first.',
          400,
          'LAST_ACTIVE_ACCOUNT',
        );
      }
      existing.isDefault = false;
    }

    if (input.isDefault === true) {
      await AccountModel.updateMany(
        { userId: userObjId, isDefault: true, _id: { $ne: accObjId } },
        { $set: { isDefault: false } },
        { session },
      );
      existing.isDefault = true;
    }

    if (input.isDefault === false) existing.isDefault = false;
    if (input.name !== undefined) existing.name = input.name.trim();
    if (input.type !== undefined) existing.type = input.type;
    if (input.institution !== undefined)
      existing.institution = input.institution.trim() || undefined;
    if (input.last4 !== undefined) existing.last4 = input.last4.trim() || undefined;
    if (existing.type === 'credit_card') {
      if (input.creditLimitRupees !== undefined) {
        existing.creditLimitPaise = input.creditLimitRupees
          ? parseRupeesToPaise(input.creditLimitRupees, { allowNegative: false, allowZero: true })
          : null;
      }
      if (input.billingDay !== undefined) existing.billingDay = input.billingDay;
      if (input.dueDay !== undefined) existing.dueDay = input.dueDay;
      if (input.statement !== undefined) {
        existing.statement = input.statement
          ? {
              statementDate: input.statement.statementDate,
              dueDate: input.statement.dueDate,
              remainingPaise: parseRupeesToPaise(input.statement.remainingRupees, {
                allowZero: true,
              }),
              recordedAt: new Date(),
              balanceAtRecordingPaise: existing.currentBalancePaise,
            }
          : null;
      }
    } else if (input.type !== undefined) {
      existing.creditLimitPaise = null;
      existing.billingDay = null;
      existing.dueDay = null;
      existing.statement = null;
    }
    if (input.isArchived !== undefined) existing.isArchived = input.isArchived;

    await existing.save({ session });
    if (existing.isDefault) {
      await UserSettingsModel.updateOne(
        { userId: userObjId },
        { $set: { defaultAccountId: existing._id } },
        { session },
      );
    } else if (input.isArchived || input.isDefault === false) {
      const currentDefault = await AccountModel.findOne({
        userId: userObjId,
        isDefault: true,
        isArchived: false,
      }).session(session);
      const replacement =
        currentDefault ||
        (await AccountModel.findOne({ userId: userObjId, isArchived: false })
          .sort({ createdAt: 1, _id: 1 })
          .session(session));
      if (replacement) {
        replacement.isDefault = true;
        await replacement.save({ session });
      }
      await UserSettingsModel.updateOne(
        { userId: userObjId },
        { $set: { defaultAccountId: replacement?._id ?? null } },
        { session },
      );
    }

    await recordAuditLog({
      userId: userObjId,
      action: 'ACCOUNT_UPDATED',
      entityType: 'Account',
      entityId: existing._id,
      metadata: { updatedFields: Object.keys(input) },
      session,
    });

    return serializeAccount(existing);
  });
}
