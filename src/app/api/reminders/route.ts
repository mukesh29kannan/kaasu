import { z } from 'zod';
import { requireAuth } from '@/lib/auth/session';
import { assertSameOrigin } from '@/lib/api/origin';
import { apiOk, apiError } from '@/lib/api/response';
import { PersonModel } from '@/models/Person';
import { NotFoundError } from '@/lib/db/errors';

async function read(userId: string) {
  const people = await PersonModel.find({ userId, isArchived: false, lastRemindedAt: { $gt: 0 } })
    .select('_id lastRemindedAt')
    .lean();
  return Object.fromEntries(people.map((p) => [p._id.toString(), p.lastRemindedAt!]));
}
export async function GET() {
  try {
    const auth = await requireAuth();
    return apiOk(await read(auth.userId));
  } catch (err) {
    return apiError(err);
  }
}
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const auth = await requireAuth();
    const { personId } = z
      .object({ personId: z.string().regex(/^[0-9a-f]{24}$/i) })
      .parse(await request.json());
    const found = await PersonModel.updateOne(
      { _id: personId, userId: auth.userId, isArchived: false },
      { $max: { lastRemindedAt: Date.now() } },
    );
    if (!found.matchedCount) throw new NotFoundError('Person not found');
    return apiOk(await read(auth.userId));
  } catch (err) {
    return apiError(err);
  }
}
