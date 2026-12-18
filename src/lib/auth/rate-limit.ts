import { createHash } from 'node:crypto';
import { RateLimitError } from '@/lib/db/errors';
import { connectDB } from '@/lib/db/mongoose';
import { RateLimitBucketModel } from '@/models/RateLimitBucket';

/** Atomic fixed-window buckets shared by every application instance, with TTL cleanup. */
export async function enforceRateLimit(
  key: string,
  maxRequests = Number(process.env.RATE_LIMIT_AUTH_MAX ?? 15),
  windowMs = Number(process.env.RATE_LIMIT_AUTH_WINDOW_MS ?? 900000),
): Promise<void> {
  await connectDB();
  const now = Date.now();
  const window = Math.floor(now / windowMs);
  const expiresAt = new Date((window + 1) * windowMs);
  const id = createHash('sha256').update(`${key}:${window}`).digest('hex');
  let bucket;
  try {
    bucket = await RateLimitBucketModel.findOneAndUpdate(
      { _id: id },
      { $inc: { count: 1 }, $setOnInsert: { expiresAt } },
      { upsert: true, new: true },
    ).lean();
  } catch (error) {
    if (typeof error !== 'object' || error === null || !('code' in error) || error.code !== 11000)
      throw error;
    bucket = await RateLimitBucketModel.findOneAndUpdate(
      { _id: id },
      { $inc: { count: 1 } },
      { new: true },
    ).lean();
  }
  if (!bucket || bucket.count > maxRequests) {
    const retryAfter = Math.max(1, Math.ceil((expiresAt.getTime() - now) / 1000));
    throw new RateLimitError(`Too many requests. Try again in ${retryAfter} seconds.`, retryAfter);
  }
}
export function getClientIp(request: Request): string {
  return (
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip') ||
    'unknown'
  );
}
