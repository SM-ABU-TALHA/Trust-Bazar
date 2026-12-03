'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { apiFetch, apiFetchWithMeta } from '@/lib/api-client';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/cn';

interface NotificationItem {
  id: string;
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
}

export function NotificationsList() {
  const t = useTranslations();
  const [items, setItems] = useState<NotificationItem[] | null>(null);
  const [unread, setUnread] = useState(0);

  const load = () => {
    setItems(null);
    apiFetchWithMeta<NotificationItem[], { unread: number }>('/notifications?limit=20')
      .then((res) => {
        setItems(res.data);
        setUnread(res.meta?.unread ?? 0);
      })
      .catch(() => setItems([]));
  };

  useEffect(() => {
    load();
  }, []);

  const markRead = async (id: string) => {
    setItems((prev) =>
      prev ? prev.map((n) => (n.id === id ? { ...n, read: true } : n)) : prev,
    );
    setUnread((c) => Math.max(0, c - 1));
    try {
      await apiFetch(`/notifications/${encodeURIComponent(id)}/read`, { method: 'POST' });
    } catch (err) {
      void err;
    }
  };

  if (items === null) {
    return (
      <div className="space-y-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-16 w-full" />
        ))}
      </div>
    );
  }

  if (items.length === 0) {
    return <EmptyState title={t('states.emptyTitle')} description={t('states.emptyBody')} />;
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">
        {t('chat.inboxTitle')}{' '}
        {unread > 0 ? (
          <span className="text-sm font-normal text-ink-500">({unread})</span>
        ) : null}
      </h1>
      <ul className="space-y-2">
        {items.map((n) => (
          <li key={n.id}>
            <button
              type="button"
              onClick={() => !n.read && markRead(n.id)}
              className={cn(
                'block w-full rounded-xl border bg-surface p-4 text-left transition-colors hover:bg-surface-muted',
                n.read ? 'border-line' : 'border-brand-300 bg-brand-50/40',
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <p className="font-medium text-ink-900">{n.title}</p>
                {!n.read ? (
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-600" />
                ) : null}
              </div>
              <p className="mt-1 text-sm text-ink-600">{n.body}</p>
              <p className="mt-1 text-xs text-ink-400">{n.createdAt}</p>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
