import { ForbiddenError } from '@/lib/db/errors';
/** Reject cross-origin browser mutations; server-to-server clients may omit Origin. */
export function assertSameOrigin(request: Request): void {
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(process.env.AUTH_URL || request.url).origin)
    throw new ForbiddenError('This request must come from the same site.');
}
