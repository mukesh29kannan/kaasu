import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiFetch, ApiError, getAuthScope } from '@/lib/api';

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
  needsReview?: boolean;
}
export interface FlushResult {
  syncedCount: number;
  droppedCount: number;
  remainingCount: number;
  unauthorized: boolean;
  reviewCount: number;
}

// SecureStore stores encrypted values on-device. Chunk the payload rather than
// relying on platform-specific maximum item sizes. Commit the manifest last.
type Manifest = { generation: string; chunks: number };
const serial = new Map<string, Promise<unknown>>();
function serialize<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const previous = serial.get(key) ?? Promise.resolve();
  const next = previous.catch(() => {}).then(fn);
  serial.set(key, next);
  void next
    .finally(() => {
      if (serial.get(key) === next) serial.delete(key);
    })
    .catch(() => {});
  return next;
}
function keyFor(owner: string, key: string) {
  return (
    'kaasu.v2.' +
    owner +
    '.' +
    Array.from(key)
      .map((c) => c.charCodeAt(0).toString(16).padStart(4, '0'))
      .join('')
  );
}
async function manifest(key: string): Promise<Manifest | null> {
  const data = await SecureStore.getItemAsync(key);
  return data ? (JSON.parse(data) as Manifest) : null;
}
async function read<T>(key: string): Promise<T | null> {
  const m = await manifest(key);
  if (!m) return null;
  let raw = '';
  for (let i = 0; i < m.chunks; i++) {
    const chunk = await SecureStore.getItemAsync(key + '.' + m.generation + '.' + i);
    if (chunk == null) throw new Error('Local record could not be read');
    raw += chunk;
  }
  return JSON.parse(raw) as T;
}
async function write(key: string, value: unknown): Promise<void> {
  const previous = await manifest(key);
  const raw = JSON.stringify(value);
  const generation = Date.now().toString(36) + Math.random().toString(36).slice(2);
  // ASCII-safe JSON keeps each encrypted chunk small, including non-Latin input.
  const encoded = raw.replace(
    /[^\x00-\x7F]/g,
    (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'),
  );
  const chunks = Math.ceil(encoded.length / 1000);
  let written = 0;
  try {
    for (; written < chunks; written++) {
      await SecureStore.setItemAsync(
        key + '.' + generation + '.' + written,
        encoded.slice(written * 1000, (written + 1) * 1000),
      );
    }
    await SecureStore.setItemAsync(key, JSON.stringify({ generation, chunks }));
  } catch (error) {
    for (let i = 0; i < written; i++)
      await SecureStore.deleteItemAsync(key + '.' + generation + '.' + i).catch(() => {});
    throw error;
  }
  if (previous)
    for (let i = 0; i < previous.chunks; i++)
      await SecureStore.deleteItemAsync(key + '.' + previous.generation + '.' + i).catch(() => {});
}
function queueKey(owner: string) {
  return keyFor(owner, 'queue');
}
async function queue(owner: string) {
  return (await read<QueuedMutation[]>(queueKey(owner))) ?? [];
}
function requireOwner() {
  const owner = getAuthScope();
  if (!owner) throw new Error('Sign in to save local entries.');
  return owner;
}

export function isLikelyNetworkError(err: unknown): boolean {
  if (err instanceof ApiError) return false;
  if (err instanceof TypeError) return true;
  return (
    err instanceof Error &&
    /network|failed to fetch|timed?\s*out|offline|internet|abort|econn|enotfound/i.test(err.message)
  );
}
export async function readCachedJson<T>(key: string): Promise<T | null> {
  const owner = getAuthScope();
  if (!owner) return null;
  const k = keyFor(owner, 'cache.' + key);
  try {
    const result = await serialize(k, () => read<T>(k));
    return getAuthScope() === owner ? result : null;
  } catch {
    return null;
  }
}
export async function writeCachedJson<T>(key: string, value: T): Promise<void> {
  const owner = getAuthScope();
  if (!owner) return;
  const k = keyFor(owner, 'cache.' + key);
  // Bound large snapshots; never use a plaintext fallback.
  if (JSON.stringify(value).length > 100000) return;
  await serialize(k, () => write(k, value)).catch(() => {});
}
// Old caches were not account scoped. Never read them into a session.
// Preserve legacy pending records without automatically attributing them to any user.
export async function inspectLegacyOfflineData(): Promise<boolean> {
  const keys = await AsyncStorage.getAllKeys();
  const oldCaches = keys.filter((k) => k.startsWith('kaasu_cache:'));
  if (oldCaches.length) await AsyncStorage.multiRemove(oldCaches);
  const quarantine = 'kaasu.v2.legacy-quarantine';
  return serialize(quarantine, async () => {
    const raw = await AsyncStorage.getItem('kaasu_offline_queue_v1');
    if (raw) {
      // Retain exact bytes without claiming an owner. Commit encrypted storage first.
      await write(quarantine, raw);
      await AsyncStorage.removeItem('kaasu_offline_queue_v1');
    }
    const saved = await read<string>(quarantine);
    if (!saved) return false;
    try {
      return (JSON.parse(saved) as unknown[]).length > 0;
    } catch {
      return true;
    }
  });
}
// Encrypted snapshots are inaccessible from a different signed-in owner.
export async function clearOfflineCaches(): Promise<void> {}
export async function getOfflineQueue(): Promise<QueuedMutation[]> {
  const owner = getAuthScope();
  if (!owner) return [];
  const result = await serialize(queueKey(owner), () => queue(owner));
  return getAuthScope() === owner ? result : [];
}
export async function enqueueOfflineMutation(
  input: Pick<QueuedMutation, 'path' | 'method' | 'body' | 'idempotencyKey' | 'label'>,
): Promise<QueuedMutation[]> {
  const owner = requireOwner(),
    k = queueKey(owner);
  return serialize(k, async () => {
    const items = await queue(owner);
    if (items.some((i) => i.idempotencyKey === input.idempotencyKey)) return items;
    const item: QueuedMutation = {
      ...input,
      id: Date.now().toString(36) + '-' + Math.random().toString(36).slice(2),
      createdAt: new Date().toISOString(),
      attempts: 0,
    };
    const next = [...items, item];
    await write(k, next); // Storage failure is visible; never pretend it was queued.
    return next;
  });
}
export async function removeOfflineMutation(id: string): Promise<QueuedMutation[]> {
  const owner = requireOwner(),
    k = queueKey(owner);
  return serialize(k, async () => {
    const next = (await queue(owner)).filter((i) => i.id !== id);
    await write(k, next);
    return next;
  });
}
export async function clearOfflineQueue(): Promise<void> {
  const owner = getAuthScope();
  if (owner) await serialize(queueKey(owner), () => write(queueKey(owner), []));
}

const flights = new Map<string, Promise<FlushResult>>();
export async function flushOfflineQueue(): Promise<FlushResult> {
  const owner = getAuthScope();
  const empty: FlushResult = {
    syncedCount: 0,
    droppedCount: 0,
    remainingCount: 0,
    unauthorized: !owner,
    reviewCount: 0,
  };
  if (!owner) return empty;
  const existing = flights.get(owner);
  if (existing) return existing;
  const k = queueKey(owner);
  const flight = serialize(k, async () => {
    let items = await queue(owner);
    const result = { ...empty };
    for (const item of [...items]) {
      if (getAuthScope() !== owner) {
        result.unauthorized = true;
        break;
      }
      if (item.needsReview) continue;
      // The server retains replay keys for 24h. Older unknown outcomes need
      // explicit reconciliation, not a potentially duplicate automatic debit.
      if (Date.now() - Date.parse(item.createdAt) >= 23 * 3600000) {
        items = items.map((i) =>
          i.id === item.id
            ? {
                ...i,
                needsReview: true,
                lastError: 'Older entry: check your ledger before recording again.',
              }
            : i,
        );
        await write(k, items);
        continue;
      }
      try {
        await apiFetch(item.path, {
          method: item.method,
          body: item.body,
          idempotencyKey: item.idempotencyKey,
        });
        const next = items.filter((i) => i.id !== item.id);
        await write(k, next);
        items = next;
        result.syncedCount++;
      } catch (err) {
        if (getAuthScope() !== owner || (err instanceof ApiError && err.status === 401)) {
          result.unauthorized = true;
          break;
        }
        const temporary =
          isLikelyNetworkError(err) ||
          (err instanceof ApiError &&
            (err.status >= 500 || err.status === 408 || err.status === 429));
        items = items.map((i) =>
          i.id === item.id
            ? {
                ...i,
                attempts: i.attempts + 1,
                needsReview: !temporary,
                lastError: err instanceof Error ? err.message : 'Sync failed',
              }
            : i,
        );
        await write(k, items);
        if (temporary) break;
      }
    }
    result.reviewCount = items.filter((i) => i.needsReview).length;
    result.remainingCount = items.length;
    return result;
  }).finally(() => flights.delete(owner));
  flights.set(owner, flight);
  return flight;
}
