'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { OPS_UNAUTHORIZED_EVENT, opsFetch } from '@/lib/ops-client';
import { opsStore, type OpsRole, type OpsStoredSession } from '@/lib/ops-store';

interface OpsContextValue {
  session: OpsStoredSession | null;
  loading: boolean;
  login: (email: string, password: string, totp: string) => Promise<void>;
  logout: () => void;
  hasRole: (role: OpsRole) => boolean;
}

const OpsContext = createContext<OpsContextValue | undefined>(undefined);

export function OpsProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<OpsStoredSession | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    setSession(opsStore.getSession());
    setLoading(false);
  }, []);

  const endSession = useCallback(() => {
    opsStore.clear();
    setSession(null);
    setLoading(false);
    if (pathname !== '/ops/login') router.replace('/ops/login');
  }, [pathname, router]);

  useEffect(() => {
    window.addEventListener(OPS_UNAUTHORIZED_EVENT, endSession);
    return () => window.removeEventListener(OPS_UNAUTHORIZED_EVENT, endSession);
  }, [endSession]);

  useEffect(() => {
    if (!session) return;
    const remaining = new Date(session.expiresAt).getTime() - Date.now();
    if (remaining <= 0) {
      endSession();
      return;
    }
    const timer = window.setTimeout(endSession, remaining);
    return () => window.clearTimeout(timer);
  }, [endSession, session]);

  const login = useCallback(
    async (email: string, password: string, totp: string) => {
      const next = await opsFetch<OpsStoredSession>('/ops/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password, totp }),
        auth: false,
      });
      opsStore.setSession(next);
      setSession(next);
      router.replace('/ops');
    },
    [router],
  );

  const logout = useCallback(() => {
    endSession();
  }, [endSession]);

  const hasRole = useCallback(
    (role: OpsRole): boolean => session?.role === role || session?.role === 'superadmin',
    [session],
  );

  return (
    <OpsContext.Provider value={{ session, loading, login, logout, hasRole }}>
      {children}
    </OpsContext.Provider>
  );
}

export function useOps(): OpsContextValue {
  const context = useContext(OpsContext);
  if (!context) throw new Error('useOps must be used inside OpsProvider');
  return context;
}
