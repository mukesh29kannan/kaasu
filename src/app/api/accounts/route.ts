import { assertSameOrigin } from '@/lib/api/origin';
import { requireAuth } from '@/lib/auth/session';
import { createAccountSchema } from '@/lib/validations/schemas';
import { createAccount, listAccounts } from '@/services/account.service';
import { apiError, apiOk } from '@/lib/api/response';

export async function GET(request: Request) {
  try {
    const authCtx = await requireAuth();
    const { searchParams } = new URL(request.url);
    const includeArchived = searchParams.get('includeArchived') === 'true';
    const accounts = await listAccounts(authCtx.userId, includeArchived);
    return apiOk(accounts);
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
    const parsed = createAccountSchema.parse(body);
    const created = await createAccount(authCtx.userId, parsed);
    return apiOk(created, 201);
  } catch (error) {
    return apiError(error);
  }
}
