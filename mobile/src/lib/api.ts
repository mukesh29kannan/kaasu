import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';

const TOKEN_KEY = 'kaasu_auth_token';
const API_URL_KEY = 'kaasu_api_base_url';
const DEFAULT_API_URL =
  (Constants.expoConfig?.extra?.apiBaseUrl as string | undefined) ||
  'https://kaasu-one-beta.vercel.app';

let cachedToken: string | null = null;
let cachedApiUrl: string = DEFAULT_API_URL;
let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(fn: (() => void) | null) {
  unauthorizedHandler = fn;
}

export async function initApiClient(): Promise<{ token: string | null; apiUrl: string }> {
  try {
    const [token, savedUrl] = await Promise.all([
      SecureStore.getItemAsync(TOKEN_KEY),
      AsyncStorage.getItem(API_URL_KEY),
    ]);
    cachedToken = token;
    if (
      __DEV__ &&
      savedUrl &&
      (/^https?:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2)(:\d+)?$/.test(savedUrl) ||
        savedUrl === DEFAULT_API_URL)
    ) {
      cachedApiUrl = savedUrl.replace(/\/+$/, '');
    }
  } catch {
    // Keep safe defaults
  }
  return { token: cachedToken, apiUrl: cachedApiUrl };
}

export function getApiBaseUrl(): string {
  return cachedApiUrl;
}

export async function setApiBaseUrl(url: string): Promise<void> {
  const clean = url.trim().replace(/\/+$/, '');
  if (!__DEV__ || cachedToken)
    throw new Error('Server changes are only available in development while signed out.');
  if (clean && !/^https?:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2)(:\d+)?$/.test(clean))
    throw new Error('Use a local development server.');
  cachedApiUrl = clean || DEFAULT_API_URL;
  await AsyncStorage.setItem(API_URL_KEY, cachedApiUrl);
}

export async function setAuthToken(token: string | null): Promise<void> {
  cachedToken = token;
  if (token) {
    await SecureStore.setItemAsync(TOKEN_KEY, token);
  } else {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
  }
}

// Scope is a storage isolation key, never proof of server authorization.
export function getAuthScope(): string | null {
  try {
    const part = cachedToken?.split('.')[1];
    if (!part) return null;
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    let bits = 0,
      count = 0,
      decoded = '';
    for (const c of part) {
      const v = alphabet.indexOf(c);
      if (v < 0) break;
      bits = (bits << 6) | v;
      count += 6;
      if (count >= 8) {
        count -= 8;
        decoded += String.fromCharCode((bits >> count) & 255);
      }
    }
    const sub = JSON.parse(decoded).sub;
    return typeof sub === 'string' && /^[a-f0-9]{24}$/i.test(sub) ? sub : null;
  } catch {
    return null;
  }
}

export function getAuthToken(): string | null {
  return cachedToken;
}

export function createIdempotencyKey(): string {
  return `rn-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { idempotencyKey?: string; skipAuthRedirect?: boolean } = {},
): Promise<T> {
  const { idempotencyKey, skipAuthRedirect, headers: extraHeaders, ...rest } = options;
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(rest.body ? { 'Content-Type': 'application/json' } : {}),
    ...(cachedToken ? { Authorization: `Bearer ${cachedToken}` } : {}),
    ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
    ...(extraHeaders as Record<string, string> | undefined),
  };

  const url = `${cachedApiUrl}${path.startsWith('/') ? path : `/${path}`}`;
  const requestToken = cachedToken;
  const response = await fetch(url, { ...rest, headers });
  if (requestToken !== cachedToken) throw new ApiError('Session changed. Please retry.', 409);

  if (response.status === 401 && !skipAuthRedirect) {
    await setAuthToken(null);
    unauthorizedHandler?.();
    throw new ApiError('Session expired. Please sign in again.', 401);
  }

  let json: { ok?: boolean; data?: T; error?: { message?: string } } | null = null;
  try {
    json = (await response.json()) as { ok?: boolean; data?: T; error?: { message?: string } };
  } catch {
    if (!response.ok) {
      throw new ApiError(`Request failed (${response.status})`, response.status);
    }
  }

  if (requestToken !== cachedToken) throw new ApiError('Session changed. Please retry.', 409);
  if (!response.ok || json?.ok !== true || !Object.prototype.hasOwnProperty.call(json, 'data')) {
    throw new ApiError(
      json?.error?.message ||
        (response.ok
          ? 'The server response could not be verified. Retry the same operation.'
          : `Request failed with status ${response.status}`),
      response.ok ? 502 : response.status,
    );
  }

  return json.data as T;
}

export async function apiFetchText(path: string): Promise<string> {
  const requestToken = cachedToken;
  const url = `${cachedApiUrl}${path.startsWith('/') ? path : `/${path}`}`;
  const response = await fetch(url, {
    headers: {
      ...(cachedToken ? { Authorization: `Bearer ${cachedToken}` } : {}),
    },
  });
  if (!response.ok) {
    throw new ApiError(`Export failed (${response.status})`, response.status);
  }
  const result = await response.text();
  if (requestToken !== cachedToken) throw new ApiError('Session changed. Please retry.', 409);
  return result;
}
