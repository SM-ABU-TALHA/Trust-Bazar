'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { apiFetch, ApiException } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';

interface SavedSearch {
  id: string;
  name: string;
  query: string;
}

export function SavedSearchesList() {
  const t = useTranslations();
  const { push } = useToast();
  const [items, setItems] = useState<SavedSearch[] | null>(null);

  const load = () => {
    setItems(null);
    apiFetch<{ items: SavedSearch[] }>('/me/saved-searches')
      .then((res) => setItems(res.items))
      .catch(() => setItems([]));
  };

  useEffect(() => {
    load();
  }, []);

  const remove = async (id: string) => {
    try {
      await apiFetch(`/me/saved-searches/${encodeURIComponent(id)}`, { method: 'DELETE' });
      setItems((prev) => (prev ? prev.filter((s) => s.id !== id) : prev));
    } catch (err) {
      push({
        variant: 'error',
        title: err instanceof ApiException ? err.error.message : t('error.generic'),
      });
    }
  };

  if (items === null) {
    return (
      <div className="space-y-2">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-14 w-full" />
        ))}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <EmptyState
        title={t('states.emptyTitle')}
        description={t('states.emptyBody')}
        action={
          <Link href="/search" className="text-brand-700 no-underline hover:underline">
            {t('search.heading')}
          </Link>
        }
      />
    );
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">{t('account.meTitle')}</h1>
      <ul className="space-y-2">
        {items.map((s) => (
          <li key={s.id}>
            <Card className="flex items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="truncate font-medium text-ink-900">{s.name}</p>
                <Link
                  href={`/search?${s.query}`}
                  className="truncate text-xs text-brand-700 no-underline hover:underline"
                >
                  {s.query}
                </Link>
              </div>
              <Button type="button" size="sm" variant="ghost" onClick={() => remove(s.id)}>
                {t('kyc.remove')}
              </Button>
            </Card>
          </li>
        ))}
      </ul>
    </div>
  );
}
