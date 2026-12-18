import { z } from 'zod';
import { requireAuth } from '@/lib/auth/session';
import { searchAllEntities } from '@/services/search.service';
import { apiError, apiOk } from '@/lib/api/response';

export async function GET(request: Request) {
  try {
    const authCtx = await requireAuth();
    const { searchParams } = new URL(request.url);
    const q = z
      .string()
      .trim()
      .max(200, 'Search must be at most 200 characters')
      .parse(searchParams.get('q') ?? '');
    const results = await searchAllEntities(authCtx.userId, q);
    return apiOk(results);
  } catch (error) {
    return apiError(error);
  }
}
