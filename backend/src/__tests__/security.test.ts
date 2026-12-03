import mongoose, { type Connection } from 'mongoose';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Config } from '../config/index.js';
import { createApp } from '../app.js';
import { applyIndexes, applyValidators } from '../db/migrate.js';
import { createDbContext, type DbContext } from '../db/context.js';
import { APP_INDEXES } from '../db/indexes.js';
import { loadEnvFile } from '../lib/env.js';
import { memoryKv } from '../lib/kv.js';
import { REDACT_PATHS, createLogger } from '../lib/logger.js';
import type { SmsMessage, SmsSender } from '../lib/sms.js';
import { memoryRateLimitStore } from '../middleware/index.js';

loadEnvFile();

vi.setConfig({ testTimeout: 60_000 });

const APP_URI = process.env.MONGO_APP_URI;
const canRun = Boolean(APP_URI);

function testUri(uri: string): string {
  const parsed = new URL(uri);
  parsed.pathname = '/trust_bazar_test_security';
  return parsed.toString();
}

const config = {
  NODE_ENV: 'test',
  PORT: 0,
  APP_BASE_URL: 'http://localhost:4000',
  WORKER: false,
  COOKIE_DOMAIN: 'localhost',
  MONGO_APP_URI: APP_URI ?? '',
  MONGO_AUDIT_URI: '',
  REDIS_URL: '',
  JWT_ACCESS_SECRET: 'test-access-secret-that-is-long-enough-11',
  JWT_REFRESH_SECRET: 'test-refresh-secret-that-is-long-enough-11',
  PEPPER: 'test-pepper-0123456789',
  ENCRYPTION_KEY: 'c'.repeat(64),
  ATLAS_SEARCH_ENABLED: false,
} as unknown as Config;

const outbox: SmsMessage[] = [];
const sms: SmsSender = {
  async send(message) {
    outbox.push(message);
    return { provider: 'test' };
  },
};

let conn: Connection;
let testDb: NonNullable<Connection['db']>;
let db: DbContext;
let app: Express;

beforeAll(async () => {
  if (!APP_URI) return;
  conn = mongoose.createConnection(testUri(APP_URI), {
    autoIndex: false,
    serverSelectionTimeoutMS: 10_000,
  });
  await conn.asPromise();
  const native = conn.db;
  if (!native) throw new Error('test connection has no native Db handle');
  testDb = native;

  await testDb.dropDatabase();
  await applyIndexes(testDb, APP_INDEXES);
  await applyValidators(testDb);
  db = createDbContext(conn);
}, 120_000);

afterAll(async () => {
  if (!canRun || !testDb) return;
  await testDb.dropDatabase();
  await conn.close();
}, 60_000);

beforeEach(async () => {
  if (!canRun) return;
  outbox.length = 0;
  app = createApp(config, createLogger(config), {
    appDb: () => testDb,
    repos: db.repos,
    kv: memoryKv(),
    sms,
    rateStore: memoryRateLimitStore(),
  });
});

describe.skipIf(!canRun)('security pass (live Atlas, trust_bazar_test_security)', () => {
  it('sets helmet security headers and hides X-Powered-By', async () => {
    const res = await request(app).get('/api/v1/config');

    expect(res.status).toBe(200);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBeDefined();
    expect(res.headers['content-security-policy']).toBeDefined();
    expect(res.headers['strict-transport-security']).toBeDefined();
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('enforces the CORS allowlist', async () => {
    const denied = await request(app)
      .options('/api/v1/config')
      .set('Origin', 'https://evil.example')
      .set('Access-Control-Request-Method', 'GET');
    expect(denied.headers['access-control-allow-origin']).toBeUndefined();

    const allowed = await request(app)
      .options('/api/v1/config')
      .set('Origin', 'http://localhost:3000')
      .set('Access-Control-Request-Method', 'GET');
    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:3000');
    expect(allowed.headers['access-control-allow-credentials']).toBe('true');
  });

  it('allows extra staging origins from CORS_ORIGINS', async () => {
    const stagingApp = createApp(
      {
        ...config,
        CORS_ORIGINS: 'https://trust-bazar-web.onrender.com',
      } as unknown as Config,
      createLogger(config),
      {
        appDb: () => testDb,
        repos: db.repos,
        kv: memoryKv(),
        sms,
        rateStore: memoryRateLimitStore(),
      },
    );

    const allowed = await request(stagingApp)
      .options('/api/v1/config')
      .set('Origin', 'https://trust-bazar-web.onrender.com')
      .set('Access-Control-Request-Method', 'GET');
    expect(allowed.headers['access-control-allow-origin']).toBe(
      'https://trust-bazar-web.onrender.com',
    );

    const denied = await request(stagingApp)
      .options('/api/v1/config')
      .set('Origin', 'https://evil.example')
      .set('Access-Control-Request-Method', 'GET');
    expect(denied.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('exposes rate-limit headers and rejects the cooldown retry', async () => {
    const first = await request(app)
      .post('/api/v1/auth/otp/request')
      .send({ phone: '+8801715000001' });

    expect(first.status).toBe(200);
    expect(first.headers['ratelimit-limit']).toBe('10');
    expect(first.headers['ratelimit-remaining']).toBeDefined();
    expect(first.headers['ratelimit-reset']).toBeDefined();

    const retry = await request(app)
      .post('/api/v1/auth/otp/request')
      .send({ phone: '+8801715000001' });
    expect(retry.status).toBe(429);
    expect(retry.headers['retry-after']).toBeDefined();
  });

  it('keeps the PII redaction list intact', () => {
    expect(REDACT_PATHS).toEqual(
      expect.arrayContaining([
        'req.headers.authorization',
        'req.headers.cookie',
        'body.code',
        'body.nidNumber',
        'body.nid',
        'body.selfieMediaId',
        'body.nidFrontMediaId',
        'body.nidBackMediaId',
        'phone',
      ]),
    );
  });

  it('returns problem+json without internals for unknown routes', async () => {
    const res = await request(app).get('/api/v1/does-not-exist');

    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toContain('application/problem+json');
    expect(res.body.type).toContain('/not_found');
    expect(res.body.requestId).toBeDefined();
    expect(JSON.stringify(res.body)).not.toMatch(/stack|node_modules|at Object\./i);
  });
});
