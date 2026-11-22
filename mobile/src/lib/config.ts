import { Platform } from 'react-native';

/**
 * API base URL. Physical devices cannot reach `localhost`; set
 * `EXPO_PUBLIC_API_BASE_URL` (e.g. http://192.168.0.10:4000/api/v1) when
 * running on a real phone, or use the Android emulator alias.
 */
export const API_BASE = (
  process.env.EXPO_PUBLIC_API_BASE_URL ??
  (Platform.OS === 'android' ? 'http://10.0.2.2:4000/api/v1' : 'http://localhost:4000/api/v1')
).replace(/\/$/, '');

/** Must match `app.json` `expo.version`; the server gates on this value. */
export const APP_VERSION = '1.0.0';

export const APP_PLATFORM = Platform.OS === 'ios' ? 'ios' : 'android';

/** Public deep-link origin used by the `https://app.trustbazar.com/listings/:id` app links. */
export const PUBLIC_HOST = 'app.trustbazar.com';

export const LOCALE = 'bn';
