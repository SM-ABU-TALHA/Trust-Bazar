import { describe, expect, it } from 'vitest';
import { hashOperatorPassword, verifyOperatorPassword } from '../lib/operator-password.js';

describe('operator password hashing', () => {
  it('round-trips a password with a random salt', async () => {
    const password = 'a-secure-operator-password';
    const first = await hashOperatorPassword(password);
    const second = await hashOperatorPassword(password);

    expect(first).not.toBe(second);
    await expect(verifyOperatorPassword(password, first)).resolves.toBe(true);
    await expect(verifyOperatorPassword(password, second)).resolves.toBe(true);
  });

  it('rejects a wrong password', async () => {
    const encoded = await hashOperatorPassword('the-correct-password');
    await expect(verifyOperatorPassword('the-wrong-password', encoded)).resolves.toBe(false);
  });

  it.each([
    undefined,
    null,
    '',
    'not-a-password-hash',
    'scrypt$bad$bad',
    'scrypt$!!!!!!!!!!!!!!!!!!!!!!$!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!',
    'scrypt$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA$extra',
  ])('fails closed for malformed hash %s', async (encoded) => {
    await expect(verifyOperatorPassword('any-valid-password', encoded)).resolves.toBe(false);
  });
});
