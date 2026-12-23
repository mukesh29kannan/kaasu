import { describe, it, expect, vi, afterEach } from 'vitest';
import { apiFetch, invalidateApiCache, readCachedGet, resetApiSession } from '@/lib/api/client';

afterEach(() => {
  resetApiSession();
  vi.unstubAllGlobals();
});

describe('financial request retries & GET deduplication', () => {
  it('reuses an operation key after a lost response and releases it after success', async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('Network unavailable'))
      .mockResolvedValue(
        new Response(JSON.stringify({ ok: true, data: { id: 'one' } }), { status: 201 }),
      );
    vi.stubGlobal('fetch', fetchMock);
    const request = { method: 'POST', body: '{"amount":"12.50"}', idempotencyKey: 'initial' };
    await expect(apiFetch('/api/retry-test', request)).rejects.toThrow(/Network/);
    await apiFetch('/api/retry-test', { ...request, idempotencyKey: 'new-click' });
    expect(fetchMock.mock.calls[1]?.[1].headers.get('Idempotency-Key')).toBe('initial');
  });

  it('coalesces simultaneous form submissions', async () => {
    let resolve!: (response: Response) => void;
    const fetchMock = vi.fn().mockReturnValue(
      new Promise<Response>((r) => {
        resolve = r;
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const a = apiFetch('/api/concurrent-test', {
      method: 'POST',
      body: '{}',
      idempotencyKey: 'one',
    });
    const b = apiFetch('/api/concurrent-test', {
      method: 'POST',
      body: '{}',
      idempotencyKey: 'two',
    });
    resolve(new Response(JSON.stringify({ ok: true, data: { id: 'same' } })));
    expect(await a).toEqual(await b);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('deduplicates concurrent GET requests and invalidates cache after mutations', async () => {
    let resolveGet!: (response: Response) => void;
    const fetchMock = vi
      .fn()
      .mockReturnValueOnce(
        new Promise<Response>((r) => {
          resolveGet = r;
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true, data: { updated: true } }), { status: 200 }),
      );
    vi.stubGlobal('fetch', fetchMock);

    const p1 = apiFetch<{ total: number }>('/api/dashboard-test');
    const p2 = apiFetch<{ total: number }>('/api/dashboard-test');
    resolveGet(new Response(JSON.stringify({ ok: true, data: { total: 4200 } }), { status: 200 }));

    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1).toEqual({ total: 4200 });
    expect(r2).toEqual({ total: 4200 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(readCachedGet<{ total: number }>('/api/dashboard-test')).toEqual({ total: 4200 });

    await apiFetch('/api/transactions-test', { method: 'POST', body: '{}' });
    expect(readCachedGet('/api/dashboard-test')).toBeUndefined();
  });

  it('does not let an invalidated GET overwrite a newer snapshot or remove its in-flight request', async () => {
    const resolvers: ((response: Response) => void)[] = [];
    const fetchMock = vi.fn(() => new Promise<Response>((resolve) => resolvers.push(resolve)));
    vi.stubGlobal('fetch', fetchMock);
    const url = '/api/dashboard-generation';
    const old = apiFetch(url);
    invalidateApiCache();
    const fresh = apiFetch(url);
    resolvers[0]!(new Response(JSON.stringify({ ok: true, data: 'old' })));
    await old;
    expect(readCachedGet(url)).toBeUndefined();
    const deduplicated = apiFetch(url);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    resolvers[1]!(new Response(JSON.stringify({ ok: true, data: 'fresh' })));
    expect(await fresh).toBe('fresh');
    expect(await deduplicated).toBe('fresh');
    expect(readCachedGet(url)).toBe('fresh');
  });
  it('discards previous-session responses and does not reuse their financial operation keys', async () => {
    const resolvers: ((response: Response) => void)[] = [];
    const fetchMock = vi.fn(
      (_url: string, _init: RequestInit) =>
        new Promise<Response>((resolve) => resolvers.push(resolve)),
    );
    vi.stubGlobal('fetch', fetchMock);
    const first = apiFetch('/api/entries', { method: 'POST', body: '{}', idempotencyKey: 'old' });
    resetApiSession();
    const second = apiFetch('/api/entries', { method: 'POST', body: '{}', idempotencyKey: 'new' });
    const oldResult = expect(first).rejects.toThrow(/Session changed/);
    resolvers[0]!(new Response(JSON.stringify({ ok: true, data: 'old' })));
    await oldResult;
    const repeated = apiFetch('/api/entries', {
      method: 'POST',
      body: '{}',
      idempotencyKey: 'third',
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(new Headers(fetchMock.mock.calls[1]?.[1].headers).get('Idempotency-Key')).toBe('new');
    resolvers[1]!(new Response(JSON.stringify({ ok: true, data: 'new' })));
    expect(await second).toBe('new');
    expect(await repeated).toBe('new');
  });
  it('does not treat a malformed successful HTTP response as a recorded transaction', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ unexpected: true }))),
    );
    await expect(
      apiFetch('/api/entries', { method: 'POST', body: '{}', idempotencyKey: 'test' }),
    ).rejects.toThrow(/could not be verified/);
  });
});
