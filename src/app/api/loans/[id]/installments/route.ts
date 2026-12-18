import { assertSameOrigin } from '@/lib/api/origin';
import { requireAuth } from '@/lib/auth/session';
import { recordEmiPaymentSchema } from '@/lib/validations/schemas';
import { getLoanDetail, recordEmiPayment } from '@/services/loan.service';
import { withIdempotency } from '@/services/idempotency.service';
import { apiError, apiOk } from '@/lib/api/response';

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const authCtx = await requireAuth();
    const { id } = await context.params;
    const detail = await getLoanDetail(authCtx.userId, id);
    return apiOk(detail.installments);
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
  } catch (error) {
    return apiError(error);
  }

  try {
    const authCtx = await requireAuth();
    const { id } = await context.params;
    const body = await request.json();
    const parsed = recordEmiPaymentSchema.parse(body);
    const idempotencyKey = request.headers.get('idempotency-key');

    const res = await withIdempotency(
      authCtx.userId,
      `POST:/api/loans/${id}/installments`,
      idempotencyKey,
      parsed,
      async () => {
        const updated = await recordEmiPayment(authCtx.userId, id, {
          ...parsed,
          principalComponentRupees: parsed.principalComponentRupees || null,
          interestComponentRupees: parsed.interestComponentRupees || null,
        });
        return { status: 201, data: updated };
      },
    );

    return apiOk(res.data, res.status, res.replayed ? { idempotentReplay: true } : undefined);
  } catch (error) {
    return apiError(error);
  }
}
