'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { apiFetch, ApiException } from '@/lib/api-client';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import type { ThreadSummary } from '@/lib/types';

export function ChatInbox() {
  const t = useTranslations('chat');
  const [threads, setThreads] = useState<ThreadSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiFetch<{ items: ThreadSummary[] }>('/chat/threads');
        if (active) setThreads(res.items);
      } catch (err) {
        if (active) {
          setError(err instanceof ApiException ? err.error.message : t('failed'));
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [t]);

  if (error) {
    return (
      <Card className="p-6 text-center text-sm text-danger-700">
        <p>{error}</p>
        <button
          type="button"
          onClick={() => {
            setError(null);
            setThreads(null);
          }}
          className="mt-2 text-brand-700 underline"
        >
          {t('failed')}
        </button>
      </Card>
    );
  }

  if (threads === null) {
    return (
      <div className="space-y-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-16 w-full" />
        ))}
      </div>
    );
  }

  if (threads.length === 0) {
    return (
      <EmptyState
        title={t('inboxEmpty')}
        description={t('inboxEmptyBody')}
        action={
          <Link href="/search" className="text-brand-700 no-underline hover:underline">
            {t('startChat')}
          </Link>
        }
      />
    );
  }

  return (
    <div className="space-y-2">
      <h1 className="text-2xl font-semibold">{t('inboxTitle')}</h1>
      <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
        {threads.map((thread) => (
          <li key={thread.id}>
            <Link
              href={`/chat/${thread.id}`}
              className="flex items-center gap-3 px-4 py-3 no-underline hover:bg-surface-muted"
            >
              {thread.listingHeroUrl ? (
                <img
                  src={thread.listingHeroUrl}
                  alt=""
                  className="h-12 w-12 shrink-0 rounded-lg object-cover"
                />
              ) : (
                <div className="h-12 w-12 shrink-0 rounded-lg bg-ink-100" />
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-ink-900">{thread.listingTitle}</p>
                <p className="truncate text-xs text-ink-500">
                  {thread.lastMessage ?? t('threadEmpty')}
                </p>
              </div>
              {thread.unread > 0 ? (
                <Badge variant="brand">{thread.unread}</Badge>
              ) : thread.sold ? (
                <Badge variant="success">✓</Badge>
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
