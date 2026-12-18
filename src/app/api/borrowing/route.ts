import { assertSameOrigin } from '@/lib/api/origin';
import { requireAuth } from '@/lib/auth/session';
import { createObligationSchema } from '@/lib/validations/schemas';
import { createObligation, listObligations } from '@/services/obligation.service';
import { withIdempotency } from '@/services/idempotency.service';
import { apiError, apiOk } from '@/lib/api/response';
import type { ObligationStatus } from '@/types/finance';

export async function GET(request: Request) {
  try {
    const authCtx = await requireAuth();
    const { searchParams } = new URL(request.url);
    const statusParam = searchParams.get('status') as ObligationStatus | null;
    const personId = searchParams.get('personId') ?? undefined;
    const items = await listObligations(authCtx.userId, {
      direction: 'borrowed',
      personId,
      status: statusParam ?? undefined,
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
    const parsed = createObligationSchema.parse(body);
    const idempotencyKey = request.headers.get('idempotency-key');

    const res = await withIdempotency(
      authCtx.userId,
      'POST:/api/borrowing',
      idempotencyKey,
      parsed,
      async () => {
        const created = await createObligation(authCtx.userId, {
          direction: 'borrowed',
          ...parsed,
          expectedRepaymentDate: parsed.expectedRepaymentDate || null,
        });
        return { status: 201, data: created };
      },
    );

    return apiOk(res.data, res.status, res.replayed ? { idempotentReplay: true } : undefined);
  } catch (error) {
    return apiError(error);
  }
}
