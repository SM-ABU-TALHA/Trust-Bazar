'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { ApiException, apiFetch } from '@/lib/api-client';
import type { ParsedFilters } from '@/lib/search-params';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';

export function SaveSearchButton({ filters }: { filters: ParsedFilters }) {
  const t = useTranslations('search');
  const { push } = useToast();
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const query = filters.q?.trim();

  async function saveSearch() {
    if (!query) return;
    setSaving(true);
    try {
      await apiFetch('/me/saved-searches', {
        method: 'POST',
        body: JSON.stringify({
          query,
          filters: {
            categoryId: filters.categoryId,
            district: filters.district,
            minPrice: filters.minPrice,
            maxPrice: filters.maxPrice,
            condition: filters.condition,
          },
          frequency: 'daily',
        }),
      });
      setSaved(true);
      push({ variant: 'success', title: t('saved') });
    } catch (error) {
      push({
        variant: 'error',
        title: error instanceof ApiException ? error.error.message : t('saveFailed'),
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button
        type="button"
        variant="secondary"
        size="sm"
        loading={saving}
        disabled={!query || saved}
        onClick={saveSearch}
      >
        {saved ? t('saved') : t('save')}
      </Button>
      {!query ? <p className="text-xs text-ink-500">{t('saveNeedsQuery')}</p> : null}
    </div>
  );
}
