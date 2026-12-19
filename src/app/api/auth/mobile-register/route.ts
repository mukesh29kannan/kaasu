import { assertSameOrigin } from '@/lib/api/origin';
import { registerSchema } from '@/lib/validations/schemas';
import { hashPassword } from '@/lib/auth/password';
import { enforceRateLimit, getClientIp } from '@/lib/auth/rate-limit';
import { issueMobileToken } from '@/lib/auth/mobile-token';
import { withDbTransaction } from '@/lib/db/mongoose';
import { UserModel } from '@/models/User';
import { initializeUserWorkspace } from '@/services/defaults.service';
import { recordAuditLog } from '@/services/audit.service';
import { parseRupeesToPaise } from '@/lib/money/paise';
import { ConflictError } from '@/lib/db/errors';
import { apiError, apiOk } from '@/lib/api/response';

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
  } catch (error) {
    return apiError(error);
  }

  try {
    const ip = getClientIp(request);
    await enforceRateLimit(`auth:register:${ip}`, 10, 15 * 60 * 1000);

    const body = await request.json();
    const parsed = registerSchema.parse(body);

    const openingBalancePaise = parsed.openingBalanceRupees
      ? parseRupeesToPaise(parsed.openingBalanceRupees, {
          allowNegative: false,
          allowZero: true,
        })
      : 0;

    const passwordHash = await hashPassword(parsed.password);

    const createdUser = await withDbTransaction(async (session) => {
      const existing = await UserModel.findOne({ email: parsed.email }).session(session);
      if (existing) {
        throw new ConflictError('An account with this email already exists.');
      }

      const [user] = await UserModel.create(
        [
          {
            name: parsed.name,
            email: parsed.email,
            passwordHash,
            tokenVersion: 0,
          },
        ],
        { session },
      );

      if (!user) {
        throw new Error('Failed to create user account');
      }

      await initializeUserWorkspace(
        user._id,
        {
          openingAccountName: parsed.openingAccountName,
          openingBalancePaise,
        },
        session,
      );

      await recordAuditLog({
        userId: user._id,
        action: 'USER_REGISTERED',
        entityType: 'User',
        entityId: user._id,
        metadata: { email: user.email, client: 'mobile' },
        session,
      });

      return {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        tokenVersion: user.tokenVersion,
      };
    });

    const token = issueMobileToken(createdUser.id, createdUser.tokenVersion);

    return apiOk(
      {
        token,
        user: {
          id: createdUser.id,
          name: createdUser.name,
          email: createdUser.email,
        },
      },
      201,
    );
  } catch (error) {
    return apiError(error);
  }
}
