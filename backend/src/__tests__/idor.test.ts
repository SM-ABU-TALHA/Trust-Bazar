import mongoose, { Types, type Connection } from 'mongoose';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Config } from '../config/index.js';
import { applyIndexes, applyValidators } from '../db/migrate.js';
import { createDbContext, type DbContext } from '../db/context.js';
import { APP_INDEXES } from '../db/indexes.js';
import { createApp } from '../app.js';
import { loadEnvFile } from '../lib/env.js';
import { memoryKv, type KvStore } from '../lib/kv.js';
import { createLogger } from '../lib/logger.js';
import type { SmsMessage, SmsSender } from '../lib/sms.js';
import { memoryRateLimitStore } from '../middleware/index.js';

loadEnvFile();

// Live Atlas round-trips make the 5 s default too tight for multi-login tests.
vi.setConfig({ testTimeout: 60_000 });

const APP_URI = process.env.MONGO_APP_URI;
const canRun = Boolean(APP_URI);
const DAY = 86_400_000;

function testUri(uri: string): string {
  const parsed = new URL(uri);
  parsed.pathname = '/trust_bazar_test_idor';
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
  BKASH_WEBHOOK_SECRET: 'k',
  NAGAD_WEBHOOK_SECRET: 'n',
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
  app = createApp(config, createLogger(config), {
    appDb: () => testDb,
    repos: db.repos,
    kv,
    sms,
    rateStore: memoryRateLimitStore(),
  });
});

function lastCode(): string {
  const message = outbox[outbox.length - 1];
  const match = /code: (\d{6})/.exec(message?.body ?? '');
  if (!match?.[1]) throw new Error('no OTP in the test outbox');
  return match[1];
}

async function login(phone: string, deviceFp = 'device-idor-0001') {
  await kv.del(`otp:cooldown:${phone}`);
  const otp = await request(app).post('/api/v1/auth/otp/request').send({ phone });
  const res = await request(app)
    .post('/api/v1/auth/otp/verify')
    .send({ otpId: otp.body.data.otpId, code: lastCode(), deviceFp, platform: 'web' });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return { token: String(res.body.data.accessToken), userId: String(res.body.data.user.id) };
}

/** Login, grant roles in Mongo, then re-login so the JWT snapshot carries them. */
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

function makeBuyer(phone: string, displayName = 'Karim Ahmed') {
  return makeUser(phone, ['verifiedBuyer'], displayName);
}

function makeSeller(phone: string, displayName = 'Rahim Uddin') {
  return makeUser(phone, ['verifiedBuyer', 'seller'], displayName);
}

function bearer(token: string) {
  return { Authorization: `Bearer ${token}` };
}

async function seedListing(sellerId: string, overrides: Record<string, unknown> = {}) {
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
    ...overrides,
  });
  return String((doc as unknown as { _id: Types.ObjectId })._id);
}

async function seedThread(listingId: string, sellerId: string, buyerId: string) {
  const doc = await db.models.Thread.create({
    listingId: new Types.ObjectId(listingId),
    sellerId: new Types.ObjectId(sellerId),
    buyerId: new Types.ObjectId(buyerId),
    state: 'active',
    buyerMsgCount: 1,
  });
  return String((doc as unknown as { _id: Types.ObjectId })._id);
}

async function seedDeal(sellerId: string, buyerId: string) {
  const listingId = await seedListing(sellerId, { status: 'pendingConfirm' });
  const doc = await db.models.Deal.create({
    listingId: new Types.ObjectId(listingId),
    sellerId: new Types.ObjectId(sellerId),
    buyerId: new Types.ObjectId(buyerId),
    type: 'unconfirmed',
    channel: 'chat',
    markedSoldAt: new Date(),
    expiresAt: new Date(Date.now() + 7 * DAY),
    confirmedAt: null,
    disputeRef: null,
    undoUntil: new Date(Date.now() + 15 * 60_000),
  });
  const threadId = await seedThread(listingId, sellerId, buyerId);
  return {
    dealId: String((doc as unknown as { _id: Types.ObjectId })._id),
    listingId,
    threadId,
  };
}

