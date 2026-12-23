'use client';

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(message: string, status: number, code = 'API_ERROR', details?: unknown) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function createIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `kaasu-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

// Session-scoped in-memory GET cache (never persisted to disk or SW cache).
// Automatically invalidated on any write mutation, explicit refresh, or 401.
const MAX_CACHE_ENTRIES = 60;
const getCache = new Map<string, unknown>();
const inFlightGets = new Map<string, Promise<unknown>>();
let cacheGeneration = 0;
let sessionGeneration = 0;

export function readCachedGet<T>(url: string): T | undefined {
  return getCache.get(url) as T | undefined;
}

export function invalidateApiCache(): void {
  cacheGeneration++;
  getCache.clear();
  inFlightGets.clear();
}

function writeCachedGet(url: string, data: unknown): void {
  if (getCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = getCache.keys().next().value;
    if (oldestKey !== undefined) getCache.delete(oldestKey);
  }
  getCache.set(url, data);
}

async function performFetch<T>(
  url: string,
  options: RequestInit & { idempotencyKey?: string } = {},
): Promise<T> {
  const requestSession = sessionGeneration;
  const { idempotencyKey, headers, ...rest } = options;
  const mergedHeaders = new Headers(headers);
  if (!mergedHeaders.has('Content-Type') && rest.body && typeof rest.body === 'string') {
    mergedHeaders.set('Content-Type', 'application/json');
  }
  if (idempotencyKey) {
    mergedHeaders.set('Idempotency-Key', idempotencyKey);
  }

  const res = await fetch(url, {
    ...rest,
    headers: mergedHeaders,
    credentials: 'same-origin',
  });

  const json = await res.json().catch(() => null);

  if (requestSession !== sessionGeneration)
    throw new ApiClientError('Session changed. Please retry.', 409, 'SESSION_CHANGED');
  if (!res.ok || json?.ok !== true || !Object.prototype.hasOwnProperty.call(json, 'data')) {
    if (res.status === 401) {
      resetApiSession();
      if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
        window.location.assign(
          `/login?callbackUrl=${encodeURIComponent(window.location.pathname + window.location.search)}`,
        );
      }
    }
    const message =
      json?.error?.message ||
      (res.ok
        ? 'The server response could not be verified. Retry the same operation.'
        : `Request failed with status ${res.status}`);
    const code = json?.error?.code || 'HTTP_ERROR';
    throw new ApiClientError(message, res.status, code, json?.error?.details);
  }

  return json.data as T;
}

// Keep the same operation key when a response is lost and the user retries the form.
const retryKeys = new Map<string, string>();
const pendingRequests = new Map<string, Promise<unknown>>();

/** Session loss must clear retries as well as cached reads. */
export function resetApiSession(): void {
  sessionGeneration++;
  invalidateApiCache();
  retryKeys.clear();
  pendingRequests.clear();
}

export async function apiFetch<T>(
  url: string,
  options: RequestInit & { idempotencyKey?: string } = {},
): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();

  // Deduplicate concurrent identical GET requests and keep an in-memory snapshot for instant navigation.
  if (method === 'GET' && !options.idempotencyKey) {
    const existing = inFlightGets.get(url);
    if (existing) return existing as Promise<T>;

    const generation = cacheGeneration;
    const request = performFetch<T>(url, options)
      .then((data) => {
        // A pre-mutation or previous-session response must not repopulate the cache.
        if (generation === cacheGeneration) writeCachedGet(url, data);
        return data;
      })
      .finally(() => {
        if (inFlightGets.get(url) === request) inFlightGets.delete(url);
      });
    inFlightGets.set(url, request);
    return request;
  }

  if (!options.idempotencyKey) {
    const result = await performFetch<T>(url, options);
    invalidateApiCache();
    return result;
  }

  const signature = `${method}:${url}:${String(options.body || '')}`;
  const pending = pendingRequests.get(signature);
  if (pending) return pending as Promise<T>;
  const idempotencyKey = retryKeys.get(signature) || options.idempotencyKey;
  if (retryKeys.size > 100) retryKeys.delete(retryKeys.keys().next().value!);
  retryKeys.set(signature, idempotencyKey);
  const request = performFetch<T>(url, { ...options, idempotencyKey })
    .then((result) => {
      if (pendingRequests.get(signature) === request) retryKeys.delete(signature);
      invalidateApiCache();
      return result;
    })
    .catch((error) => {
      if (
        error instanceof ApiClientError &&
        error.status >= 400 &&
        error.status < 500 &&
        error.status !== 409 &&
        pendingRequests.get(signature) === request
      )
        retryKeys.delete(signature);
      throw error;
    })
    .finally(() => {
      if (pendingRequests.get(signature) === request) pendingRequests.delete(signature);
    });
  pendingRequests.set(signature, request);
  return request;
}
