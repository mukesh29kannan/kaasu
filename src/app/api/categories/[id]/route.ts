import { assertSameOrigin } from '@/lib/api/origin';
import { requireAuth } from '@/lib/auth/session';
import { updateCategorySchema } from '@/lib/validations/schemas';
import { updateCategory } from '@/services/category.service';
import { apiError, apiOk } from '@/lib/api/response';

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
    const parsed = updateCategorySchema.parse(body);
    const updated = await updateCategory(authCtx.userId, id, parsed);
    return apiOk(updated);
  } catch (error) {
    return apiError(error);
  }
}
