import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiFetch, ApiError } from '@/lib/api';

const OFFLINE_QUEUE_KEY = 'kaasu_offline_queue_v1';
const CACHE_PREFIX = 'kaasu_cache:';

export interface QueuedMutation {
  id: string;
  path: string;
  method: 'POST' | 'PATCH' | 'DELETE';
  body: string;
  idempotencyKey: string;
  label: string;
  createdAt: string;
  attempts: number;
  lastError?: string;
}

export interface FlushResult {
  syncedCount: number;
  droppedCount: number;
  remainingCount: number;
  unauthorized: boolean;
}

let flushInFlight: Promise<FlushResult> | null = null;

export function isLikelyNetworkError(err: unknown): boolean {
  if (err instanceof ApiError) {
    return false;
  }
  if (err instanceof TypeError) {
    return true;
  }
  if (err instanceof Error) {
    return /network|failed to fetch|timed?\s*out|offline|internet|abort|econn|enotfound/i.test(
      err.message,
    );
  }
  return false;
}

// --- Offline Response Cache ---

export async function readCachedJson<T>(key: string): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(`${CACHE_PREFIX}${key}`);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export async function writeCachedJson<T>(key: string, value: T): Promise<void> {
  try {
    await AsyncStorage.setItem(`${CACHE_PREFIX}${key}`, JSON.stringify(value));
  } catch {
    // Non-blocking
  }
}

export async function clearOfflineCaches(): Promise<void> {
  try {
    const keys = await AsyncStorage.getAllKeys();
    const toRemove = keys.filter((k) => k.startsWith(CACHE_PREFIX));
    if (toRemove.length > 0) {
      await AsyncStorage.multiRemove(toRemove);
    }
  } catch {
    // Non-blocking
  }
}

// --- Persistent Offline Mutation Queue ---

export async function getOfflineQueue(): Promise<QueuedMutation[]> {
  try {
    const raw = await AsyncStorage.getItem(OFFLINE_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as QueuedMutation[]) : [];
  } catch {
    return [];
  }
}

async function saveOfflineQueue(items: QueuedMutation[]): Promise<void> {
  try {
    if (items.length === 0) {
      await AsyncStorage.removeItem(OFFLINE_QUEUE_KEY);
    } else {
      await AsyncStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(items));
    }
  } catch {
    // Non-blocking
  }
}

export async function enqueueOfflineMutation(input: {
  path: string;
  method: 'POST' | 'PATCH' | 'DELETE';
  body: string;
  idempotencyKey: string;
  label: string;
}): Promise<QueuedMutation[]> {
  const queue = await getOfflineQueue();
  // Deduplicate by idempotencyKey
  if (queue.some((item) => item.idempotencyKey === input.idempotencyKey)) {
    return queue;
  }
  const nextItem: QueuedMutation = {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    path: input.path,
    method: input.method,
    body: input.body,
    idempotencyKey: input.idempotencyKey,
    label: input.label,
    createdAt: new Date().toISOString(),
    attempts: 0,
  };
  const next = [...queue, nextItem];
  await saveOfflineQueue(next);
  return next;
}

export async function removeOfflineMutation(id: string): Promise<QueuedMutation[]> {
  const queue = await getOfflineQueue();
  const next = queue.filter((item) => item.id !== id);
  await saveOfflineQueue(next);
  return next;
}

export async function clearOfflineQueue(): Promise<void> {
  try {
    await AsyncStorage.removeItem(OFFLINE_QUEUE_KEY);
  } catch {
    // Non-blocking
  }
}

export async function flushOfflineQueue(): Promise<FlushResult> {
  if (flushInFlight) {
    return flushInFlight;
  }

  flushInFlight = (async () => {
    const queue = await getOfflineQueue();
    if (queue.length === 0) {
      return { syncedCount: 0, droppedCount: 0, remainingCount: 0, unauthorized: false };
    }

    let syncedCount = 0;
    let droppedCount = 0;
    let unauthorized = false;
    const remaining: QueuedMutation[] = [];

    for (let i = 0; i < queue.length; i += 1) {
      const item = queue[i]!;
      try {
        await apiFetch(item.path, {
          method: item.method,
          idempotencyKey: item.idempotencyKey,
          body: item.body,
        });
        syncedCount += 1;
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          unauthorized = true;
          remaining.push(item, ...queue.slice(i + 1));
          break;
        }
        if (isLikelyNetworkError(err) || (err instanceof ApiError && (err.status >= 500 || err.status === 408 || err.status === 429))) {
          remaining.push(
            {
              ...item,
              attempts: item.attempts + 1,
              lastError: err instanceof Error ? err.message : 'Waiting for connection',
            },
            ...queue.slice(i + 1),
          );
          break;
        }
        // Permanent 4xx validation/conflict error: drop so it does not block the queue
        droppedCount += 1;
      }
    }

    await saveOfflineQueue(remaining);
    return {
      syncedCount,
      droppedCount,
      remainingCount: remaining.length,
      unauthorized,
    };
  })().finally(() => {
    flushInFlight = null;
  });

  return flushInFlight;
}
