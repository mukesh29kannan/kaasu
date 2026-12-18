import { createHash } from 'node:crypto';
import mongoose from 'mongoose';
import { IdempotencyRecordModel } from '@/models/IdempotencyRecord';
import { AppError, ConflictError } from '@/lib/db/errors';
import { connectDB, withDbTransaction } from '@/lib/db/mongoose';

export interface IdempotencyResult<T> {
  replayed: boolean;
  status: number;
  data: T;
}

/** The ledger mutation and replay response commit together or both roll back. */
export async function withIdempotency<T>(
  userId: string,
  route: string,
  key: string | null | undefined,
  requestPayload: unknown,
  handler: () => Promise<{ status: number; data: T }>,
): Promise<IdempotencyResult<T>> {
  const trimmedKey = key?.trim();
  if (!trimmedKey) {
    const response = await handler();
    return { ...response, replayed: false };
  }
  if (trimmedKey.length > 128)
    throw new AppError('Idempotency key must be at most 128 characters.');
  await connectDB();
  await IdempotencyRecordModel.init();
  const scope = { userId: new mongoose.Types.ObjectId(userId), key: trimmedKey, route };
  const requestHash = createHash('sha256')
    .update(JSON.stringify(requestPayload ?? {}))
    .digest('hex');
  const replay = async (): Promise<IdempotencyResult<T> | null> => {
    const existing = await IdempotencyRecordModel.findOne(scope).lean();
    if (!existing) return null;
    if (existing.requestHash !== requestHash)
      throw new ConflictError('Idempotency key was already used with a different request payload.');
    if (existing.status !== 'completed')
      throw new ConflictError('This request is in progress. Retry with the same key.');
    return {
      replayed: true,
      status: existing.responseStatus ?? 200,
      data: existing.responseBody as T,
    };
  };
  const existing = await replay();
  if (existing) return existing;
  try {
    return await withDbTransaction(async (session) => {
      await IdempotencyRecordModel.create(
        [
          {
            ...scope,
            requestHash,
            status: 'in_progress',
            expiresAt: new Date(Date.now() + 86400000),
          },
        ],
        { session },
      );
      const response = await handler();
      await IdempotencyRecordModel.updateOne(
        scope,
        {
          $set: {
            status: 'completed',
            responseStatus: response.status,
            responseBody: response.data,
          },
        },
        { session },
      );
      return { ...response, replayed: false };
    });
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 11000) {
      const raced = await replay();
      if (raced) return raced;
    }
    throw error;
  }
}
