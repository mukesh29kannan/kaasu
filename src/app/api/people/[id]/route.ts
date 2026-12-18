import { assertSameOrigin } from '@/lib/api/origin';
import { requireAuth } from '@/lib/auth/session';
import { updatePersonSchema } from '@/lib/validations/schemas';
import { getPersonDetail, updatePerson } from '@/services/person.service';
import { apiError, apiOk } from '@/lib/api/response';

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const authCtx = await requireAuth();
    const { id } = await context.params;
    const detail = await getPersonDetail(authCtx.userId, id);
    return apiOk(detail);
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
    const parsed = updatePersonSchema.parse(body);
    const updated = await updatePerson(authCtx.userId, id, parsed);
    return apiOk(updated);
  } catch (error) {
    return apiError(error);
  }
}
