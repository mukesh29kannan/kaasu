import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('expo-secure-store', () => ({
  getItemAsync: async () => null,
  setItemAsync: async () => undefined,
  deleteItemAsync: async () => undefined,
}));
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: { getItem: async () => null, setItem: async () => undefined },
}));
vi.mock('expo-constants', () => ({ default: { expoConfig: {} } }));

import { apiFetch, setAuthToken } from '@/lib/api';

describe('native response verification', () => {
  beforeEach(async () => {
    await setAuthToken('test-session');
  });
  afterEach(() => vi.unstubAllGlobals());
  it('preserves the API envelope and allows explicit null data', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true, data: null }))),
    );
    expect(await apiFetch('/api/test')).toBeNull();
  });
  it('does not claim a mutation succeeded if a proxy returned HTML or an error envelope', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('<html>Unavailable</html>'))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: false, error: { message: 'Not saved' } })),
      );
    vi.stubGlobal('fetch', fetchMock);
    await expect(apiFetch('/api/transactions', { method: 'POST' })).rejects.toMatchObject({
      status: 502,
    });
    await expect(apiFetch('/api/transactions', { method: 'POST' })).rejects.toThrow('Not saved');
  });
  it('rejects a delayed previous-session financial response', async () => {
    let resolve!: (response: Response) => void;
    vi.stubGlobal(
      'fetch',
      vi.fn(
        () =>
          new Promise<Response>((r) => {
            resolve = r;
          }),
      ),
    );
    const pending = apiFetch('/api/dashboard');
    await setAuthToken('other-session');
    resolve(new Response(JSON.stringify({ ok: true, data: 'old-session-data' })));
    await expect(pending).rejects.toThrow(/Session changed/);
  });
});
