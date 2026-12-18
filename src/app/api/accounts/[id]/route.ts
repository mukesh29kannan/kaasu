import { assertSameOrigin } from '@/lib/api/origin';
import { requireAuth } from '@/lib/auth/session';
import { updateAccountSchema } from '@/lib/validations/schemas';
import { getAccountById, updateAccount } from '@/services/account.service';
import { apiError, apiOk } from '@/lib/api/response';

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const authCtx = await requireAuth();
    const { id } = await context.params;
    const account = await getAccountById(authCtx.userId, id);
    return apiOk(account);
  } catch (error) {
    return apiError(error);
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
  } catch (error) {
    return apiError(error);
  }

  try {
    const authCtx = await requireAuth();
    const { id } = await context.params;
    const body = await request.json();
    const parsed = updateAccountSchema.parse(body);
    const updated = await updateAccount(authCtx.userId, id, parsed);
    return apiOk(updated);
  } catch (error) {
    return apiError(error);
  }
}
