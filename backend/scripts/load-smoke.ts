/**
 * load-smoke.ts — PROMPT 21 load checks against a running API.
 *
 * - 1000 concurrent Socket.IO handshakes (one authenticated user)
 * - /listings/search p95 against a configurable budget (PRD NFR-01: < 1000 ms)
 * - payment webhook burst with zero 5xx
 *
 * Run: pnpm -C backend tsx scripts/load-smoke.ts
 *      pnpm -C backend tsx scripts/load-smoke.ts --sockets 200 --search 100
 *
 * Needs the API running and MONGO_APP_URI in .env (search fixtures are seeded
 * directly through the driver and removed in `finally`).
 */
import { createHmac } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Int32, MongoClient, ObjectId } from 'mongodb';
import { io as ioClient, type Socket } from 'socket.io-client';
import { loadEnvFile } from '../src/lib/env.js';

loadEnvFile();

interface Options {
  baseUrl: string;
  sockets: number;
  search: number;
  searchSeed: number;
  webhooks: number;
  p95BudgetMs: number;
}

function readOptions(argv: string[]): Options {
  const value = (name: string, fallback: number): number => {
    const index = argv.indexOf(`--${name}`);
    if (index < 0) return fallback;
    const parsed = Number(argv[index + 1]);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
  };
  const baseIndex = argv.indexOf('--base-url');
  const baseUrl =
    baseIndex >= 0
      ? String(argv[baseIndex + 1])
      : process.env.LOAD_BASE_URL ?? 'http://localhost:4000';

  return {
    baseUrl: baseUrl.replace(/\/$/, ''),
    sockets: value('sockets', 1000),
    search: value('search', 200),
    searchSeed: value('search-seed', 50),
    webhooks: value('webhooks', 500),
    p95BudgetMs: value('p95-budget-ms', 1000),
  };
}

async function readOtpCode(): Promise<string> {
  const file = resolve(process.cwd(), '.dev-sms-outbox.jsonl');
  const content = await readFile(file, 'utf8');
  const lines = content.trim().split(/\r?\n/).filter(Boolean);
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    const match = /code: (\d{6})/.exec(lines[index] ?? '');
    if (match?.[1]) return match[1];
  }
  throw new Error('no OTP code found in .dev-sms-outbox.jsonl');
}

async function login(options: Options): Promise<string> {
  if (process.env.LOAD_ACCESS_TOKEN) return process.env.LOAD_ACCESS_TOKEN;

  const suffix = String(Date.now()).slice(-8);
  const phone = `+88017${suffix}`;
  const otpResponse = await fetch(`${options.baseUrl}/api/v1/auth/otp/request`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ phone }),
  });
  const otp = (await otpResponse.json()) as { data?: { otpId?: string } };
  if (!otpResponse.ok || !otp.data?.otpId) {
    throw new Error(`otp/request failed: ${otpResponse.status} ${JSON.stringify(otp)}`);
  }

  const code = await readOtpCode();
  const verify = await fetch(`${options.baseUrl}/api/v1/auth/otp/verify`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      otpId: otp.data.otpId,
      code,
      deviceFp: 'load-smoke-device',
      platform: 'web',
    }),
  });
  const body = (await verify.json()) as { data?: { accessToken?: string } };
  if (!verify.ok || !body.data?.accessToken) {
    throw new Error(`otp/verify failed: ${verify.status} ${JSON.stringify(body)}`);
  }
  return body.data.accessToken;
}

async function seedListings(count: number): Promise<() => Promise<void>> {
  const uri = process.env.MONGO_APP_URI;
  if (!uri) throw new Error('MONGO_APP_URI is required to seed search fixtures');

  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10_000 });
  await client.connect();
  const collection = client.db().collection('listings');
  await collection.deleteMany({ title: /^LOADTEST/ });
  const now = new Date();
  const docs = Array.from({ length: count }, (_, index) => ({
    sellerId: new ObjectId(),
    categoryId: new ObjectId(),
    title: `LOADTEST iPhone 12 Pro ${index + 1} excellent condition`,
    description: 'Load smoke fixture; safe to delete. Original box and charger included.',
    price: new Int32(40_000 + index),
    condition: 'good',
    mediaIds: [new ObjectId()],
    location: {
      district: 'Dhaka',
      geo: { type: 'Point', coordinates: [90.4125, 23.8103] },
    },
    status: 'active',
    expiresAt: new Date(now.getTime() + 30 * 86_400_000),
    version: new Int32(0),
    aiScan: { status: 'clean', flags: [] },
    stats: { views: 0, chatStarts: 0, callTaps: 0, favorites: 0 },
    createdAt: now,
    updatedAt: now,
  }));

  await collection.insertMany(docs, { ordered: false });
  return async () => {
    await collection.deleteMany({ title: /^LOADTEST/ });
    await client.close();
  };
}

