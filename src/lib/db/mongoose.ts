import { AsyncLocalStorage } from 'node:async_hooks';
import mongoose, { type ClientSession } from 'mongoose';

mongoose.set('transactionAsyncLocalStorage', true);
const transactionScope = new AsyncLocalStorage<ClientSession>();

/** Run independent reads concurrently, but serialize operations inside one MongoDB session. */
export async function dbAll<T extends Array<() => unknown>>(
  tasks: [...T],
): Promise<{ [K in keyof T]: Awaited<ReturnType<T[K]>> }> {
  if (!transactionScope.getStore())
    return Promise.all(tasks.map((task) => task())) as Promise<{
      [K in keyof T]: Awaited<ReturnType<T[K]>>;
    }>;
  const results: unknown[] = [];
  for (const task of tasks) results.push(await task());
  return results as { [K in keyof T]: Awaited<ReturnType<T[K]>> };
}

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
}

declare global {
  var __kaasuMongooseCache: MongooseCache | undefined;
}

const cached: MongooseCache = globalThis.__kaasuMongooseCache ?? {
  conn: null,
  promise: null,
};

if (!globalThis.__kaasuMongooseCache) {
  globalThis.__kaasuMongooseCache = cached;
}

export async function connectDB(): Promise<typeof mongoose> {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error(
      'MONGODB_URI environment variable is not defined. See .env.example for setup instructions.',
    );
  }

  if (cached.conn && mongoose.connection.readyState === 1) {
    return cached.conn;
  }

  if (!cached.promise) {
    cached.promise = mongoose
      .connect(uri, {
        bufferCommands: false,
        maxPoolSize: 10,
        serverSelectionTimeoutMS: 8000,
        socketTimeoutMS: 30000,
      })
      .then((m) => m);
  }

  try {
    cached.conn = await cached.promise;
  } finally {
    // A settled promise must not be reused after a disconnected connection.
    cached.promise = null;
  }

  return cached.conn;
}

/**
 * Checks real MongoDB connection health without fabricating status.
 */
export async function checkDatabaseHealth(): Promise<boolean> {
  try {
    await connectDB();
    if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
      return false;
    }
    const ping = await mongoose.connection.db.admin().ping();
    return Boolean(ping && ping.ok === 1);
  } catch {
    return false;
  }
}

let standaloneWarningLogged = false;

/**
 * Runs a multi-document financial operation inside a MongoDB ACID transaction.
 *
 * IMPORTANT: Never silently falls back to non-transactional writes.
 * In local development ONLY, you may explicitly opt in via
 * `ALLOW_UNSAFE_STANDALONE_DB=true` to run against a standalone local MongoDB.
 * That flag is ignored in production (`NODE_ENV=production`).
 */
export async function withDbTransaction<T>(fn: (session: ClientSession) => Promise<T>): Promise<T> {
  await connectDB();

  const allowStandaloneDev =
    process.env.NODE_ENV !== 'production' && process.env.ALLOW_UNSAFE_STANDALONE_DB === 'true';

  const currentSession = transactionScope.getStore();
  if (currentSession) return fn(currentSession);
  if (allowStandaloneDev) {
    if (!standaloneWarningLogged) {
      standaloneWarningLogged = true;
      console.warn('[KAASU_DEV_WARNING] Standalone mode disables financial atomicity.');
    }
    const session = await mongoose.startSession();
    try {
      return await fn(session);
    } finally {
      await session.endSession();
    }
  }
  try {
    return await mongoose.connection.transaction(
      (session) => transactionScope.run(session, () => fn(session)),
      {
        readConcern: { level: 'snapshot' },
        writeConcern: { w: 'majority' },
        readPreference: 'primary',
      },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes('Transaction numbers are only allowed on a replica set')) {
      throw new Error(
        'Database transactions require a MongoDB Replica Set. Configure rs0 or use MongoDB Atlas.',
      );
    }
    throw error;
  }
}

export function resetMongooseCacheForTests(): void {
  cached.conn = null;
  cached.promise = null;
}
