import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';

const TOKEN_KEY = 'kaasu_auth_token';
const API_URL_KEY = 'kaasu_api_base_url';
const DEFAULT_API_URL =
  (Constants.expoConfig?.extra?.apiBaseUrl as string | undefined) || 'https://kaasu-one-beta.vercel.app';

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
    if (savedUrl && /^https?:\/\//i.test(savedUrl)) {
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
  const response = await fetch(url, { ...rest, headers });

  if (response.status === 401 && !skipAuthRedirect) {
    await setAuthToken(null);
    unauthorizedHandler?.();
    throw new ApiError('Session expired. Please sign in again.', 401);
  }

  let json: { success?: boolean; data?: T; error?: { message?: string } } | null = null;
  try {
    json = (await response.json()) as { success?: boolean; data?: T; error?: { message?: string } };
  } catch {
    if (!response.ok) {
      throw new ApiError(`Request failed (${response.status})`, response.status);
    }
  }

  if (!response.ok || (json && json.success === false)) {
    throw new ApiError(
      json?.error?.message || `Request failed with status ${response.status}`,
      response.status,
    );
  }

  return (json?.data ?? json) as T;
}

export async function apiFetchText(path: string): Promise<string> {
  const url = `${cachedApiUrl}${path.startsWith('/') ? path : `/${path}`}`;
  const response = await fetch(url, {
    headers: {
      ...(cachedToken ? { Authorization: `Bearer ${cachedToken}` } : {}),
    },
  });
  if (!response.ok) {
    throw new ApiError(`Export failed (${response.status})`, response.status);
  }
  return response.text();
}
