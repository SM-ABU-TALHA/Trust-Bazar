import * as SecureStore from 'expo-secure-store';

/**
 * Ops-style strictness for the consumer app: the access token lives in the
 * platform Keychain/Keystore (never AsyncStorage) and only in memory while the
 * app runs. The refresh token stays in the native httpOnly cookie jar.
 */
const ACCESS_KEY = 'tb.accessToken';
const DEVICE_KEY = 'tb.deviceFp';

let accessToken: string | null = null;
let deviceFp: string | null = null;
let unauthorizedHandler: (() => void) | null = null;

function randomFingerprint(): string {
  const bytes: string[] = [];
  for (let index = 0; index < 16; index += 1) {
    bytes.push(Math.floor(Math.random() * 256).toString(16).padStart(2, '0'));
  }
  return `${Date.now().toString(16)}${bytes.join('')}`;
}

export const session = {
  getToken(): string | null {
    return accessToken;
  },

  async restore(): Promise<string | null> {
    accessToken = await SecureStore.getItemAsync(ACCESS_KEY);
    return accessToken;
  },

  async setToken(token: string | null): Promise<void> {
    accessToken = token;
    if (token) {
      await SecureStore.setItemAsync(ACCESS_KEY, token);
    } else {
      await SecureStore.deleteItemAsync(ACCESS_KEY);
    }
  },

  async clear(): Promise<void> {
    await session.setToken(null);
  },

  async getDeviceFp(): Promise<string> {
    if (deviceFp) return deviceFp;
    const existing = await SecureStore.getItemAsync(DEVICE_KEY);
    if (existing) {
      deviceFp = existing;
      return existing;
    }
    const created = randomFingerprint();
    deviceFp = created;
    await SecureStore.setItemAsync(DEVICE_KEY, created);
    return created;
  },

  onUnauthorized(handler: (() => void) | null): void {
    unauthorizedHandler = handler;
  },

  emitUnauthorized(): void {
    unauthorizedHandler?.();
  },
};
