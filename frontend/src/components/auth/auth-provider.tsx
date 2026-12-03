'use client';

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { useRouter } from '@/i18n/navigation';
import { apiFetch } from '@/lib/api-client';
import { authStore } from '@/lib/auth-store';
import type { User } from '@/lib/types';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (accessToken: string, user: User) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const me = await apiFetch<User>('/me');
        if (active) setUser(me);
      } catch {
        if (active) setUser(null);
      } finally {
        if (active) setLoading(false);
      }
    })();

    const onUnauthorized = () => {
      authStore.setToken(null);
      setUser(null);
      router.replace('/login');
    };
    window.addEventListener('tb:unauthorized', onUnauthorized);
    return () => {
      active = false;
      window.removeEventListener('tb:unauthorized', onUnauthorized);
    };
  }, [router]);

  const login = useCallback((accessToken: string, me: User) => {
    authStore.setToken(accessToken);
    setUser(me);
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
    } catch {
      // ignore — still clear locally
    }
    authStore.setToken(null);
    setUser(null);
    router.replace('/login');
  }, [router]);

  return (
    <AuthContext.Provider value={{ user, loading, login, logout }}>{children}</AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
