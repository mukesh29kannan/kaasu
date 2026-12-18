import { assertSameOrigin } from '@/lib/api/origin';
import { requireAuth } from '@/lib/auth/session';
import { createTransactionSchema, transactionQuerySchema } from '@/lib/validations/schemas';
import { createStandaloneTransaction, listTransactions } from '@/services/transaction.service';
import { withIdempotency } from '@/services/idempotency.service';
import { apiError, apiOk } from '@/lib/api/response';
export async function GET(request: Request) {
  try {
    const authCtx = await requireAuth();
    const { searchParams } = new URL(request.url);
    const filter = transactionQuerySchema.parse(Object.fromEntries(searchParams));
    const result = await listTransactions(authCtx.userId, filter);

    return apiOk(result);
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
  } catch (error) {
    return apiError(error);
  }

  try {
    const authCtx = await requireAuth();
    const body = await request.json();
    const parsed = createTransactionSchema.parse(body);
    const idempotencyKey = request.headers.get('idempotency-key');

    const res = await withIdempotency(
      authCtx.userId,
      'POST:/api/transactions',
      idempotencyKey,
      parsed,
      async () => {
        const created = await createStandaloneTransaction(authCtx.userId, parsed);
        return { status: 201, data: created };
      },
    );

    return apiOk(res.data, res.status, res.replayed ? { idempotentReplay: true } : undefined);
  } catch (error) {
    return apiError(error);
  }
}
