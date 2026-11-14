import { cookies } from 'next/headers';
import type { ApiError } from './types';

const API_BASE = (process.env.API_BASE_URL ?? 'http://localhost:4000/api/v1').replace(/\/$/, '');

export class ServerApiException extends Error {
  readonly error: ApiError;
  constructor(error: ApiError) {
    super(error.message);
    this.name = 'ServerApiException';
    this.error = error;
  }
}

/**
 * Server-side authenticated fetch. Trades the httpOnly refresh cookie for an
 * access token on each request (no in-memory token store on the server).
 * Throws `ServerApiException` for non-2xx responses with the same shape as
 * the client `ApiException`.
 */
export async function serverApiFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const cookieStore = await cookies();
  const refresh = cookieStore.get('tb_refresh')?.value;

  let accessToken: string | null = null;
  if (refresh) {
    try {
      const refreshRes = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        headers: { Cookie: `tb_refresh=${refresh}`, accept: 'application/json' },
        cache: 'no-store',
      });
      if (refreshRes.ok) {
        const { data } = (await refreshRes.json()) as {
          data?: { accessToken?: string };
        };
        accessToken = data?.accessToken ?? null;
      }
    } catch {
      accessToken = null;
    }
  }

  const headers = new Headers(options.headers);
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
  headers.set('accept', 'application/json');
  if (options.body && typeof options.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    cache: 'no-store',
    credentials: 'include',
  });

  const text = await res.text();
  let body: {
    data?: T;
    error?: ApiError;
    code?: string;
    message?: string;
    fields?: ApiError['fields'];
  } | null = null;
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
  throw new ServerApiException({
    status: res.status,
    code: error?.code ?? fallback?.code ?? 'error',
    message: error?.message ?? fallback?.message ?? 'Request failed',
    fields: error?.fields ?? fallback?.fields,
  });
}
