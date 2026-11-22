import * as SecureStore from 'expo-secure-store';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { api, apiData, fetchMe, logout, verifyOtp } from '@/lib/api';
import { APP_PLATFORM, APP_VERSION } from '@/lib/config';
import { session } from '@/lib/session';
import type { PlatformConfig, User } from '@/lib/types';
import { isVersionBehind } from '@/lib/version';

const ONBOARDED_KEY = 'tb.onboarded';

type Status = 'loading' | 'guest' | 'authed';

interface AuthContextValue {
  status: Status;
  user: User | null;
  config: PlatformConfig | null;
  forceUpdate: boolean;
  minVersion: string | null;
  needsOnboarding: boolean;
  signIn: (input: { otpId: string; code: string }) => Promise<void>;
  signOut: () => Promise<void>;
  refreshMe: () => Promise<void>;
  completeOnboarding: () => Promise<void>;
  registerPush: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [user, setUser] = useState<User | null>(null);
  const [config, setConfig] = useState<PlatformConfig | null>(null);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);

  useEffect(() => {
    let active = true;

    async function boot(): Promise<void> {
      const onboarded = (await SecureStore.getItemAsync(ONBOARDED_KEY)) === '1';
      if (!active) return;
      setNeedsOnboarding(!onboarded);

      try {
        const platformConfig = await apiData<PlatformConfig>('/config', { auth: false });
        if (active) setConfig(platformConfig);
      } catch {
        // Boot must survive a cold backend; the home screen retries reads.
      }

      const token = await session.restore();
      if (token) {
        try {
          const me = await fetchMe();
          if (!active) return;
          setUser(me);
          setStatus('authed');
          return;
        } catch {
          await session.clear();
        }
      }
      if (active) setStatus('guest');
    }

    session.onUnauthorized(() => {
      setUser(null);
      setStatus('guest');
    });

    void boot();
    return () => {
      active = false;
      session.onUnauthorized(null);
    };
  }, []);

  const signIn = useCallback(async (input: { otpId: string; code: string }) => {
    await verifyOtp({ otpId: input.otpId, code: input.code, platform: APP_PLATFORM });
    const me = await fetchMe().catch(() => null);
    setUser(me);
    setStatus('authed');
  }, []);

  const signOut = useCallback(async () => {
    await logout().catch(() => undefined);
    setUser(null);
    setStatus('guest');
  }, []);

  const refreshMe = useCallback(async () => {
    if (!session.getToken()) return;
    try {
      setUser(await fetchMe());
    } catch {
      // Keep the last snapshot; a 401 already routes through the session handler.
    }
  }, []);

  const completeOnboarding = useCallback(async () => {
    await SecureStore.setItemAsync(ONBOARDED_KEY, '1');
    setNeedsOnboarding(false);
  }, []);

  /** FCM/APNs device token → `/notifications/device-token` (API §8.3). */
  const registerPush = useCallback(async () => {
    if (!session.getToken()) return;
    try {
      const Notifications = await import('expo-notifications');
      const permission = await Notifications.requestPermissionsAsync();
      if (!permission.granted) return;
      const token = await Notifications.getDevicePushTokenAsync();
      await api('/notifications/device-token', {
        method: 'POST',
        body: { token: token.data, platform: token.type === 'ios' ? 'apns' : 'fcm' },
      });
    } catch {
      // Push requires a development/production build; Expo Go cannot mint tokens.
    }
  }, []);

  const minVersion = config?.minVersion?.[APP_PLATFORM] ?? null;
  const forceUpdate = Boolean(minVersion && isVersionBehind(APP_VERSION, minVersion));

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      config,
      forceUpdate,
      minVersion,
      needsOnboarding,
      signIn,
      signOut,
      refreshMe,
      completeOnboarding,
      registerPush,
    }),
    [
      status,
      user,
      config,
      forceUpdate,
      minVersion,
      needsOnboarding,
      signIn,
      signOut,
      refreshMe,
      completeOnboarding,
      registerPush,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
