import { auth } from './auth';
import { connectDB } from '@/lib/db/mongoose';
import { UserModel } from '@/models/User';
import { UnauthorizedError } from '@/lib/db/errors';

export interface AuthenticatedContext {
  userId: string;
  email: string;
  name: string;
}

/**
 * Verifies the Auth.js session AND validates tokenVersion against MongoDB so revoked
 * sessions cannot continue accessing API endpoints.
 *
 * Always derives userId strictly from the verified session.
 */
export async function requireAuth(): Promise<AuthenticatedContext> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) {
    throw new UnauthorizedError('Authentication required. Please sign in.');
  }

  if (
    typeof session.user.sessionExpiresAt === 'number' &&
    Date.now() > session.user.sessionExpiresAt
  ) {
    throw new UnauthorizedError('Your session has expired. Please sign in again.');
  }

  await connectDB();
  const user = await UserModel.findById(userId).select('name email tokenVersion').lean();
  if (!user) {
    throw new UnauthorizedError('Account no longer exists.');
  }

  if (
    typeof session.user.tokenVersion === 'number' &&
    user.tokenVersion !== session.user.tokenVersion
  ) {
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
