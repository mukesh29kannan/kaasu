import { createHash } from 'node:crypto';
import { z } from 'zod';
import { TransactionModel } from '@/models/Transaction';
import { AccountModel } from '@/models/Account';
import { CategoryModel } from '@/models/Category';
import { statementReviewReason } from '@/lib/imports/table';
import { connectDB, withDbTransaction } from '@/lib/db/mongoose';
import { AppError, ConflictError, NotFoundError } from '@/lib/db/errors';
import {
  dateStringSchema,
  objectIdSchema,
  rupeeAmountStringSchema,
} from '@/lib/validations/schemas';
import { getDayBoundsInTz, parseDateInputIST, toISODateIST } from '@/lib/utils/date';
import { addPaise, parseRupeesToPaise } from '@/lib/money/paise';
import { changeAccountBalance } from './balance.service';
import { recordAuditLog } from './audit.service';
const rowSchema = z.object({
  row: z.number().int().min(2).max(201),
  date: dateStringSchema,
  type: z.enum(['expense', 'income']),
  amountRupees: rupeeAmountStringSchema,
  description: z.string().trim().min(1).max(200),
  occurrence: z.number().int().min(1).max(200),
  categoryId: objectIdSchema.optional(),
  allowPossibleDuplicate: z.boolean().optional(),
});
export const statementImportSchema = z.object({
  accountId: objectIdSchema,
  rows: z.array(rowSchema).min(1).max(200),
});
type Input = z.infer<typeof statementImportSchema>;
const fingerprint = (accountId: string, r: Input['rows'][number]) =>
  createHash('sha256')
    .update(
      JSON.stringify([
        accountId,
        r.date,
        r.type,
        parseRupeesToPaise(r.amountRupees),
        r.description.trim().toLowerCase(),
        r.occurrence,
      ]),
    )
    .digest('hex');
async function inspect(userId: string, input: Input) {
  const account = await AccountModel.findOne({
    _id: input.accountId,
    userId,
    isArchived: false,
    type: { $in: ['bank', 'cash', 'upi', 'wallet', 'credit_card'] },
  });
  if (!account)
    throw new NotFoundError('Select an active bank, cash, wallet or credit card account.');
  if (new Set(input.rows.map((r) => r.row)).size !== input.rows.length)
    throw new AppError('Duplicate row numbers.');
  if (input.rows.some((r) => r.date > toISODateIST(new Date())))
    throw new AppError('Statement dates cannot be in the future.');
  const rows = input.rows.map((r) => ({
    ...r,
    amountPaise: parseRupeesToPaise(r.amountRupees),
    fingerprint: fingerprint(input.accountId, r),
  }));
  if (new Set(rows.map((r) => r.fingerprint)).size !== rows.length)
    throw new AppError('Duplicate import identities.');
  const categoryIds = [...new Set(rows.flatMap((r) => (r.categoryId ? [r.categoryId] : [])))];
  if (categoryIds.length) {
    const categories = await CategoryModel.find({
      userId,
      _id: { $in: categoryIds },
      isArchived: false,
    })
      .select('kind')
      .lean();
    const kinds = new Map(categories.map((c) => [c._id.toString(), c.kind]));
    if (rows.some((r) => r.categoryId && kinds.get(r.categoryId) !== r.type))
      throw new AppError('Select an active category matching each transaction type.');
  }
  const ordered = rows.map((r) => r.date).sort();
  const min = getDayBoundsInTz(parseDateInputIST(ordered[0]!)).start;
  const max = getDayBoundsInTz(parseDateInputIST(ordered[ordered.length - 1]!)).end;
  const amounts = Array.from(new Set(rows.flatMap((r) => [r.amountPaise, -r.amountPaise])));
  const already = await TransactionModel.find({
    userId,
    importFingerprint: { $in: rows.map((r) => r.fingerprint) },
  })
    .select('importFingerprint')
    .lean();
  const imported = new Set(already.map((r) => r.importFingerprint));
  const matches = await TransactionModel.find({
    userId,
    $or: [{ accountId: account._id }, { toAccountId: account._id }],
    date: { $gte: min, $lte: max },
    amountPaise: { $in: amounts },
    isReversed: false,
    reversesTransactionId: null,
  })
    .select('date amountPaise')
    .limit(5001)
    .lean();
  if (matches.length > 5000) throw new AppError('Use a smaller date range for review.');
  const possible = new Set(
    matches.map((r) => toISODateIST(r.date) + '|' + Math.abs(r.amountPaise)),
  );
  return {
    account,
    rows: rows.map((r) => ({
      ...r,
      alreadyImported: imported.has(r.fingerprint),
      reviewReason: statementReviewReason(r.description),
      blockedReason:
        account.type === 'credit_card' && r.type === 'income'
          ? 'Card credits are usually payments or refunds. Record them separately, not as income.'
          : undefined,
      possibleDuplicate:
        possible.has(r.date + '|' + r.amountPaise) ||
        rows.filter((x) => x.date === r.date && x.amountPaise === r.amountPaise).length > 1,
    })),
  };
}
export async function previewStatement(userId: string, input: Input) {
  await connectDB();
  const { rows } = await inspect(userId, input);
  return rows.map(({ row, alreadyImported, possibleDuplicate, reviewReason, blockedReason }) => ({
    row,
    alreadyImported,
    possibleDuplicate,
    ...(reviewReason ? { reviewReason } : {}),
    ...(blockedReason ? { blockedReason } : {}),
  }));
}
export async function importStatement(userId: string, input: Input) {
  await connectDB();
  await TransactionModel.init();
  return withDbTransaction(async (session) => {
    const { account, rows } = await inspect(userId, input);
    const pending = rows.filter((r) => !r.alreadyImported);
    if (pending.some((r) => r.blockedReason))
      throw new AppError(
        'Card credits cannot be imported as income. Record the appropriate payment or adjustment separately.',
      );
    if (pending.some((r) => r.possibleDuplicate && !r.allowPossibleDuplicate))
      throw new ConflictError('A possible duplicate needs review. Preview the statement again.');
    if (!pending.length) return { imported: 0, skipped: rows.length };
    let delta = 0;
    for (const r of pending)
      delta = addPaise(delta, r.type === 'expense' ? -r.amountPaise : r.amountPaise);
    await changeAccountBalance(userId, account._id, delta, session);
    await TransactionModel.insertMany(
      pending.map((r) => ({
        userId,
        accountId: account._id,
        type: r.type,
        categoryId: r.categoryId,
        amountPaise: r.amountPaise,
        date: parseDateInputIST(r.date),
        description: r.description,
        importFingerprint: r.fingerprint,
        isReversed: false,
      })),
      { session },
    );
    await recordAuditLog({
      userId,
      action: 'STATEMENT_IMPORTED',
      entityType: 'Account',
      entityId: account._id,
      metadata: { rowCount: pending.length },
      session,
    });
    return { imported: pending.length, skipped: rows.length - pending.length };
  });
}
