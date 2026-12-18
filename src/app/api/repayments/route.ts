import { assertSameOrigin } from '@/lib/api/origin';
import { requireAuth } from '@/lib/auth/session';
import { createRepaymentSchema } from '@/lib/validations/schemas';
import { listRepayments, recordRepayment } from '@/services/obligation.service';
import { withIdempotency } from '@/services/idempotency.service';
import { apiError, apiOk } from '@/lib/api/response';

export async function GET(request: Request) {
  try {
    const authCtx = await requireAuth();
    const { searchParams } = new URL(request.url);
    const items = await listRepayments(authCtx.userId, {
      obligationId: searchParams.get('obligationId') ?? undefined,
      personId: searchParams.get('personId') ?? undefined,
    });
    return apiOk(items);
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
    const parsed = createRepaymentSchema.parse(body);
    const idempotencyKey = request.headers.get('idempotency-key');

    const res = await withIdempotency(
      authCtx.userId,
      'POST:/api/repayments',
      idempotencyKey,
      parsed,
      async () => {
        const recorded = await recordRepayment(authCtx.userId, parsed);
        return { status: 201, data: recorded };
      },
    );

    return apiOk(res.data, res.status, res.replayed ? { idempotentReplay: true } : undefined);
  } catch (error) {
    return apiError(error);
  }
}
