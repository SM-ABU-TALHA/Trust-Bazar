import { API_BASE, APP_PLATFORM, APP_VERSION } from './config';
import { session } from './session';
import type { User } from './types';

export interface FieldError {
  field: string;
  code: string;
  message?: string;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fields?: FieldError[];
  readonly retryAfter?: number;

  constructor(input: {
    status: number;
    code: string;
    message: string;
    fields?: FieldError[];
    retryAfter?: number;
  }) {
    super(input.message);
    this.name = 'ApiError';
    this.status = input.status;
    this.code = input.code;
    this.fields = input.fields;
    this.retryAfter = input.retryAfter;
  }
}

type UpgradeHandler = () => void;
let upgradeHandler: UpgradeHandler | null = null;

/** Root layout registers this to push the force-update screen on HTTP 426. */
export function onUpgradeRequired(handler: UpgradeHandler | null): void {
  upgradeHandler = handler;
}

interface Envelope<T, M> {
  data?: T;
  meta?: M;
  error?: { code?: string; message?: string; fields?: FieldError[] };
  code?: string;
  message?: string;
  fields?: FieldError[];
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE' | 'PUT';
  body?: unknown;
  auth?: boolean;
  headers?: Record<string, string>;
  idempotencyKey?: string;
}

const baseHeaders = (): Record<string, string> => ({
  accept: 'application/json',
  'x-app-platform': APP_PLATFORM,
  'x-app-version': APP_VERSION,
});

let refreshPromise: Promise<boolean> | null = null;

async function refreshAccessToken(): Promise<boolean> {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    try {
      const response = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: baseHeaders(),
      });
      if (!response.ok) return false;
      const body = (await response.json()) as Envelope<{ accessToken?: string }, unknown>;
      const token = body.data?.accessToken ?? null;
      if (!token) return false;
      await session.setToken(token);
      return true;
    } catch {
      return false;
    } finally {
      refreshPromise = null;
    }
  })();
  return refreshPromise;
}

async function rawRequest<T, M>(
  path: string,
  options: RequestOptions,
  tokenOverride: string | null,
): Promise<{ response: Response; data: T; meta?: M }> {
  const headers: Record<string, string> = { ...baseHeaders(), ...(options.headers ?? {}) };
  if (options.auth !== false) {
    const token = tokenOverride ?? session.getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  if (options.idempotencyKey) headers['Idempotency-Key'] = options.idempotencyKey;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';

  const response = await fetch(`${API_BASE}${path}`, {
    method: options.method ?? 'GET',
    credentials: 'include',
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });

  const text = await response.text();
  let parsed: Envelope<T, M> | null = null;
  try {
    parsed = text ? (JSON.parse(text) as Envelope<T, M>) : null;
  } catch {
    parsed = null;
  }

  if (!response.ok) {
    const error = parsed?.error;
    const code = error?.code ?? parsed?.code ?? 'error';
    if (response.status === 426 || code === 'upgrade_required') {
      upgradeHandler?.();
    }
    throw new ApiError({
      status: response.status,
      code,
      message: error?.message ?? parsed?.message ?? 'Request failed',
      fields: error?.fields ?? parsed?.fields,
      retryAfter: response.headers.get('Retry-After')
        ? Number(response.headers.get('Retry-After'))
        : undefined,
    });
  }

  return { response, data: (parsed?.data as T) ?? (null as unknown as T), meta: parsed?.meta };
}

export async function api<T, M = unknown>(
  path: string,
  options: RequestOptions = {},
): Promise<{ data: T; meta?: M }> {
  const isAuthed = options.auth !== false;
  if (isAuthed && !session.getToken()) {
    await refreshAccessToken();
  }

  try {
    return await rawRequest<T, M>(path, options, null);
  } catch (error) {
    if (isAuthed && error instanceof ApiError && error.status === 401) {
      const refreshed = await refreshAccessToken();
      if (refreshed) return rawRequest<T, M>(path, options, null);
      await session.clear();
      session.emitUnauthorized();
    }
    throw error;
  }
}

export async function apiData<T, M = unknown>(path: string, options: RequestOptions = {}): Promise<T> {
  const result = await api<T, M>(path, options);
  return result.data;
}

// ── Auth ────────────────────────────────────────────────────────────────────

export async function requestOtp(phone: string): Promise<{ otpId: string; expiresInSec: number }> {
  return apiData('/auth/otp/request', { method: 'POST', body: { phone }, auth: false });
}

export interface LoginResult {
  user: Pick<User, 'id' | 'roles' | 'enforcement'>;
  isNew: boolean;
  stepUpRequired: boolean;
  accessToken: string;
  expiresInSec: number;
  refreshExpiresAt: string;
}

export async function verifyOtp(input: {
  otpId: string;
  code: string;
  platform: string;
}): Promise<LoginResult> {
  const deviceFp = await session.getDeviceFp();
  const result = await apiData<LoginResult>('/auth/otp/verify', {
    method: 'POST',
    auth: false,
    body: { otpId: input.otpId, code: input.code, deviceFp, platform: input.platform },
  });
  await session.setToken(result.accessToken);
  return result;
}

export async function logout(): Promise<void> {
  try {
    await api('/auth/logout', { method: 'POST' });
  } finally {
    await session.clear();
  }
}

export async function fetchMe(): Promise<User> {
  return apiData<User>('/me');
}

// ── Listings, chat, notifications ───────────────────────────────────────────

export function searchListings(params: Record<string, string | number | undefined>): string {
  const query = Object.entries(params)
    .filter(([, value]) => value !== undefined && value !== '')
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
    .join('&');
  return query ? `/listings/search?${query}` : '/listings/search';
}
