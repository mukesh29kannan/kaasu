import { assertSameOrigin } from '@/lib/api/origin';
import { requireAuth } from '@/lib/auth/session';
import { createCategorySchema } from '@/lib/validations/schemas';
import { createCategory, listCategories } from '@/services/category.service';
import { apiError, apiOk } from '@/lib/api/response';
import type { CategoryKind } from '@/types/finance';

export async function GET(request: Request) {
  try {
    const authCtx = await requireAuth();
    const { searchParams } = new URL(request.url);
    const kindParam = searchParams.get('kind');
    const kind: CategoryKind | undefined =
      kindParam === 'expense' || kindParam === 'income' ? kindParam : undefined;
    const includeArchived = searchParams.get('includeArchived') === 'true';
    const categories = await listCategories(authCtx.userId, kind, includeArchived);
    return apiOk(categories);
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
    const parsed = createCategorySchema.parse(body);
    const created = await createCategory(authCtx.userId, parsed);
    return apiOk(created, 201);
  } catch (error) {
    return apiError(error);
  }
}
