import { assertSameOrigin } from '@/lib/api/origin';
import { resetPasswordSchema } from '@/lib/validations/schemas';
import { enforceRateLimit, getClientIp } from '@/lib/auth/rate-limit';
import { completePasswordRecovery } from '@/lib/auth/recovery';
import { apiError, apiOk } from '@/lib/api/response';
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
  } catch (error) {
    return apiError(error);
  }

  try {
    await enforceRateLimit(`auth:reset:${getClientIp(request)}`, 8, 900000);
    const { token, password } = resetPasswordSchema.parse(await request.json());
    await completePasswordRecovery(token, password);
    return apiOk({ message: 'Password updated. Sign in with your new password.' });
  } catch (error) {
    return apiError(error);
  }
}
