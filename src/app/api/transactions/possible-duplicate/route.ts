import { z } from 'zod';
import { requireAuth } from '@/lib/auth/session';
import { assertSameOrigin } from '@/lib/api/origin';
import { apiError, apiOk } from '@/lib/api/response';
import {
  objectIdSchema,
  rupeeAmountStringSchema,
  dateStringSchema,
} from '@/lib/validations/schemas';
import { parseRupeesToPaise } from '@/lib/money/paise';
import { getDayBoundsInTz, parseDateInputIST } from '@/lib/utils/date';
import { TransactionModel } from '@/models/Transaction';

// A match is a review hint, not proof of a duplicate. Legitimate identical purchases are allowed.
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const { userId } = await requireAuth();
    const input = z
      .object({
        type: z.enum(['income', 'expense']),
        accountId: objectIdSchema,
        amountRupees: rupeeAmountStringSchema,
        date: dateStringSchema,
      })
      .parse(await request.json());
    const { start, end } = getDayBoundsInTz(parseDateInputIST(input.date));
    const match = await TransactionModel.exists({
      userId,
      accountId: input.accountId,
      type: input.type,
      amountPaise: parseRupeesToPaise(input.amountRupees),
      date: { $gte: start, $lte: end },
      isReversed: false,
      reversesTransactionId: null,
    });
    return apiOk({ possibleDuplicate: Boolean(match) });
  } catch (error) {
    return apiError(error);
  }
}
