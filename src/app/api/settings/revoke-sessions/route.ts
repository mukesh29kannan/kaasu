import { assertSameOrigin } from '@/lib/api/origin';
import { requireAuth } from '@/lib/auth/session';
import { revokeAllUserSessions } from '@/services/settings.service';
import { apiError, apiOk } from '@/lib/api/response';

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const authCtx = await requireAuth();
    await revokeAllUserSessions(authCtx.userId);
    return apiOk({ message: 'All active sessions have been revoked.' });
  } catch (error) {
    return apiError(error);
  }
}
