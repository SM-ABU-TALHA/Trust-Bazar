'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { useAuth } from '@/components/auth/auth-provider';
import { apiFetch } from '@/lib/api-client';
import { cn } from '@/lib/cn';

export function AuthMenu() {
  const t = useTranslations();
  const { user, loading, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    if (!user) return;
    let active = true;
    (async () => {
      try {
        const res = await apiFetch<{ items: unknown[]; meta: { unread: number } }>('/notifications?limit=1');
        if (active) setUnread(res.meta?.unread ?? 0);
      } catch {
        /* ignore */
      }
    })();
    return () => {
      active = false;
    };
  }, [user]);

  if (loading) {
    return <div className="h-8 w-8 animate-pulse rounded-full bg-surface-muted" />;
  }

  if (!user) {
    return (
      <Link href="/login" className="text-sm font-medium text-brand-700 no-underline">
        {t('nav.login')}
      </Link>
    );
  }

  const initials = (user.profile.displayName ?? user.phone).slice(0, 2).toUpperCase();
  const isSeller = user.roles.includes('seller');

  return (
    <div className="relative">
      <div className="flex items-center gap-2">
        <Link
          href="/notifications"
          aria-label={t('chat.inboxTitle')}
          className="relative flex h-9 w-9 items-center justify-center rounded-full text-ink-700 no-underline hover:bg-surface-muted"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
            <path d="M13.7 21a2 2 0 0 1-3.4 0" />
          </svg>
          {unread > 0 ? (
            <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger-600 px-1 text-[10px] font-semibold text-white">
              {unread > 9 ? '9+' : unread}
            </span>
          ) : null}
        </Link>

        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-700 text-sm font-semibold text-white"
          aria-label={t('auth.profile')}
        >
          {initials}
        </button>
      </div>

      {open ? (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-20 mt-2 w-52 overflow-hidden rounded-xl border border-line bg-surface shadow-raised">
            <Link
              href="/me"
              onClick={() => setOpen(false)}
              className="block px-4 py-2.5 text-sm text-ink-800 no-underline hover:bg-surface-muted"
            >
              {t('auth.profile')}
            </Link>
            <Link
              href="/chat"
              onClick={() => setOpen(false)}
              className={cn(
                'block px-4 py-2.5 text-sm text-ink-800 no-underline hover:bg-surface-muted',
              )}
            >
              {t('chat.inboxTitle')}
            </Link>
            {isSeller ? (
              <Link
                href="/seller"
                onClick={() => setOpen(false)}
                className="block px-4 py-2.5 text-sm text-ink-800 no-underline hover:bg-surface-muted"
              >
                {t('seller.dashboardTitle')}
              </Link>
            ) : null}
            <Link
              href="/me/settings"
              onClick={() => setOpen(false)}
              className="block px-4 py-2.5 text-sm text-ink-800 no-underline hover:bg-surface-muted"
            >
              {t('auth.settings')}
            </Link>
            <button
              type="button"
              onClick={async () => {
                setOpen(false);
                await logout();
              }}
              className="block w-full px-4 py-2.5 text-left text-sm text-danger-700 hover:bg-surface-muted"
            >
              {t('auth.logout')}
            </button>
          </div>
        </>
      ) : null}
    </div>
  );
}
