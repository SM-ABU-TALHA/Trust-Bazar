'use client';

import { useEffect, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/navigation';
import { apiFetch } from '@/lib/api-client';
import type { ApiException } from '@/lib/api-client';
import { useToast } from '@/components/ui/toast';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { formatBdt, type Locale } from '@/lib/format';
import type { BoostPackage, PaymentInfo, SellerListing } from '@/lib/types';

type CheckoutPayment = Pick<
  PaymentInfo,
  'state' | 'amount' | 'creditApplied' | 'gatewayUrl'
> & { paymentId: string };

interface BoostCheckoutClientProps {
  packages: BoostPackage[];
  listings: SellerListing[];
  balance: number;
  locale: Locale;
}

export function BoostCheckoutClient({
  packages,
  listings,
  balance,
  locale,
}: BoostCheckoutClientProps) {
  const t = useTranslations('seller');
  const router = useRouter();
  const { push } = useToast();

  const [listingId, setListingId] = useState('');
  const [packageId, setPackageId] = useState('');
  const [useCredits, setUseCredits] = useState(false);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<'idle' | 'pending' | 'success'>('idle');

  const activeListings = useMemo(
    () => listings.filter((l) => l.status === 'active'),
    [listings],
  );
  const selectedPackage = packages.find((p) => p.id === packageId);

  useEffect(() => {
    const first = activeListings[0];
    if (first && !listingId) {
      setListingId(first.id);
    }
  }, [activeListings, listingId]);

  async function handleCheckout() {
    if (!listingId || !packageId) return;
    setLoading(true);
    setStatus('pending');

    const idempotencyKey =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `boost-${Date.now()}`;

    try {
      const payment = await apiFetch<CheckoutPayment>('/boost/checkout', {
        method: 'POST',
        body: JSON.stringify({
          listingId,
          packageId,
          provider: 'bkash',
          creditApply: useCredits,
        }),
        idempotencyKey,
      });

      if (payment.gatewayUrl) {
        push({ variant: 'info', title: t('checkoutRedirect') });
        window.location.href = payment.gatewayUrl;
        return;
      }

      if (payment.amount === 0 || payment.state === 'success') {
        setStatus('success');
        push({ variant: 'success', title: t('checkoutSuccess') });
        setTimeout(() => router.push('/seller'), 1200);
        return;
      }

      // Poll payment status
      await pollPayment(payment.paymentId);
    } catch (err) {
      const e = err as ApiException;
      setStatus('idle');
      push({ variant: 'error', title: e.error.message });
    } finally {
      setLoading(false);
    }
  }

  async function pollPayment(paymentId: string) {
    const maxAttempts = 30;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      try {
        const payment = await apiFetch<PaymentInfo>(`/payments/${paymentId}`);
        if (payment.state === 'success') {
          setStatus('success');
          push({ variant: 'success', title: t('checkoutSuccess') });
          setTimeout(() => router.push('/seller'), 1200);
          return;
        }
        if (payment.state === 'failed' || payment.state === 'cancelled') {
          setStatus('idle');
          push({ variant: 'error', title: t('actionFailed') });
          return;
        }
      } catch {
        /* continue polling */
      }
    }
    setStatus('idle');
    push({ variant: 'error', title: t('paymentPending') });
  }

  if (activeListings.length === 0) {
    return (
      <EmptyState title={t('noListingsForBoost')} />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">{t('boostTitle')}</h1>
        <p className="mt-1 text-sm text-ink-600">{t('boostBody')}</p>
      </div>

      <Card className="p-5">
        <div className="space-y-5">
          <div className="space-y-1.5">
            <label htmlFor="listing" className="block text-sm font-medium text-ink-700">
              {t('selectListing')}
            </label>
            <select
              id="listing"
              value={listingId}
              onChange={(e) => setListingId(e.target.value)}
              className="w-full rounded-lg border border-ink-300 bg-surface px-3 py-2.5 text-base text-ink-900 focus:border-brand-600 focus:outline-none"
            >
              {activeListings.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.title} — {formatBdt(l.price, locale)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <p className="mb-2 text-sm font-medium text-ink-700">{t('selectPackage')}</p>
            <div className="grid gap-3 sm:grid-cols-3">
              {packages.map((pkg) => (
                <button
                  key={pkg.id}
                  type="button"
                  onClick={() => setPackageId(pkg.id)}
                  className={
                    'rounded-xl border p-4 text-left transition-colors ' +
                    (packageId === pkg.id
                      ? 'border-brand-600 bg-brand-50'
                      : 'border-line bg-surface hover:border-brand-300')
                  }
                >
                  <div className="flex items-center justify-between">
                    <p className="font-semibold text-ink-900">{pkg.name}</p>
                    <Badge variant="brand">{t('packageDuration', { days: pkg.durationDays })}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-ink-500">{pkg.description}</p>
                  <p className="mt-2 text-lg font-semibold text-brand-800">
                    {formatBdt(pkg.price, locale)}
                  </p>
                </button>
              ))}
            </div>
          </div>

          {selectedPackage && balance > 0 ? (
            <label className="flex items-center gap-2 text-sm text-ink-700">
              <input
                type="checkbox"
                checked={useCredits}
                onChange={(e) => setUseCredits(e.target.checked)}
                className="h-4 w-4 rounded border-ink-300 text-brand-600"
              />
              {t('useCredits')} — {t('creditsBalance', { amount: balance })}
            </label>
          ) : null}

          <Button
            onClick={handleCheckout}
            disabled={!listingId || !packageId || loading}
            loading={loading}
            fullWidth
          >
            {status === 'pending' ? t('checkoutLoading') : t('checkout')}
          </Button>
        </div>
      </Card>
    </div>
  );
}
