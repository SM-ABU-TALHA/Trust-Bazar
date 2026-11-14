import type { ApiError } from './types';
import { authStore } from './auth-store';

/**
 * Client-side authenticated HTTP client. Uses the in-memory access token and
 * silently refreshes it once on 401 (the refresh token comes from the httpOnly
 * cookie). Throws `ApiException` for non-2xx responses.
 */

const API_BASE = (
  process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api/v1'
).replace(/\/$/, '');

export class ApiException extends Error {
  readonly error: ApiError;
  constructor(error: ApiError) {
    super(error.message);
    this.name = 'ApiException';
    this.error = error;
  }
}

let refreshPromise: Promise<string | null> | null = null;

async function doRefresh(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    try {
      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: { accept: 'application/json' },
      });
      if (!res.ok) return null;
      const body = (await res.json()) as { data?: { accessToken?: string } };
      const accessToken = body.data?.accessToken ?? null;
      if (accessToken) authStore.setToken(accessToken);
      return accessToken;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();
  return refreshPromise;
}

export interface ClientOptions extends RequestInit {
  /** Require a bearer token. Default `true`. */
  auth?: boolean;
  /** Idempotency-Key header value for safe retries. */
  idempotencyKey?: string;
}

export async function apiFetch<T>(path: string, options: ClientOptions = {}): Promise<T> {
  const { auth = true, idempotencyKey, ...init } = options;
  const headers = new Headers(init.headers);

  if (auth) {
    let token = authStore.getToken();
    if (!token) {
      token = await doRefresh();
      if (!token) {
        throw new ApiException({ status: 401, code: 'unauthorized', message: 'Not authenticated' });
      }
    }
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (idempotencyKey) headers.set('Idempotency-Key', idempotencyKey);
  if (init.body && !headers.has('Content-Type') && typeof init.body === 'string') {
    headers.set('Content-Type', 'application/json');
  }

  const doRequest = (authHeader: string | null): Promise<Response> => {
    const reqHeaders = new Headers(headers);
    if (authHeader) reqHeaders.set('Authorization', authHeader);
    return fetch(`${API_BASE}${path}`, { ...init, headers: reqHeaders, credentials: 'include' });
  };

  let res = await doRequest(null);

  if (res.status === 401 && auth) {
    const token = await doRefresh();
    if (token) {
      res = await doRequest(`Bearer ${token}`);
    } else {
      authStore.setToken(null);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('tb:unauthorized'));
      }
      throw new ApiException({ status: 401, code: 'unauthorized', message: 'Session expired' });
    }
  }

  return handleResponse<T>(res);
}

async function handleResponse<T>(res: Response): Promise<T> {
  const text = await res.text();
  let body: { data?: T; error?: ApiError; code?: string; message?: string; fields?: ApiError['fields'] } | null =
    null;
  try {
    body = text ? (JSON.parse(text) as typeof body) : null;
  } catch {
    body = null;
  }

  if (res.ok) {
    return ((body as { data?: T } | null)?.data as T) ?? (null as unknown as T);
  }

  const error = (body as { error?: ApiError } | null)?.error;
  const fallback = body as { code?: string; message?: string; fields?: ApiError['fields'] } | null;
  throw new ApiException({
    status: res.status,
    code: error?.code ?? fallback?.code ?? 'error',
    message: error?.message ?? fallback?.message ?? 'Request failed',
    fields: error?.fields ?? fallback?.fields,
    retryAfter: res.headers.has('Retry-After')
      ? Number(res.headers.get('Retry-After'))
      : undefined,
  });
}
