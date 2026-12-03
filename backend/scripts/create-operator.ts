/**
 * create-operator.ts — bootstrap an ops operator account (never self-signup).
 *
 * Dev/staging helper only: there is no ops-signup API by design, so a fresh
 * environment has no way to reach the KYC queue. Re-running with the same
 * email rotates the password/TOTP secret instead of creating a duplicate.
 *
 * Usage:
 *   pnpm -C backend operator:create --email kyc@trust.local \
 *     --password 'ChangeMe123!' --role kycReviewer --totp-secret JBSWY3DPEHPK3PXP
 *
 * Any flag can also be supplied via OPERATOR_EMAIL / OPERATOR_PASSWORD /
 * OPERATOR_ROLE / OPERATOR_TOTP_SECRET / OPERATOR_IPS (comma separated).
 */
import { MongoClient } from 'mongodb';
import { encryptPii } from '../src/lib/crypto.js';
import { hashOperatorPassword } from '../src/lib/operator-password.js';
import { base32Decode, generateTotp } from '../src/lib/totp.js';
import { loadEnvFile, requireEnv } from '../src/lib/env.js';

const ROLES = ['kycReviewer', 'moderator', 'seniorModerator', 'superadmin'] as const;
type OperatorRole = (typeof ROLES)[number];

interface Options {
  email: string;
  password: string;
  role: OperatorRole;
  totpSecret: string;
  ips: string[];
}

function parseArgs(argv: string[]): Record<string, string> {
  const parsed: Record<string, string> = {};
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (!token?.startsWith('--')) continue;
    const key = token.slice(2);
    const next = argv[index + 1];
    if (!next || next.startsWith('--')) {
      parsed[key] = 'true';
      continue;
    }
    parsed[key] = next;
    index += 1;
  }
  return parsed;
}

function resolveOptions(): Options {
  const args = parseArgs(process.argv.slice(2));
  const email = (args.email ?? process.env.OPERATOR_EMAIL ?? '').trim().toLowerCase();
  const password = args.password ?? process.env.OPERATOR_PASSWORD ?? '';
  const role = (args.role ?? process.env.OPERATOR_ROLE ?? 'kycReviewer') as OperatorRole;
  const totpSecret = (
    args['totp-secret'] ??
    process.env.OPERATOR_TOTP_SECRET ??
    ''
  ).replace(/\s+/g, '').toUpperCase();
  const ips = (args.ips ?? args.ip ?? process.env.OPERATOR_IPS ?? '')
    .split(',')
    .map((ip) => ip.trim())
    .filter(Boolean);

  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    throw new Error('A valid --email is required.');
  }
  if (password.length < 10) {
    throw new Error('--password must be at least 10 characters.');
  }
  if (!ROLES.includes(role)) {
    throw new Error(`--role must be one of: ${ROLES.join(', ')}`);
  }
  let secretBytes = 0;
  try {
    secretBytes = base32Decode(totpSecret).length;
  } catch {
    throw new Error('--totp-secret must be a base32 string (e.g. JBSWY3DPEHPK3PXP).');
  }
  if (secretBytes < 10) {
    throw new Error('--totp-secret is too short; use at least 16 base32 characters.');
  }

  return { email, password, role, totpSecret, ips };
}

async function main() {
  loadEnvFile();
  const env = requireEnv(['MONGO_APP_URI', 'ENCRYPTION_KEY'] as const);
  const options = resolveOptions();

  const client = new MongoClient(env.MONGO_APP_URI, { serverSelectionTimeoutMS: 10_000 });
  await client.connect();
  try {
    const collection = client.db().collection('operatorAccounts');
    const passwordHash = await hashOperatorPassword(options.password);
    const now = new Date();

    const existing = await collection.findOne({ email: options.email });
    const set: Record<string, unknown> = {
      role: options.role,
      totpSecretEnc: encryptPii(options.totpSecret, env.ENCRYPTION_KEY),
      passwordHash,
      active: true,
      updatedAt: now,
    };
    if (options.ips.length > 0 || !existing) set.ipAllowlist = options.ips;

    if (existing) {
      await collection.updateOne({ _id: existing._id }, { $set: set });
    } else {
      await collection.insertOne({
        email: options.email,
        ipAllowlist: options.ips,
        lastLoginAt: null,
        createdAt: now,
        updatedAt: now,
        ...set,
      });
    }

    console.log(`${existing ? 'Updated' : 'Created'} operator ${options.email}`);
    console.log(`  role:        ${options.role}`);
    console.log(`  ipAllowlist: ${options.ips.length > 0 ? options.ips.join(', ') : '(any)'}`);
    console.log(`  totp secret: ${options.totpSecret}`);
    console.log(`  current TOTP: ${generateTotp(options.totpSecret)} (valid ~30s)`);
  } finally {
    await client.close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
