import { assertSameOrigin } from '@/lib/api/origin';
import { apiError, apiOk } from '@/lib/api/response';
import { requireAuth } from '@/lib/auth/session';
import {
  importStatement,
  previewStatement,
  statementImportSchema,
} from '@/services/statement-import.service';
import { withIdempotency } from '@/services/idempotency.service';
import { AppError } from '@/lib/db/errors';
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const { userId } = await requireAuth();
    const input = statementImportSchema.parse(await request.json());
    if (new URL(request.url).searchParams.get('mode') === 'preview')
      return apiOk(await previewStatement(userId, input));
    const key = request.headers.get('idempotency-key');
    if (!key) throw new AppError('Retry key is required.');
    const result = await withIdempotency(
      userId,
      'POST:/api/statement-import',
      key,
      input,
      async () => ({ status: 201, data: await importStatement(userId, input) }),
    );
    return apiOk(result.data, result.status);
  } catch (e) {
    return apiError(e);
  }
}