interface SocketResult {
  connected: number;
  failed: number;
}

async function socketBurst(options: Options, token: string): Promise<SocketResult> {
  const result: SocketResult = { connected: 0, failed: 0 };
  const sockets: Socket[] = [];
  const batchSize = 100;

  for (let start = 0; start < options.sockets; start += batchSize) {
    const size = Math.min(batchSize, options.sockets - start);
    const batch = Array.from({ length: size }, () => {
      const socket = ioClient(options.baseUrl, {
        path: '/socket.io',
        transports: ['websocket'],
        auth: { token },
        reconnection: false,
        timeout: 8_000,
      });
      sockets.push(socket);
      return socket;
    });

    await Promise.all(
      batch.map(
        (socket) =>
          new Promise<void>((resolveBatch) => {
            socket.once('connect', () => {
              result.connected += 1;
              resolveBatch();
            });
            socket.once('connect_error', () => {
              result.failed += 1;
              resolveBatch();
            });
          }),
      ),
    );
  }

  await new Promise((resolveHold) => setTimeout(resolveHold, 2_000));
  for (const socket of sockets) socket.close();
  return result;
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[index] ?? 0;
}

async function searchBurst(options: Options): Promise<number[]> {
  const durations: number[] = [];
  const concurrency = 20;
  let cursor = 0;

  async function worker(): Promise<void> {
    for (;;) {
      const index = cursor;
      cursor += 1;
      if (index >= options.search) return;
      const started = performance.now();
      const response = await fetch(
        `${options.baseUrl}/api/v1/listings/search?q=LOADTEST&limit=20`,
        { signal: AbortSignal.timeout(15_000) },
      );
      await response.arrayBuffer();
      durations.push(performance.now() - started);
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, options.search) }, worker));
  return durations;
}

async function webhookBurst(options: Options): Promise<{ ok: number; serverErrors: number }> {
  const secret = process.env.BKASH_WEBHOOK_SECRET;
  const total = { ok: 0, serverErrors: 0 };
  const concurrency = 50;
  let cursor = 0;

  async function worker(): Promise<void> {
    for (;;) {
      const index = cursor;
      cursor += 1;
      if (index >= options.webhooks) return;
      const raw = JSON.stringify({
        eventId: `load-evt-${index}`,
        paymentId: new ObjectId().toString(),
        trxId: `load-trx-${index}`,
        state: 'success',
        amount: 100,
      });
      const signature = secret
        ? createHmac('sha256', secret).update(raw).digest('hex')
        : 'load-smoke-signature';
      const response = await fetch(`${options.baseUrl}/api/v1/webhooks/payments/bkash`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-bkash-signature': signature },
        body: raw,
        signal: AbortSignal.timeout(15_000),
      });
      await response.arrayBuffer();
      if (response.status >= 500) total.serverErrors += 1;
      else total.ok += 1;
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, options.webhooks) }, worker));
  return total;
}

async function main(): Promise<void> {
  const options = readOptions(process.argv.slice(2));
  console.log(`target=${options.baseUrl} sockets=${options.sockets} search=${options.search} webhooks=${options.webhooks}`);

  const token = await login(options);
  const cleanup = await seedListings(options.searchSeed);

  try {
    const sockets = await socketBurst(options, token);
    const searchDurations = await searchBurst(options);
    const p50 = percentile(searchDurations, 50);
    const p95 = percentile(searchDurations, 95);
    const p99 = percentile(searchDurations, 99);
    const webhooks = await webhookBurst(options);

    const socketFailureRate = options.sockets === 0 ? 0 : sockets.failed / options.sockets;
    console.log('--- load smoke summary ---');
    console.log(`sockets: connected=${sockets.connected} failed=${sockets.failed} rate=${(socketFailureRate * 100).toFixed(1)}%`);
    console.log(`search: n=${searchDurations.length} p50=${p50.toFixed(0)}ms p95=${p95.toFixed(0)}ms p99=${p99.toFixed(0)}ms budget=${options.p95BudgetMs}ms`);
    console.log(`webhooks: ok=${webhooks.ok} serverErrors=${webhooks.serverErrors}`);

    if (socketFailureRate > 0.01) throw new Error('socket failure rate above 1%');
    if (p95 > options.p95BudgetMs) throw new Error('search p95 above budget');
    if (webhooks.serverErrors > 0) throw new Error('webhook burst produced 5xx');
  } finally {
    await cleanup();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
