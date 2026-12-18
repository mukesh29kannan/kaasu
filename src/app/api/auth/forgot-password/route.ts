import { assertSameOrigin } from '@/lib/api/origin';
import { forgotPasswordSchema } from '@/lib/validations/schemas';
import { enforceRateLimit, getClientIp } from '@/lib/auth/rate-limit';
import { requestPasswordRecovery } from '@/lib/auth/recovery';
import { apiError, apiOk } from '@/lib/api/response';
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
  } catch (error) {
    return apiError(error);
  }

  try {
    await enforceRateLimit(`auth:forgot:${getClientIp(request)}`, 8, 900000);
    const { email } = forgotPasswordSchema.parse(await request.json());
    return apiOk(await requestPasswordRecovery(email));
  } catch (error) {
    return apiError(error);
  }
}
