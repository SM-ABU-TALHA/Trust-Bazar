import type { ApiError, FieldError } from './types';
import { opsStore } from './ops-store';

const API_BASE = (
  process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api/v1'
).replace(/\/+$/, '');

export const OPS_UNAUTHORIZED_EVENT = 'trust:ops-unauthorized';

export class OpsApiException extends Error {
  readonly error: ApiError;

  constructor(error: ApiError) {
    super(error.message);
    this.name = 'OpsApiException';
    this.error = error;
  }
}

export interface OpsClientOptions extends RequestInit {
  auth?: boolean;
  idempotencyKey?: string;
}

interface ErrorBody {
  data?: unknown;
  error?: ApiError;
  code?: string;
  message?: string;
  type?: string;
  title?: string;
  detail?: string;
  fields?: FieldError[];
  errors?: FieldError[];
}

export async function opsFetch<T>(path: string, options: OpsClientOptions = {}): Promise<T> {
  const { auth = true, idempotencyKey, ...init } = options;
  const headers = new Headers(init.headers);

  if (auth) {
    const token = opsStore.getToken();
    if (!token) {
      throw new OpsApiException({
        status: 401,
        code: 'unauthenticated',
        message: 'Your operator session has ended. Please sign in again.',
      });
    }
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (idempotencyKey) headers.set('Idempotency-Key', idempotencyKey);
  if (init.body && !headers.has('Content-Type') && typeof init.body === 'string') {
    headers.set('Content-Type', 'application/json');
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers,
      credentials: 'omit',
      cache: 'no-store',
    });
  } catch {
    throw new OpsApiException({
      status: 0,
      code: 'network_error',
      message: 'The operations API is unreachable. Check your connection and retry.',
    });
  }

  return handleResponse<T>(response, auth);
}

async function handleResponse<T>(response: Response, auth: boolean): Promise<T> {
  const text = await response.text();
  let body: ErrorBody | null = null;
  try {
    body = text ? (JSON.parse(text) as ErrorBody) : null;
  } catch {
    body = null;
  }

  if (response.ok) return (body?.data as T) ?? (null as T);

  if (response.status === 401 && auth && typeof window !== 'undefined') {
    window.dispatchEvent(new Event(OPS_UNAUTHORIZED_EVENT));
  }

  const retryAfter = Number(response.headers.get('Retry-After'));
  throw new OpsApiException({
    status: response.status,
    code: body?.error?.code ?? body?.code ?? body?.type ?? 'error',
    message:
      body?.error?.message ??
      body?.detail ??
      body?.message ??
      body?.title ??
      `Request failed with status ${response.status}`,
    fields: body?.error?.fields ?? body?.fields ?? body?.errors,
    retryAfter: Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : undefined,
  });
}
