import { headers } from 'next/headers';
import { auth } from './auth';
import { verifyMobileToken } from './mobile-token';
import { connectDB } from '@/lib/db/mongoose';
import { UserModel } from '@/models/User';
import { UnauthorizedError } from '@/lib/db/errors';

export interface AuthenticatedContext {
  userId: string;
  email: string;
  name: string;
}

async function resolveBearerHeader(): Promise<string | null> {
  try {
    const reqHeaders = await headers();
    const authHeader = reqHeaders.get('authorization');
    if (authHeader && authHeader.startsWith('Bearer ')) {
      return authHeader.slice(7).trim() || null;
    }
    return null;
  } catch {
    // Outside a Next.js request context (e.g. unit tests)
    return null;
  }
}

/**
 * Verifies either a signed mobile Bearer token or an Auth.js cookie session,
 * AND validates tokenVersion against MongoDB so revoked sessions cannot continue
 * accessing API endpoints.
 *
 * Always derives userId strictly from the verified credential.
 */
export async function requireAuth(): Promise<AuthenticatedContext> {
  const bearerToken = await resolveBearerHeader();

  let userId: string | undefined;
  let tokenVersion: number | undefined;

  if (bearerToken) {
    const payload = verifyMobileToken(bearerToken);
    if (!payload) {
      throw new UnauthorizedError('Session has expired or is invalid. Please sign in again.');
    }
    userId = payload.sub;
    tokenVersion = payload.tv;
  } else {
    const session = await auth();
    if (!session?.user?.id) {
      throw new UnauthorizedError('Authentication required. Please sign in.');
    }
    userId = session.user.id;
    if (
      typeof session.user.sessionExpiresAt === 'number' &&
      Date.now() > session.user.sessionExpiresAt
    ) {
      throw new UnauthorizedError('Your session has expired. Please sign in again.');
    }
    if (typeof session.user.tokenVersion === 'number') {
      tokenVersion = session.user.tokenVersion;
    }
  }

  await connectDB();
  const user = await UserModel.findById(userId).select('name email tokenVersion').lean();
  if (!user) {
    throw new UnauthorizedError('Account no longer exists.');
  }

  if (typeof tokenVersion === 'number' && user.tokenVersion !== tokenVersion) {
    throw new UnauthorizedError('Session has expired or been revoked. Please sign in again.');
  }

  return {
    userId: user._id.toString(),
    email: user.email,
    name: user.name,
  };
}

export async function getOptionalSession(): Promise<AuthenticatedContext | null> {
  try {
    return await requireAuth();
  } catch {
    return null;
  }
}
