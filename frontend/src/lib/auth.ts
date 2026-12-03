import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import type { User } from './types';

const API_BASE = (process.env.API_BASE_URL ?? 'http://localhost:4000/api/v1').replace(/\/$/, '');

/**
 * Resolve the current user server-side by trading the httpOnly refresh cookie
 * for an access token, then calling `/me`. Returns `null` when unauthenticated.
 */
export async function getServerUser(): Promise<User | null> {
  const accessToken = await getServerAccessToken();
  if (!accessToken) return null;

  try {
    const meRes = await fetch(`${API_BASE}/me`, {
      headers: { Authorization: `Bearer ${accessToken}`, accept: 'application/json' },
      cache: 'no-store',
    });
    if (!meRes.ok) return null;
    const me = (await meRes.json()) as { data: User };
    return me.data;
  } catch {
    return null;
  }
}

/** Read the access token exchanged once per page request by the Next.js proxy. */
export async function getServerAccessToken(): Promise<string | null> {
  const requestHeaders = await headers();
  return requestHeaders.get('x-tb-access-token');
}

/**
 * Authenticated server-side fetch for protected pages. Unwraps the `{ data }`
 * envelope and returns `null` on any failure (network, non-2xx, no token).
 * Caller decides how to render empty/error states.
 */
export async function serverFetch<T>(path: string, init?: RequestInit): Promise<T | null> {
  const accessToken = await getServerAccessToken();
  if (!accessToken) return null;

  try {
    const res = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: {
        ...init?.headers,
        Authorization: `Bearer ${accessToken}`,
        accept: 'application/json',
      },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { data: T };
    return body.data;
  } catch {
    return null;
  }
}

/** Guard for protected pages: redirects to /login (unauth) or /restricted (banned/suspended). */
export async function requireUser(): Promise<User> {
  const user = await getServerUser();
  if (!user) redirect('/login');
  if (user.enforcement.state === 'suspended' || user.enforcement.state === 'banned') {
    redirect('/restricted');
  }
  return user;
}
