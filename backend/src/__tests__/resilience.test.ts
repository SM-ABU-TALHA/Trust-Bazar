import mongoose, { Types, type Connection } from 'mongoose';
import type { Express } from 'express';
import request from 'supertest';
import { afterEach, afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Config } from '../config/index.js';
import { createApp, type AppDeps } from '../app.js';
import { applyIndexes, applyValidators } from '../db/migrate.js';
import { createDbContext, type DbContext } from '../db/context.js';
import { APP_INDEXES } from '../db/indexes.js';
import { loadEnvFile } from '../lib/env.js';
import { AppError, err } from '../lib/errors.js';
import { memoryKv, type KvStore } from '../lib/kv.js';
import { createLogger } from '../lib/logger.js';
import { createSmsSender, type SmsMessage, type SmsSender } from '../lib/sms.js';
import { createStorage } from '../lib/storage.js';
import { createGateway } from '../services/payments/providers.js';
import { NotificationService } from '../services/notifications/notification.service.js';
import { createRateLimitStore, memoryRateLimitStore } from '../middleware/index.js';

loadEnvFile();

vi.setConfig({ testTimeout: 60_000 });

const APP_URI = process.env.MONGO_APP_URI;
const canRun = Boolean(APP_URI);
const DAY = 86_400_000;

function testUri(uri: string): string {
  const parsed = new URL(uri);
  parsed.pathname = '/trust_bazar_test_resilience';
  return parsed.toString();
}

