import type { Config } from '../config/index.js';

/**
 * Browser origins allowed to call the API. HTTP CORS and Socket.IO must use
 * the same list, so both read it from here.
 *
 * Built-ins: the production web app, plus localhost outside production.
 * Staging/preview hosts come from `CORS_ORIGINS` (comma separated).
 */
export function allowedOrigins(config: Config): string[] {
  const origins = new Set<string>(['https://app.trustbazar.com']);
  if (config.NODE_ENV !== 'production') origins.add('http://localhost:3000');
  for (const entry of (config.CORS_ORIGINS ?? '').split(',')) {
    const origin = entry.trim();
    if (origin) origins.add(origin);
  }
  return [...origins];
}
