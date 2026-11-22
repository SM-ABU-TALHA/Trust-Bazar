import { NextRequest, NextResponse } from 'next/server';
import createMiddleware from 'next-intl/middleware';
import { routing } from './i18n/routing';

const API_BASE = (process.env.API_BASE_URL ?? 'http://localhost:4000/api/v1').replace(/\/$/, '');
const ACCESS_TOKEN_HEADER = 'x-tb-access-token';
const intlMiddleware = createMiddleware(routing);

function withAccessToken(request: NextRequest, accessToken?: string): NextRequest {
  const requestHeaders = new Headers(request.headers);
  requestHeaders.delete(ACCESS_TOKEN_HEADER);
  if (accessToken) requestHeaders.set(ACCESS_TOKEN_HEADER, accessToken);
  return new NextRequest(request, { headers: requestHeaders });
}

/**
 * Next.js 16 proxy (formerly middleware). Applies locale routing and performs
 * at most one refresh per page request. The access token is forwarded only to
 * this render through request headers; the rotated cookie returns to the browser.
 */
export default async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === '/ops' || request.nextUrl.pathname.startsWith('/ops/')) {
    return NextResponse.next();
  }

  const refresh = request.cookies.get('tb_refresh')?.value;
  if (!refresh) return intlMiddleware(withAccessToken(request));

  try {
    const refreshRes = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      headers: { Cookie: `tb_refresh=${refresh}`, accept: 'application/json' },
      cache: 'no-store',
    });
    const body = refreshRes.ok
      ? ((await refreshRes.json()) as { data?: { accessToken?: string } })
      : null;
    const response = intlMiddleware(
      withAccessToken(request, body?.data?.accessToken ?? undefined),
    );
    const setCookie = refreshRes.headers.get('set-cookie');
    if (setCookie) response.headers.append('set-cookie', setCookie);
    return response;
  } catch {
    return intlMiddleware(withAccessToken(request));
  }
}

export const config = {
  matcher: ['/((?!api|_next|_vercel|.*\\..*).*)'],
};
