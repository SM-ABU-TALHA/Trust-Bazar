import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

const SALT_BYTES = 16;
const HASH_BYTES = 64;
const BASE64URL = /^[A-Za-z0-9_-]+$/;

function derive(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, HASH_BYTES, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

/** Stores `scrypt$<random salt>$<derived key>` using base64url segments. */
export async function hashOperatorPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES);
  const hash = await derive(password, salt);
  return `scrypt$${salt.toString('base64url')}$${hash.toString('base64url')}`;
}

/** Malformed or missing stored hashes always fail closed. */
export async function verifyOperatorPassword(
  password: string,
  encoded: string | null | undefined,
): Promise<boolean> {
  if (typeof encoded !== 'string' || encoded.length === 0) return false;
  const parts = encoded.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, saltPart, hashPart] = parts;
  if (
    !saltPart ||
    !hashPart ||
    saltPart.length !== 22 ||
    hashPart.length !== 86 ||
    !BASE64URL.test(saltPart) ||
    !BASE64URL.test(hashPart)
  ) {
    return false;
  }

  const salt = Buffer.from(saltPart, 'base64url');
  const expected = Buffer.from(hashPart, 'base64url');
  if (salt.length !== SALT_BYTES || expected.length !== HASH_BYTES) return false;

  try {
    const actual = await derive(password, salt);
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}
