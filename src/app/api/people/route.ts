import { assertSameOrigin } from '@/lib/api/origin';
import { requireAuth } from '@/lib/auth/session';
import { createPersonSchema } from '@/lib/validations/schemas';
import { createPerson, listPeopleWithBalances } from '@/services/person.service';
import { apiError, apiOk } from '@/lib/api/response';

export async function GET(request: Request) {
  try {
    const authCtx = await requireAuth();
    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search') ?? undefined;
    const people = await listPeopleWithBalances(authCtx.userId, search);
    return apiOk(people);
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
    const parsed = createPersonSchema.parse(body);
    const created = await createPerson(authCtx.userId, parsed);
    return apiOk(created, 201);
  } catch (error) {
    return apiError(error);
  }
}
