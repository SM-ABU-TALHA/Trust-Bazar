import { setRequestLocale } from 'next-intl/server';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { requireUser } from '@/lib/auth';
import { serverApiFetch } from '@/lib/server-api';
import { formatBdt, type Locale } from '@/lib/format';
import { buttonClass } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import type { SellerListing } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function SellerDashboardPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'seller' });
  const activeLocale = locale as Locale;

  const user = await requireUser();
  const isSeller = user.roles.includes('seller');

  if (!isSeller) {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <h1 className="text-2xl font-semibold">{t('dashboardTitle')}</h1>
        <Card className="p-6">
          <p className="text-ink-700">{t('becomeSellerNote')}</p>
          <div className="mt-4">
            <Link href="/seller/listings/new" className={buttonClass()}>
              {t('newListing')}
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  const { items: listings } = await serverApiFetch<{ items: SellerListing[] }>(
    '/me/listings?limit=100',
  );

  const activeCount = listings.filter((l) => l.status === 'active').length;
  const soldCount = listings.filter((l) => l.status === 'sold').length;
  const totalViews = listings.reduce((sum, l) => sum + (l.views ?? 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{t('dashboardTitle')}</h1>
        <Link href="/seller/listings/new" className={buttonClass()}>
          {t('newListing')}
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card className="p-5">
          <p className="text-sm text-ink-500">{t('statsActive')}</p>
          <p className="mt-1 text-3xl font-semibold text-brand-800">{activeCount}</p>
        </Card>
        <Card className="p-5">
          <p className="text-sm text-ink-500">{t('statsSold')}</p>
          <p className="mt-1 text-3xl font-semibold text-success-700">{soldCount}</p>
        </Card>
        <Card className="p-5">
          <p className="text-sm text-ink-500">{t('statsViews')}</p>
          <p className="mt-1 text-3xl font-semibold text-ink-900">{totalViews}</p>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Link href="/seller/listings" className={buttonClass({ variant: 'secondary', fullWidth: true })}>
          {t('listingsTitle')}
        </Link>
        <Link href="/seller/boost" className={buttonClass({ variant: 'secondary', fullWidth: true })}>
          {t('boostTitle')}
        </Link>
        <Link href="/seller/credits" className={buttonClass({ variant: 'secondary', fullWidth: true })}>
          {t('credits')}
        </Link>
      </div>

      <Card>
        <CardHeader>
          <h2 className="text-lg font-semibold">{t('recentListings')}</h2>
        </CardHeader>
        <CardBody className="space-y-3">
          {listings.length === 0 ? (
            <EmptyState
              title={t('noListings')}
              action={
                <Link href="/seller/listings/new" className={buttonClass({ size: 'sm' })}>
                  {t('newListing')}
                </Link>
              }
            />
          ) : (
            listings.slice(0, 5).map((listing) => (
              <div
                key={listing.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-line p-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-ink-900">{listing.title}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-500">
                    <span>{formatBdt(listing.price, activeLocale)}</span>
                    <Badge variant={statusVariant(listing.status)}>
                      {t(`status${capitalize(listing.status)}`)}
                    </Badge>
                    {listing.boost.active ? <Badge variant="warning">{t('boosted')}</Badge> : null}
                  </div>
                </div>
                <Link
                  href={`/seller/listings/${listing.id}/edit`}
                  className={buttonClass({ variant: 'ghost', size: 'sm' })}
                >
                  {t('edit')}
                </Link>
              </div>
            ))
          )}
        </CardBody>
      </Card>
    </div>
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
