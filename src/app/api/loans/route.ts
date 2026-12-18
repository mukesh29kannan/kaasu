import { assertSameOrigin } from '@/lib/api/origin';
import { requireAuth } from '@/lib/auth/session';
import { createLoanSchema } from '@/lib/validations/schemas';
import { createLoan, listLoansWithOverview } from '@/services/loan.service';
import { apiError, apiOk } from '@/lib/api/response';

export async function GET() {
  try {
    const authCtx = await requireAuth();
    const overview = await listLoansWithOverview(authCtx.userId);
    return apiOk(overview);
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
    const parsed = createLoanSchema.parse(body);
    const created = await createLoan(authCtx.userId, {
      ...parsed,
      emiAmountRupees: parsed.emiAmountRupees || null,
      firstEmiDate: parsed.firstEmiDate || null,
      outstandingPrincipalRupees: parsed.outstandingPrincipalRupees || null,
    });
    return apiOk(created, 201);
  } catch (error) {
    return apiError(error);
  }
}