async function seedPackage() {
  await db.models.BoostPackage.create({
    _id: 'boost-3d',
    name: '3 Days Boost',
    durationDays: 3,
    priceBdt: 100,
    placement: 'category',
    active: true,
  });
}

function checkout(token: string, key: string, listingId: string) {
  return request(app)
    .post('/api/v1/boost/checkout')
    .set(bearer(token))
    .set('Idempotency-Key', key)
    .send({ packageId: 'boost-3d', listingId, provider: 'bkash' });
}

describe.skipIf(!canRun)('IDOR suite (live Atlas, trust_bazar_test_idor)', () => {
  it('keeps drafts and every listing mutation owner-only', async () => {
    const owner = await makeSeller('+8801713000001');
    const attacker = await makeSeller('+8801713000002');
    const listingId = await seedListing(owner.userId, { status: 'draft' });

    const read = await request(app).get(`/api/v1/listings/${listingId}`);
    expect(read.status).toBe(404);

    const mutations = [
      { method: 'patch' as const, url: `/api/v1/listings/${listingId}`, body: { version: 0, price: 999 } },
      { method: 'post' as const, url: `/api/v1/listings/${listingId}/publish`, body: {} },
      { method: 'delete' as const, url: `/api/v1/listings/${listingId}`, body: {} },
      { method: 'post' as const, url: `/api/v1/listings/${listingId}/renew`, body: {} },
      { method: 'post' as const, url: `/api/v1/listings/${listingId}/sold`, body: { channel: 'inPerson' } },
    ];

    for (const mutation of mutations) {
      const method = mutation.method;
      const res = await request(app)[method](mutation.url)
        .set(bearer(attacker.token))
        .send(mutation.body);
      expect(res.status, `${mutation.method} ${mutation.url}`).toBe(404);
    }
  });

  it('keeps thread reads, writes, reveal, block and report participant-only', async () => {
    const seller = await makeSeller('+8801713000010');
    const buyer = await makeBuyer('+8801713000011');
    const stranger = await makeBuyer('+8801713000012');
    const listingId = await seedListing(seller.userId);
    const threadId = await seedThread(listingId, seller.userId, buyer.userId);

    const read = await request(app)
      .get(`/api/v1/chat/threads/${threadId}/messages`)
      .set(bearer(stranger.token));
    expect(read.status).toBe(404);
    expect(read.body.detail).toBe('thread_not_found');

    const write = await request(app)
      .post(`/api/v1/chat/threads/${threadId}/messages`)
      .set(bearer(stranger.token))
      .send({ clientMsgId: 'idor-msg-0001', body: 'hello' });
    expect(write.status).toBe(404);

    const reveal = await request(app)
      .post(`/api/v1/chat/threads/${threadId}/reveal`)
      .set(bearer(stranger.token));
    expect(reveal.status).toBe(404);

    const block = await request(app)
      .post(`/api/v1/chat/threads/${threadId}/block`)
      .set(bearer(stranger.token))
      .send({ side: 'buyer' });
    expect(block.status).toBe(404);

    const report = await request(app)
      .post(`/api/v1/chat/threads/${threadId}/report`)
      .set(bearer(stranger.token))
      .send({ category: 'harassment' });
    expect(report.status).toBe(404);

    const ownerRead = await request(app)
      .get(`/api/v1/chat/threads/${threadId}/messages`)
      .set(bearer(seller.token));
    expect(ownerRead.status).toBe(200);
  });

  it('keeps offers scoped to the thread buyer and the owning seller', async () => {
    const seller = await makeSeller('+8801713000020');
    const buyer = await makeBuyer('+8801713000021');
    const stranger = await makeBuyer('+8801713000022');
    const otherSeller = await makeSeller('+8801713000023');
    const listingId = await seedListing(seller.userId);
    const threadId = await seedThread(listingId, seller.userId, buyer.userId);

    const created = await request(app)
      .post(`/api/v1/chat/threads/${threadId}/offers`)
      .set(bearer(buyer.token))
      .send({ amount: 40_000 });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const offerId = String(created.body.data.offerId);

    const foreignCreate = await request(app)
      .post(`/api/v1/chat/threads/${threadId}/offers`)
      .set(bearer(stranger.token))
      .send({ amount: 39_000 });
    expect(foreignCreate.status).toBe(404);

    const foreignRespond = await request(app)
      .post(`/api/v1/offers/${offerId}/respond`)
      .set(bearer(otherSeller.token))
      .send({ action: 'accept' });
    expect(foreignRespond.status).toBe(404);

    const ownerRespond = await request(app)
      .post(`/api/v1/offers/${offerId}/respond`)
      .set(bearer(seller.token))
      .send({ action: 'accept' });
    expect(ownerRespond.status).toBe(200);
  });

  it('lets only the buyer confirm or decline a deal', async () => {
    const seller = await makeSeller('+8801713000030');
    const buyer = await makeBuyer('+8801713000031');
    const stranger = await makeBuyer('+8801713000032');
    const { dealId } = await seedDeal(seller.userId, buyer.userId);

    for (const token of [seller.token, stranger.token]) {
      const confirm = await request(app)
        .post(`/api/v1/deals/${dealId}/confirm`)
        .set(bearer(token))
        .send({});
      expect(confirm.status).toBe(404);
      expect(confirm.body.detail).toBe('deal_not_found');

      const decline = await request(app)
        .post(`/api/v1/deals/${dealId}/decline`)
        .set(bearer(token))
        .send({ reason: 'not mine to decline' });
      expect(decline.status).toBe(404);
      expect(decline.body.detail).toBe('deal_not_found');
    }

    const ownerConfirm = await request(app)
      .post(`/api/v1/deals/${dealId}/confirm`)
      .set(bearer(buyer.token))
      .send({});
    expect(ownerConfirm.status, JSON.stringify(ownerConfirm.body)).toBe(200);
  });

  it('keeps payments and receipts owner-only', async () => {
    await seedPackage();
    const seller = await makeSeller('+8801713000040');
    const stranger = await makeSeller('+8801713000041');
    const listingId = await seedListing(seller.userId);

    const created = await checkout(seller.token, 'idor-payment-1', listingId);
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const paymentId = String(created.body.data.paymentId);

    const read = await request(app)
      .get(`/api/v1/payments/${paymentId}`)
      .set(bearer(stranger.token));
    expect(read.status).toBe(404);

    const receipt = await request(app)
      .get(`/api/v1/payments/${paymentId}/receipt`)
      .set(bearer(stranger.token));
    expect(receipt.status).toBe(404);

    const ownerRead = await request(app)
      .get(`/api/v1/payments/${paymentId}`)
      .set(bearer(seller.token));
    expect(ownerRead.status).toBe(200);
  });

  it('rejects every protected IDOR target without a token', async () => {
    const listingId = new Types.ObjectId().toString();
    const threadId = new Types.ObjectId().toString();
    const dealId = new Types.ObjectId().toString();
    const paymentId = new Types.ObjectId().toString();
    const offerId = new Types.ObjectId().toString();

    const targets = [
      { method: 'patch' as const, url: `/api/v1/listings/${listingId}`, body: { version: 0, price: 1 } },
      { method: 'post' as const, url: `/api/v1/chat/threads/${threadId}/messages`, body: { clientMsgId: 'idor-auth-1', body: 'x' } },
      { method: 'get' as const, url: `/api/v1/chat/threads/${threadId}/messages`, body: {} },
      { method: 'post' as const, url: `/api/v1/offers/${offerId}/respond`, body: { action: 'accept' } },
      { method: 'post' as const, url: `/api/v1/deals/${dealId}/confirm`, body: {} },
      { method: 'get' as const, url: `/api/v1/payments/${paymentId}`, body: {} },
    ];

    for (const target of targets) {
      const method = target.method;
      const res = await request(app)[method](target.url).send(target.body);
      expect(res.status, `${target.method} ${target.url}`).toBe(401);
    }
  });
});
