import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  owner: 'owner-a' as string | null,
  secure: new Map<string, string>(),
  legacy: new Map<string, string>(),
  failWrite: false,
  fetch: vi.fn(),
}));
vi.mock('expo-secure-store', () => ({
  getItemAsync: async (key: string) => state.secure.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => {
    if (state.failWrite) throw new Error('Secure storage unavailable');
    state.secure.set(key, value);
  },
  deleteItemAsync: async (key: string) => {
    state.secure.delete(key);
  },
}));
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getAllKeys: async () => [...state.legacy.keys()],
    getItem: async (key: string) => state.legacy.get(key) ?? null,
    removeItem: async (key: string) => {
      state.legacy.delete(key);
    },
    multiRemove: async (keys: string[]) => {
      keys.forEach((k) => state.legacy.delete(k));
    },
  },
}));
vi.mock('@/lib/api', () => ({
  getAuthScope: () => state.owner,
  apiFetch: state.fetch,
  ApiError: class ApiError extends Error {
    constructor(
      message: string,
      public status: number,
    ) {
      super(message);
    }
  },
}));
import { ApiError } from '@/lib/api';
import {
  enqueueOfflineMutation,
  flushOfflineQueue,
  getOfflineQueue,
  inspectLegacyOfflineData,
  readCachedJson,
  writeCachedJson,
} from '@/lib/offline-queue';

const entry = {
  path: '/api/transactions',
  method: 'POST' as const,
  body: '{"description":"காசு"}',
  idempotencyKey: 'stable-key',
  label: 'Offline expense',
};

beforeEach(() => {
  state.owner = 'owner-a';
  state.secure.clear();
  state.legacy.clear();
  state.failWrite = false;
  state.fetch.mockReset();
  vi.useRealTimers();
});

describe('Account-scoped offline records', () => {
  it('isolates caches and pending records between accounts and preserves them on sign-out', async () => {
    await enqueueOfflineMutation(entry);
    await writeCachedJson('dashboard', { balance: 100 });
    state.owner = null;
    expect(await getOfflineQueue()).toEqual([]);
    expect(await readCachedJson('dashboard')).toBeNull();
    state.owner = 'owner-b';
    expect(await getOfflineQueue()).toEqual([]);
    expect(await readCachedJson('dashboard')).toBeNull();
    state.owner = 'owner-a';
    expect((await getOfflineQueue())[0]?.body).toBe(entry.body);
    expect(await readCachedJson('dashboard')).toEqual({ balance: 100 });
  });
  it('deduplicates queued keys and retains failed entries for explicit review', async () => {
    await Promise.all([enqueueOfflineMutation(entry), enqueueOfflineMutation(entry)]);
    expect(await getOfflineQueue()).toHaveLength(1);
    state.fetch.mockRejectedValue(new ApiError('Account archived', 400));
    expect(await flushOfflineQueue()).toMatchObject({
      reviewCount: 1,
      remainingCount: 1,
      syncedCount: 0,
    });
    expect((await getOfflineQueue())[0]?.needsReview).toBe(true);
    await flushOfflineQueue();
    expect(state.fetch).toHaveBeenCalledTimes(1);
  });
  it('replays a recent entry only once with the same key, but never blindly replays an old unknown outcome', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-22T00:00:00Z'));
    await enqueueOfflineMutation(entry);
    state.fetch.mockResolvedValue({});
    expect(await flushOfflineQueue()).toMatchObject({ syncedCount: 1, remainingCount: 0 });
    expect(state.fetch).toHaveBeenCalledWith(
      entry.path,
      expect.objectContaining({ idempotencyKey: entry.idempotencyKey }),
    );
    await enqueueOfflineMutation({ ...entry, idempotencyKey: 'old' });
    vi.setSystemTime(new Date('2026-12-23T00:00:00Z'));
    expect(await flushOfflineQueue()).toMatchObject({ reviewCount: 1, remainingCount: 1 });
    expect(state.fetch).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });
  it('does not report an entry saved if encrypted storage cannot persist it', async () => {
    state.failWrite = true;
    await expect(enqueueOfflineMutation(entry)).rejects.toThrow('Secure storage unavailable');
    expect(await getOfflineQueue()).toEqual([]);
  });
  it('preserves legacy unscoped data in quarantine without replaying it or loading old cached balances', async () => {
    state.legacy.set('kaasu_offline_queue_v1', JSON.stringify([entry]));
    state.legacy.set('kaasu_cache:dashboard', '{"balance":999}');
    expect(await inspectLegacyOfflineData()).toBe(true);
    expect(state.legacy.size).toBe(0);
    expect(await getOfflineQueue()).toEqual([]);
    expect(await readCachedJson('dashboard')).toBeNull();
    expect(await inspectLegacyOfflineData()).toBe(true);
  });
});
