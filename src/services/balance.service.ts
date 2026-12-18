import type { ClientSession, Types } from 'mongoose';
import { AccountModel } from '@/models/Account';
import { AppError } from '@/lib/db/errors';
import { assertSafePaise } from '@/lib/money/paise';
/** Guard atomic increments against leaving JavaScript's exact integer range. */
export async function changeAccountBalance(
  userId: string,
  accountId: Types.ObjectId,
  delta: number,
  session: ClientSession,
): Promise<void> {
  assertSafePaise(delta);
  const max = Number.MAX_SAFE_INTEGER;
  const result = await AccountModel.updateOne(
    {
      _id: accountId,
      userId,
      currentBalancePaise: {
        $gte: delta < 0 ? -max - delta : -max,
        $lte: delta > 0 ? max - delta : max,
      },
    },
    { $inc: { currentBalancePaise: delta } },
    { session },
  );
  if (result.matchedCount !== 1)
    throw new AppError(
      'This change would exceed the supported balance range, or the account is unavailable.',
      400,
      'BALANCE_OUT_OF_RANGE',
    );
}