const baseConfig = {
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
  BKASH_WEBHOOK_SECRET: 'resilience-bkash-secret',
  NAGAD_WEBHOOK_SECRET: 'resilience-nagad-secret',
  RECON_LOOKBACK_DAYS: 3,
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
let kv: KvStore;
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
  for (const model of Object.values(db.models)) {
    if (model.collection.collectionName !== 'auditEvents') {
      await model.deleteMany({});
    }
  }
  await testDb.collection('auditEvents').deleteMany({});
  outbox.length = 0;
  kv = memoryKv();
  app = makeApp();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function makeApp(overrides: Partial<Config> = {}, deps: Partial<AppDeps> = {}): Express {
  const config = { ...baseConfig, ...overrides } as Config;
  return createApp(config, createLogger({ NODE_ENV: 'test' } as Config), {
    appDb: () => testDb,
    repos: db.repos,
    kv,
    sms,
    rateStore: memoryRateLimitStore(),
    ...deps,
  });
}

function lastCode(): string {
  const message = outbox[outbox.length - 1];
  const match = /code: (\d{6})/.exec(message?.body ?? '');
  if (!match?.[1]) throw new Error('no OTP in the test outbox');
  return match[1];
}

async function login(phone: string, deviceFp = 'device-resilience-01') {
  await kv.del(`otp:cooldown:${phone}`);
  const otp = await request(app).post('/api/v1/auth/otp/request').send({ phone });
  const res = await request(app)
    .post('/api/v1/auth/otp/verify')
    .send({ otpId: otp.body.data.otpId, code: lastCode(), deviceFp, platform: 'web' });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return { token: String(res.body.data.accessToken), userId: String(res.body.data.user.id) };
}

async function makeUser(phone: string, roles: string[], displayName: string) {
  const first = await login(phone, `device-${phone.slice(-6)}-grant-a`);
  await db.models.User.updateOne(
    { _id: new Types.ObjectId(first.userId) },
    {
      $addToSet: { roles: { $each: roles } },
      $set: { 'profile.displayName': displayName },
    },
  );
  const second = await login(phone, `device-${phone.slice(-6)}-grant-b`);
  return { ...second, displayName };
}

function makeSeller(phone: string) {
  return makeUser(phone, ['verifiedBuyer', 'seller'], 'Rahim Uddin');
}

function bearer(token: string) {
  return { Authorization: `Bearer ${token}` };
}

async function seedListing(sellerId: string) {
  const doc = await db.models.Listing.create({
    sellerId: new Types.ObjectId(sellerId),
    categoryId: new Types.ObjectId(),
    title: 'iPhone 12 Pro 128GB excellent condition',
    description: 'Original box and charger included, no scratches at all.',
    price: 45_000,
    condition: 'good',
    mediaIds: [new Types.ObjectId()],
    location: {
      district: 'Dhaka',
      geo: { type: 'Point', coordinates: [90.4125, 23.8103] },
    },
    status: 'active',
    expiresAt: new Date(Date.now() + 30 * DAY),
    version: 0,
    aiScan: { status: 'clean', flags: [] },
    stats: { views: 0, chatStarts: 0, callTaps: 0, favorites: 0 },
  });
  return String((doc as unknown as { _id: Types.ObjectId })._id);
}

async function kycMedia(ownerId: string) {
  const doc = await db.models.MediaObject.create({
    ownerId: new Types.ObjectId(ownerId),
    purpose: 'kyc',
    r2Key: `clean/kyc/${new Types.ObjectId().toString()}.jpg`,
    status: 'clean',
    contentType: 'image/jpeg',
  });
  return String(doc._id);
}

describe.skipIf(!canRun)('vendor degraded modes (live Atlas, trust_bazar_test_resilience)', () => {
  it('SMS outage: OTP request returns 503 degraded, never 500', async () => {
    app = makeApp({}, {
      sms: {
        async send() {
          throw err.degraded('sms');
        },
      },
    });

    const res = await request(app)
      .post('/api/v1/auth/otp/request')
      .send({ phone: '+8801714000001' });

    expect(res.status).toBe(503);
    expect(res.headers['content-type']).toContain('application/problem+json');
    expect(res.body.type).toContain('/degraded');
    expect(res.body.retryable).toBe(true);
  });

  it('SMS outage in production: sender rejects with a 503 AppError, not an uncaught error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new TypeError('connect ECONNREFUSED 127.0.0.1:1')),
    );
    const production = {
      ...baseConfig,
      NODE_ENV: 'production',
      SMS_PRIMARY_BASE_URL: 'http://127.0.0.1:1',
      SMS_PRIMARY_API_KEY: 'primary-key',
      SMS_SECONDARY_BASE_URL: 'http://127.0.0.1:2',
      SMS_SECONDARY_API_KEY: 'secondary-key',
    } as unknown as Config;
    const sender = createSmsSender(production, createLogger({ NODE_ENV: 'test' } as Config));

    const failure = sender.send({ to: '+8801714000002', body: 'code: 123456' });
    await expect(failure).rejects.toBeInstanceOf(AppError);
    await expect(failure).rejects.toMatchObject({ status: 503, type: 'degraded' });
  });

  it('Porichoy outage parks the KYC submission as pending-vendor', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new TypeError('connect ECONNREFUSED 127.0.0.1:1')),
    );
    app = makeApp({
      PORICHOY_BASE_URL: 'http://127.0.0.1:1',
      PORICHOY_API_KEY: 'porichoy-test-key',
    });
    const seller = await login('+8801714000010');

    const res = await request(app)
      .post('/api/v1/kyc/seller')
      .set(bearer(seller.token))
      .send({
        nidFrontMediaId: await kycMedia(seller.userId),
        nidBackMediaId: await kycMedia(seller.userId),
        selfieMediaId: await kycMedia(seller.userId),
        livenessId: 'liveness-resilience-1',
        consentVersion: 'v1',
      });

    expect(res.status, JSON.stringify(res.body)).toBe(202);
    expect(res.body.data.status).toBe('pending-vendor');
    const submission = await db.models.KycSubmission.findById(res.body.data.submissionId).lean();
    expect(submission?.status).toBe('pending-vendor');
  });

  it('Atlas Search outage falls back with X-Degraded and no 5xx', async () => {
    app = makeApp({ ATLAS_SEARCH_ENABLED: true });
    const seller = await makeSeller('+8801714000020');
    await seedListing(seller.userId);

    const res = await request(app).get('/api/v1/listings/search?q=iphone');

    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.headers['x-degraded']).toBe('search');
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThan(0);
  });

  it('payment gateway outage keeps checkout local and settlement empty', async () => {
    app = makeApp({
      BKASH_BASE_URL: 'http://127.0.0.1:1/checkout',
      NAGAD_BASE_URL: 'http://127.0.0.1:2/checkout',
    });
    const seller = await makeSeller('+8801714000030');
    const listingId = await seedListing(seller.userId);
    await db.models.BoostPackage.create({
      _id: 'boost-3d',
      name: '3 Days Boost',
      durationDays: 3,
      priceBdt: 100,
      placement: 'category',
      active: true,
    });

    const checkout = await request(app)
      .post('/api/v1/boost/checkout')
      .set(bearer(seller.token))
      .set('Idempotency-Key', 'resilience-payment-1')
      .send({ packageId: 'boost-3d', listingId, provider: 'bkash' });
    expect(checkout.status, JSON.stringify(checkout.body)).toBe(201);
    expect(String(checkout.body.data.gatewayUrl)).toContain('127.0.0.1:1');

    const gateway = createGateway(baseConfig, 'bkash');
    await expect(gateway.fetchSettlement()).resolves.toEqual([]);
  });

  it('unknown signed payment webhook is archived without a 5xx', async () => {
    const { createHmac } = await import('node:crypto');
    const raw = JSON.stringify({
      eventId: 'resilience-evt-1',
      paymentId: new Types.ObjectId().toString(),
      trxId: 'resilience-trx-1',
      state: 'success',
      amount: 100,
    });
    const signature = createHmac('sha256', 'resilience-bkash-secret').update(raw).digest('hex');

    const res = await request(app)
      .post('/api/v1/webhooks/payments/bkash')
      .set('Content-Type', 'application/json')
      .set('x-bkash-signature', signature)
      .send(raw);

    expect(res.status).toBeLessThan(500);
  });

  it('R2 misconfiguration fails fast with the missing variable names', () => {
    const r2 = { ...baseConfig, STORAGE_DRIVER: 'r2' } as unknown as Config;
    expect(() => createStorage(r2)).toThrow(/accountId/);

    const complete = {
      ...baseConfig,
      STORAGE_DRIVER: 'r2',
      R2_ACCOUNT_ID: 'account',
      R2_ACCESS_KEY_ID: 'key',
      R2_SECRET_ACCESS_KEY: 'secret',
      R2_BUCKET_KYC: 'kyc',
      R2_BUCKET_LISTINGS: 'listings',
      R2_BUCKET_PROFILE: 'profile',
    } as unknown as Config;
    expect(createStorage(complete).kind).toBe('r2');
  });

  it('FCM is not wired: push is recorded, no outbound call is attempted', async () => {
    const user = await makeSeller('+8801714000040');
    await db.models.User.updateOne(
      { _id: new Types.ObjectId(user.userId) },
      {
        $set: {
          'notificationPrefs.push': true,
          pushTokens: [{ token: 'fcm-test-token', platform: 'fcm', at: new Date() }],
        },
      },
    );
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    const notifications = new NotificationService({
      repos: db.repos,
      kv,
      logger: createLogger({ NODE_ENV: 'test' } as Config),
    });
    const created = (await notifications.emit({
      userId: user.userId,
      event: 'enforcement.ban',
      payload: {},
    })) as unknown as { channels?: string[] } | null;

    expect(created).not.toBeNull();
    expect(created?.channels).toContain('push');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('Redis outage falls back to the in-memory rate limiter', async () => {
    const store = createRateLimitStore();
    const first = await store.incr('rl:resilience:test', 60_000);
    const second = await store.incr('rl:resilience:test', 60_000);
    expect(first.count).toBe(1);
    expect(second.count).toBe(2);

    app = makeApp({}, { rateStore: store });
    const res = await request(app)
      .post('/api/v1/auth/otp/request')
      .send({ phone: '+8801714000050' });
    expect(res.status).toBe(200);
    expect(res.headers['ratelimit-limit']).toBeDefined();
  });
});
