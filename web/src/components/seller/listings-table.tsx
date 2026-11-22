'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Link, useRouter } from '@/i18n/navigation';
import { apiFetch } from '@/lib/api-client';
import type { ApiException } from '@/lib/api-client';
import { useToast } from '@/components/ui/toast';
import { Button, buttonClass } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { Modal } from '@/components/ui/modal';
import { formatBdt, type Locale } from '@/lib/format';
import type { SellerListing } from '@/lib/types';

export function ListingsTable({
  listings,
  locale,
}: {
  listings: SellerListing[];
  locale: Locale;
}) {
  const t = useTranslations('seller');
  const router = useRouter();
  const { push } = useToast();

  const [busyId, setBusyId] = useState<string | null>(null);
  const [delistTarget, setDelistTarget] = useState<SellerListing | null>(null);

  async function runAction(
    listing: SellerListing,
    action: 'renew' | 'sold' | 'delist',
  ) {
    setBusyId(listing.id);
    try {
      if (action === 'renew') {
        await apiFetch(`/listings/${listing.id}/renew`, { method: 'POST' });
        push({ variant: 'success', title: t('renewSuccess') });
      } else if (action === 'sold') {
        await apiFetch(`/listings/${listing.id}/sold`, {
          method: 'POST',
          body: JSON.stringify({ channel: 'inPerson' }),
        });
        push({ variant: 'success', title: t('markSoldSuccess') });
      } else if (action === 'delist') {
        await apiFetch(`/listings/${listing.id}`, { method: 'DELETE' });
        push({ variant: 'success', title: t('delistSuccess') });
      }
      router.refresh();
    } catch (err) {
      const e = err as ApiException;
      push({ variant: 'error', title: t('actionFailed'), description: e.error.message });
    } finally {
      setBusyId(null);
      setDelistTarget(null);
    }
  }

  if (listings.length === 0) {
    return (
      <EmptyState
        title={t('noListings')}
        action={
          <Link href="/seller/listings/new" className={buttonClass({ size: 'sm' })}>
            {t('newListing')}
          </Link>
        }
      />
    );
  }

  return (
    <>
      <div className="overflow-hidden rounded-xl border border-line bg-surface">
        <ul className="divide-y divide-line">
          {listings.map((listing) => {
            const busy = busyId === listing.id;
            return (
              <li key={listing.id} className="flex flex-wrap items-center gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate font-medium text-ink-900">{listing.title}</p>
                    <Badge variant={statusVariant(listing.status)}>
                      {t(`status${capitalize(listing.status)}`)}
                    </Badge>
                    {listing.boost.active ? (
                      <Badge variant="warning">{t('boosted')}</Badge>
                    ) : null}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-500">
                    <span>{formatBdt(listing.price, locale)}</span>
                    <span>{t('statsViews')}: {listing.views}</span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/seller/listings/${listing.id}/edit`}
                    className={buttonClass({ variant: 'secondary', size: 'sm' })}
                  >
                    {t('edit')}
                  </Link>
                  {listing.status !== 'sold' ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={busy}
                      onClick={() => runAction(listing, 'renew')}
                    >
                      {t('renew')}
                    </Button>
                  ) : null}
                  {listing.status !== 'sold' ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={busy}
                      onClick={() => runAction(listing, 'sold')}
                    >
                      {t('markSold')}
                    </Button>
                  ) : null}
                  <Button
                    size="sm"
                    variant="danger"
                    disabled={busy}
                    onClick={() => setDelistTarget(listing)}
                  >
                    {t('delist')}
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      <Modal
        open={delistTarget !== null}
        onClose={() => setDelistTarget(null)}
        title={t('delist')}
        footer={
          <div className="flex justify-end">
            <Button
              variant="danger"
              disabled={busyId === delistTarget?.id}
              onClick={() => delistTarget && runAction(delistTarget, 'delist')}
            >
              {t('delist')}
            </Button>
          </div>
        }
      >
        <p>{t('delistConfirm')}</p>
        {delistTarget ? (
          <p className="mt-2 font-medium text-ink-900">{delistTarget.title}</p>
        ) : null}
      </Modal>
    </>
  );
}

function statusVariant(status: string): 'success' | 'neutral' | 'brand' | 'danger' {
  switch (status) {
    case 'active':
      return 'success';
    case 'sold':
      return 'brand';
    case 'draft':
      return 'neutral';
    default:
      return 'danger';
  }
}

function capitalize(value: string): string {
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : value;
}
