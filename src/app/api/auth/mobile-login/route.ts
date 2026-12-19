import { assertSameOrigin } from '@/lib/api/origin';
import { loginSchema } from '@/lib/validations/schemas';
import { verifyPassword } from '@/lib/auth/password';
import { enforceRateLimit, getClientIp } from '@/lib/auth/rate-limit';
import { issueMobileToken } from '@/lib/auth/mobile-token';
import { connectDB } from '@/lib/db/mongoose';
import { UserModel } from '@/models/User';
import { recordAuditLog } from '@/services/audit.service';
import { UnauthorizedError } from '@/lib/db/errors';
import { apiError, apiOk } from '@/lib/api/response';

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
  } catch (error) {
    return apiError(error);
  }

  try {
    const ip = getClientIp(request);
    await enforceRateLimit(`auth:mobile-login:ip:${ip}`, 20, 15 * 60 * 1000);

    const body = await request.json();
    const parsed = loginSchema.parse(body);

    await enforceRateLimit(`auth:login:${parsed.email}`, 12, 15 * 60 * 1000);

    await connectDB();
    const user = await UserModel.findOne({ email: parsed.email }).select('+passwordHash');
    if (!user) {
      throw new UnauthorizedError('Invalid email or password.');
    }

    const isValid = await verifyPassword(user.passwordHash, parsed.password);
    if (!isValid) {
      throw new UnauthorizedError('Invalid email or password.');
    }

    const token = issueMobileToken(user._id.toString(), user.tokenVersion);

    await recordAuditLog({
      userId: user._id,
      action: 'USER_LOGIN',
      entityType: 'User',
      entityId: user._id,
      metadata: { client: 'mobile' },
    }).catch(() => {
      // Non-blocking audit log
    });

    return apiOk({
      token,
      user: {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
